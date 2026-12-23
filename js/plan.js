/* Zancada · plan: valida la configuración, calcula ritmos (VDOT) y genera el plan semana a semana.
   Funciones puras (sin DOM): las prueba tests/run.js.
   La idea de semanas de descarga y taper según la duración viene de RunTrack (MIT, ver LICENSE-THIRD-PARTY.md);
   el resto (fases, día de calidad, modo sin fecha, volumen por minutos, limitaciones) es propio. */
"use strict";

/* ---------- Objetivos ---------- */
const GOALS = [
  { id: "5k", km: 5, label: "5 km" },
  { id: "10k", km: 10, label: "10 km" },
  { id: "media", km: 21.0975, label: "Media maratón" },
  { id: "maraton", km: 42.195, label: "Maratón" }
];
function goalLabel(g) {
  const f = GOALS.find(x => Math.abs(x.km - g.distKm) < 0.01);
  return f ? f.label : fmtKm(g.distKm);
}
// Interpolación lineal en una tabla [[x, y], ...] ordenada por x
function interp(table, x) {
  if (x <= table[0][0]) return table[0][1];
  for (let i = 1; i < table.length; i++) {
    const [x1, y1] = table[i], [x0, y0] = table[i - 1];
    if (x <= x1) return y0 + (y1 - y0) * (x - x0) / (x1 - x0);
  }
  return table[table.length - 1][1];
}
// Tirada larga máxima razonable para cada distancia
const LONG_PEAK = [[3, 6], [5, 8], [10, 12], [21.0975, 19], [42.195, 30], [60, 32]];
// Tope de la tirada larga en minutos: protege a quien corre despacio (valores de Zoned, MIT: ver LICENSE-THIRD-PARTY.md)
const LONG_MAX_MIN = [[5, 120], [10, 130], [21.0975, 150], [42.195, 195]];
function floor05(x) { return Math.floor(x * 2 + 1e-6) / 2; }
// Lo más largo que puede ser una sesión según la más larga del último mes: un 10 % más (o medio km, si es muy corta). Hasta 3 km no se limita
function longCap(longest) { return longest > 0 ? Math.max(3, floor05(longest * 1.1), floor05(longest) + 0.5) : Infinity; }
// Tope de la larga por tiempo, en km. Solo si se conoce el ritmo suave
function longMaxKm(cfg, paces) {
  const easy = easyPaceOf(cfg, paces);
  return easy ? floor05(interp(LONG_MAX_MIN, cfg.goal.distKm) * 60 / easy) : Infinity;
}
// Semanas mínimas recomendadas
const MIN_WEEKS = [[5, 4], [10, 6], [21.0975, 8], [42.195, 12]];
// Semanas de taper (incluida la de la carrera)
function taperWeeksFor(km) { return km <= 10.5 ? 1 : km <= 25 ? 2 : 3; }
const MAX_WEEKS = 52;

/* ---------- Zonas por sensación ---------- */
const ZONES = {
  suave: { z: "Z2", rpe: "3–4 de 10", talk: "Puedes hablar con frases completas", hr: "70–80 % de tu FC máx." },
  larga: { z: "Z2", rpe: "3–4 de 10", talk: "Conversación cómoda; si el final cuesta, frena", hr: "70–80 % de tu FC máx." },
  umbral: { z: "Z4", rpe: "7 de 10", talk: "Solo frases cortas; duro pero sostenible ~1 h", hr: "86–90 % de tu FC máx." },
  intervalos: { z: "Z5", rpe: "8–9 de 10", talk: "Casi no puedes hablar", hr: "92–97 % de tu FC máx." },
  objetivo: { z: "Z3–Z4", rpe: "6–7 de 10", talk: "El esfuerzo que mantendrías el día de la carrera", hr: "" },
  rectas: { z: "Z2 + rectas", rpe: "3–4 (rectas 7)", talk: "Rectas: rápidas y relajadas, no al máximo", hr: "" }
};

/* ---------- VDOT (fórmulas públicas de Daniels y Gilbert) ---------- */
function vo2AtSpeed(v) { return -4.60 + 0.182258 * v + 0.000104 * v * v; }       // v en m/min
function pctMaxAtTime(t) { return 0.8 + 0.1894393 * Math.exp(-0.012778 * t) + 0.2989558 * Math.exp(-0.1932605 * t); } // t en min
function vdotFrom(distKm, sec) {
  const t = sec / 60, v = distKm * 1000 / t;
  return vo2AtSpeed(v) / pctMaxAtTime(t);
}
function speedForVo2(vo2) {   // resuelve 0.000104 v² + 0.182258 v − (4.60 + vo2) = 0
  const a = 0.000104, b = 0.182258, c = -(4.60 + vo2);
  return (-b + Math.sqrt(b * b - 4 * a * c)) / (2 * a);
}
function paceAtFraction(vdot, f) { return 60000 / speedForVo2(vdot * f); }   // s/km
function predictTime(vdot, distKm) {      // búsqueda binaria del tiempo con ese VDOT
  let lo = distKm * 120, hi = distKm * 1200;
  for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (vdotFrom(distKm, mid) > vdot) lo = mid; else hi = mid; }
  return (lo + hi) / 2;
}
function pacesFromVdot(vdot, goalKm) {
  return {
    vdot: Math.round(vdot * 10) / 10,
    suave: [paceAtFraction(vdot, 0.74), paceAtFraction(vdot, 0.62)],     // [rápido, lento]
    umbral: paceAtFraction(vdot, 0.88),
    intervalos: paceAtFraction(vdot, 0.975),
    objetivo: predictTime(vdot, goalKm) / goalKm,
    prediccion: predictTime(vdot, goalKm)
  };
}

/* ---------- Validación ---------- */
function validateConfig(c) {
  const e = [];
  if (!c || typeof c !== "object") return ["Falta la configuración"];
  const g = c.goal || {};
  if (!(g.distKm >= 1 && g.distKm <= 100)) e.push("Elige una distancia objetivo entre 1 y 100 km");
  if (g.date != null && !isISODate(g.date)) e.push("La fecha de la carrera no es válida");
  if (!isISODate(c.startDate)) e.push("Falta la fecha de inicio");
  if (g.date && isISODate(c.startDate) && daysBetween(c.startDate, g.date) < 7) e.push("La carrera tiene que ser al menos dentro de una semana");
  if (g.date && isISODate(c.startDate) && daysBetween(c.startDate, g.date) > MAX_WEEKS * 7) e.push("La carrera está a más de un año: pon una fecha más cercana o quítala");
  const l = c.level || {};
  if (!(l.weeklyKm >= 0 && l.weeklyKm <= 250)) e.push("Indica cuántos km corres a la semana ahora (0 si empiezas)");
  if (!(l.longestKm >= 0 && l.longestKm <= 80)) e.push("Indica tu tirada más larga reciente (0 si empiezas)");
  if (l.mark && !(l.mark.distKm >= 1 && l.mark.sec > 0)) e.push("La marca reciente no es válida");
  if (l.easyPace != null && !(l.easyPace >= 180 && l.easyPace <= 900)) e.push("El ritmo cómodo tiene que estar entre 3:00 y 15:00 /km");
  const v = c.volume || {};
  if (!["km", "min"].includes(v.unit)) e.push("Elige si mides el volumen en km o en minutos");
  else if (v.unit === "km" && !(v.value >= 5 && v.value <= 200)) e.push("El volumen semanal tiene que estar entre 5 y 200 km");
  else if (v.unit === "min" && !(v.value >= 30 && v.value <= 1200)) e.push("El volumen semanal tiene que estar entre 30 y 1200 minutos");
  const d = c.days;
  if (!Array.isArray(d) || d.length < 2 || d.some(x => !Number.isInteger(x) || x < 0 || x > 6) || new Set(d).size !== d.length) e.push("Elige al menos 2 días para correr");
  else if (!d.includes(c.longDay)) e.push("El día de tirada larga tiene que ser uno de tus días de correr");
  return e;
}

/* ---------- Generador ---------- */
// Ritmo suave de referencia para pasar entre km y minutos (s/km)
function easyPaceOf(cfg, paces) {
  if (paces) return (paces.suave[0] + paces.suave[1]) / 2;
  if (cfg.level.easyPace) return cfg.level.easyPace;
  return null;
}
const FALLBACK_PACE = 450;   // 7:30/km: solo para convertir minutos↔km cuando no sabemos tu ritmo (no se enseña como ritmo)

// Elige el día de calidad: el más alejado de la tirada larga (sin ser el día antes ni el de después si se puede)
function qualityDayOf(days, longDay) {
  const others = days.filter(d => d !== longDay);
  if (others.length < 2) return null;            // con 2 días: suave + larga, sin calidad
  const dist = d => { const x = Math.abs(d - longDay); return Math.min(x, 7 - x); };
  const notAdjacent = others.filter(d => dist(d) >= 2);
  const pool = notAdjacent.length ? notAdjacent : others;
  return pool.slice().sort((a, b) => dist(b) - dist(a) || Math.abs(a - 2) - Math.abs(b - 2))[0];
}

// Reparte las semanas en fases cuando hay fecha
function phasesWithDate(N, goalKm) {
  const T = Math.min(taperWeeksFor(goalKm), Math.max(1, N - 1));
  const R = N - T;
  const peak = R >= 8 ? Math.max(2, Math.round(R * 0.2)) : R >= 3 ? 1 : 0;
  const build = Math.round((R - peak) * 0.5);
  const base = R - peak - build;
  const out = [];
  for (let i = 0; i < base; i++) out.push("base");
  for (let i = 0; i < build; i++) out.push("construccion");
  for (let i = 0; i < peak; i++) out.push("pico");
  for (let i = 0; i < T - 1; i++) out.push("taper");
  out.push("carrera");
  return out;
}
const PHASE_LABEL = { base: "Base", construccion: "Construcción", pico: "Pico", taper: "Afinar", carrera: "Carrera", mantenimiento: "Mantenimiento" };
const PHASE_HELP = {
  base: "Kilómetros tranquilos para crear fondo. La calidad es suave: rectas cortas.",
  construccion: "Sube el volumen y entra un día de calidad de verdad.",
  pico: "La carga más alta y entrenos al ritmo de la carrera.",
  taper: "Bajas el volumen y mantienes algo de ritmo para llegar fresco.",
  carrera: "Semana de la carrera: poco volumen y descanso.",
  mantenimiento: "Ya cubres la distancia: mantén el volumen o ponle fecha a una carrera."
};

// Sesión de calidad según fase, objetivo, limitaciones y cuántas llevas
function qualitySession(phase, k, goalKm, cfg, cutback, paces) {
  const lim = cfg.limits || {}, eq = cfg.equipment || {};
  const p = paces;
  const pu = p ? " (" + fmtPace(p.umbral) + ")" : "";
  const pi = p ? " (" + fmtPace(p.intervalos) + ")" : "";
  const po = p ? " (" + fmtPace(p.objetivo) + ")" : "";
  const WU = "Calentamiento 15 min suave · ";
  const CD = " · Vuelta a la calma 10 min";
  const strides = { title: "Suave + rectas", zone: "rectas", detail: "Rodaje suave y al final 6 rectas de 20 s (recupera andando 1 min)", hard: false };
  if (phase === "base") return lim.noIntervals ? Object.assign({}, strides, { detail: "Rodaje suave y al final 4 progresiones de 30 s, sin llegar a fuerte" }) : strides;
  if (phase === "carrera") return { title: "Suave + rectas", zone: "rectas", detail: "20–30 min muy suave y 4 rectas de 15 s para despertar las piernas", hard: false };
  if (phase === "taper") return { title: "Ritmo de carrera corto", zone: "objetivo", detail: WU + "3 × 1 km a ritmo de carrera" + po + ", recupera 2 min trotando" + CD, hard: true, minKm: 7 };
  if (cutback) return Object.assign({}, strides, { detail: "Semana de descarga: rodaje suave con 6 rectas de 20 s" });

  const long = goalKm > 15;
  if (phase === "pico") {
    if (goalKm > 30) return { title: "Ritmo maratón", zone: "objetivo", detail: WU + (k % 2 ? "2 × 5 km" : "8–10 km seguidos") + " a ritmo de maratón" + po + CD, hard: true, minKm: k % 2 ? 14 : 13 };
    if (long) return { title: "Ritmo de media", zone: "objetivo", detail: WU + (k % 2 ? "2 × 5 km a ritmo de media, recupera 3 min" : "3 × 3 km a ritmo de media, recupera 3 min") + po + CD, hard: true, minKm: k % 2 ? 13.5 : 12.5 };
    return { title: "Ritmo de carrera", zone: "objetivo", detail: WU + (k % 2 ? "4 × 1,5 km" : "5 × 1 km") + " a ritmo de carrera" + po + ", recupera 2 min" + CD, hard: true, minKm: k % 2 ? 10 : 9 };
  }
  // Si empiezas de muy poco, las primeras sesiones de calidad son fartlek: cambios cortos y alegres
  if (cfg.level.weeklyKm < 8 && k < 4) return { title: "Fartlek", zone: "umbral", detail: "Calentamiento 10 min suave · " + (5 + k) + " × 1 min alegre con 2 min suave · 5 min suave", hard: true };
  // construcción: umbral y series se alternan (más umbral si la carrera es larga)
  const thresholdReps = ["2 × 8 min", "3 × 8 min", "2 × 12 min", "3 × 10 min", "2 × 15 min", "4 × 8 min"];
  const threshold = { title: "Umbral", zone: "umbral", detail: WU + thresholdReps[k % thresholdReps.length] + " a umbral" + pu + ", recupera 2 min trotando" + CD, hard: true };
  if (lim.noIntervals) return threshold;
  const onTrack = eq.track;
  const series = [
    onTrack ? "6 × 400 m" : "6 × 2 min", onTrack ? "5 × 800 m" : "5 × 3 min",
    onTrack ? "8 × 400 m" : "6 × 3 min", onTrack ? "4 × 1000 m" : "5 × 4 min"
  ];
  const intervals = { title: "Series", zone: "intervalos", detail: WU + series[k % series.length] + " fuerte" + pi + ", recupera lo mismo trotando" + CD, hard: true };
  const hills = { title: "Cuestas", zone: "intervalos", detail: WU + "8 × 45 s subiendo una cuesta fuerte, baja trotando" + CD, hard: true };
  const pick = long ? (k % 3 === 2 ? intervals : threshold) : (k % 2 ? threshold : intervals);
  if (!lim.noHills && k % 4 === 3) return hills;
  return pick;
}

// cfg → plan. opts.outcomes: resultado de las semanas ya cerradas, { índice: { action, zones } } (ver regulador.js):
//   sube   → la siguiente sube algo más de lo previsto      sigue → lo previsto
//   repite → la siguiente no sube                           baja / pausa → menos volumen y sin calidad
// longest: la carrera más larga que se hizo de verdad esa semana, para no subir la larga sobre lo que no se corrió.
// Con los mismos resultados sale siempre el mismo plan: por eso recalcular no cambia lo anterior.
const RELIEF = { baja: 0.75, pausa: 0.8 };
function generatePlan(cfg, opts) {
  opts = opts || {};
  const errors = validateConfig(cfg);
  if (errors.length) throw new Error(errors.join(" · "));
  const warnings = [];
  const goalKm = cfg.goal.distKm;
  const lim = cfg.limits || {};
  const injured = !!((lim.zones && lim.zones.length) || (lim.notes && lim.notes.trim()));

  // Ritmos: con marca reciente, VDOT; si no, solo por sensación
  const paces = cfg.level.mark ? pacesFromVdot(vdotFrom(cfg.level.mark.distKm, cfg.level.mark.sec), goalKm) : null;
  const easy = easyPaceOf(cfg, paces);
  const conv = easy || FALLBACK_PACE;
  const kmFromMin = m => m * 60 / conv;
  const minFromKm = (km, f) => km * conv * (f || 1) / 60;

  // Volumen objetivo (lo que quieres correr a la semana) y de partida (lo que corres ahora)
  const nDays = cfg.days.length;
  let vTarget = cfg.volume.unit === "km" ? cfg.volume.value : kmFromMin(cfg.volume.value);
  const beginner = cfg.level.weeklyKm < 8;
  const minRun = beginner ? 2 : 3;
  // Subida semanal: la prevista y la de una semana que se hizo fácil (nunca más del 10 %)
  const growth = injured ? { plan: 0.055, easy: 0.07 } : { plan: 0.08, easy: 0.10 };
  const outcomes = opts.outcomes || {};

  // Tirada larga máxima: la de la distancia; si ya haces largas más largas, se respetan (hasta 1,6 veces y 32 km)
  const lTable = interp(LONG_PEAK, goalKm);
  let lPeak = Math.min(32, Math.max(lTable, Math.min(cfg.level.longestKm || 0, lTable * 1.6)));
  const lMax = longMaxKm(cfg, paces);
  lPeak = Math.min(lPeak, lMax);
  const lShare = nDays <= 3 ? 0.5 : 0.45;          // con pocos días la larga pesa más en la semana
  // Con pocos días no cabe cualquier volumen: cada rodaje tiene un máximo razonable
  const easyMax = clamp(lPeak * 0.8, 5, 16);
  const vCap = lPeak + (nDays - 1) * easyMax;
  if (vTarget > vCap) {
    warnings.push("Con " + plural(nDays, "día") + " a la semana, el plan llega a unos " + fmtKm(round05(vCap)) + ": más volumen haría los rodajes demasiado largos. Si quieres correr más, añade días.");
    vTarget = vCap;
  }
  if (vTarget / nDays < 3.5) warnings.push("Con " + fmtKm(vTarget) + " repartidos en " + plural(nDays, "día") + " salen sesiones muy cortas: quizá te compense correr menos días.");
  let v0 = cfg.level.weeklyKm > 0 ? cfg.level.weeklyKm : kmFromMin(nDays * 20);
  v0 = Math.max(v0, nDays * minRun * 0.8);
  if (v0 > vTarget) v0 = vTarget;
  if (lPeak > vTarget * lShare) {
    const reach = round05(vTarget * lShare);
    lPeak = reach;
  }
  let l0 = cfg.level.longestKm > 0 ? cfg.level.longestKm : v0 * 0.35;
  l0 = clamp(l0, minRun, Math.max(minRun, Math.min(lPeak, v0 * lShare)));
  const lStep = goalKm > 15 ? 1.5 : 1;
  // Carrera más larga de cada semana. En las cerradas cuenta la real; si se paró, se vuelve como poco al 60 % de lo previsto
  const longs = [];
  const longRef = w => {
    let ref = w < 4 ? cfg.level.longestKm || 0 : 0;
    for (let i = Math.max(0, w - 4); i < w; i++) {
      const o = outcomes[i];
      ref = Math.max(ref, o && o.longest != null ? Math.max(o.longest, longs[i] * 0.6) : longs[i]);
    }
    return ref;
  };

  // Semanas y fases
  const start = mondayOf(cfg.startDate);
  let phases, N;
  if (cfg.goal.date) {
    N = Math.floor(daysBetween(start, mondayOf(cfg.goal.date)) / 7) + 1;
    phases = phasesWithDate(N, goalKm);
    const minW = Math.round(interp(MIN_WEEKS, goalKm));
    if (N < minW) warnings.push("Hasta la carrera hay " + plural(N, "semana") + "; para " + goalLabel(cfg.goal) + " se recomiendan al menos " + minW + ". El plan prioriza llegar sano, no apretar.");
  } else {
    phases = null; N = null;      // sin fecha: se decide sobre la marcha
  }

  const qDay = qualityDayOf(cfg.days, cfg.longDay);
  const weeks = [];
  let vBuild = v0, lBuild = l0, kQ = 0, peakV = 0, peakL = 0, reachedAt = null, vReach = 0, lReach = 0, prevV = v0, prevL = l0, fullV = v0;
  const maxW = cfg.goal.date ? N : MAX_WEEKS;

  for (let w = 0; w < maxW; w++) {
    const wStart = addDaysISO(start, w * 7);
    let phase;
    if (phases) phase = phases[w];
    else if (reachedAt != null) phase = "mantenimiento";
    else phase = w < 4 ? "base" : "construccion";

    // Descarga cada 4 semanas, salvo si esta o una de las dos anteriores ya van reducidas por molestias o una pausa
    const eased = [w - 1, w - 2, w - 3].some(i => outcomes[i] && RELIEF[outcomes[i].action]);
    const cycleCutback = (w + 1) % 4 === 0 && !eased && (phase === "base" || phase === "construccion" || phase === "mantenimiento");
    // Progresión: sube el volumen y la larga semana a semana (salvo en descarga)
    // según cómo fue la anterior. En mantenimiento solo se recupera lo que se hubiera bajado.
    const out = outcomes[w - 1] || {}, act = out.action || "sigue", relief = RELIEF[act] || 0;
    const tapering = phase === "taper" || phase === "carrera";
    if (relief) {
      vBuild = Math.max(nDays * 2, (tapering ? vBuild : Math.min(vBuild, prevV)) * relief);
      lBuild = Math.max(2, (tapering ? lBuild : Math.min(lBuild, prevL)) * relief);
      peakV *= relief; peakL *= relief;
    } else if (w > 0 && !cycleCutback && !tapering && act !== "repite") {
      const vTop = phase === "mantenimiento" ? vReach : vTarget, lTop = phase === "mantenimiento" ? lReach : lPeak;
      const easyWeek = act === "sube";
      vBuild = Math.min(vTop, vBuild + Math.max(vBuild * (easyWeek ? growth.easy : growth.plan), easyWeek ? 1.5 : 1.2));
      lBuild = Math.min(lTop, lBuild + lStep, vBuild * lShare);
    }
    const cap = Math.min(longCap(longRef(w)), lMax);
    if (!cycleCutback && !tapering) lBuild = Math.min(lBuild, cap);
    if (act === "repite" && !tapering) vBuild = Math.min(vBuild, fullV);     // no sube sobre lo que de verdad tocaba
    let V = vBuild, L = lBuild;
    if (cycleCutback) { V = vBuild * 0.75; L = lBuild * 0.8; }
    if (phase === "pico") { peakV = Math.max(peakV, V); peakL = Math.max(peakL, L); }
    if (tapering) {
      const top = Math.max(peakV, vBuild), topL = Math.max(peakL, lBuild);
      const tIdx = phases.slice(0, w + 1).filter(p => p === "taper" || p === "carrera").length;   // 1, 2, 3
      const tTot = phases.filter(p => p === "taper" || p === "carrera").length;
      const left = tTot - tIdx;                                       // semanas que quedan tras esta
      V = top * (phase === "carrera" ? 0.4 : left >= 2 ? 0.8 : 0.65);
      L = topL * (left >= 2 ? 0.8 : 0.7);
    }
    L = Math.min(L, cap);
    prevV = V; prevL = L;

    // Días de la semana
    const sessions = [];
    const raceInWeek = cfg.goal.date && mondayOf(cfg.goal.date) === wStart ? cfg.goal.date : null;
    const isQ = qDay != null && !relief;        // tras molestias o una pausa, una semana sin calidad
    const runDays = cfg.days.slice().sort((a, b) => a - b);
    const q = isQ ? qualitySession(phase, kQ, goalKm, cfg, cycleCutback, paces) : null;
    if (q && q.hard) kQ++;
    // Calidad: algo más que un rodaje (incluye calentar y soltar), entre minRun+1 y 14 km
    const share = (V - L) / Math.max(1, runDays.length - 1);
    // (con calentamiento y vuelta a la calma no baja de 5 km; el fartlek de principiante, de 3)
    let qKm = q && q.hard ? round05(clamp(Math.max(share * 1.15, Math.min(q.minKm || 0, V * 0.3)), q.title === "Fartlek" ? 3 : 5, 16)) : 0;
    // Si el volumen no da para todo (muchos días y pocos km), la calidad se acorta para no pasarse
    if (qKm) { const fit = V - (raceInWeek ? 0 : L) - (runDays.length - 2) * 2; if (qKm > fit) qKm = Math.max(3, round05(fit)); }

    if (qKm) qKm = Math.min(qKm, Math.max(3, cap));

    // Reparte el resto entre los rodajes suaves
    const easyDays = runDays.filter(d => d !== cfg.longDay && !(q && q.hard && d === qDay));
    let restKm = V - (raceInWeek ? 0 : L) - qKm;
    let perEasy = easyDays.length ? restKm / easyDays.length : 0;
    // La larga nunca más corta que un rodaje: si pasa (volumen muy bajo), se igualan
    if (!raceInWeek && perEasy > L) { L = perEasy = (V - qKm) / (easyDays.length + 1); }
    if (!raceInWeek) { L = Math.min(L, cap); perEasy = Math.min(perEasy, cap); prevV = Math.min(prevV, L + qKm + perEasy * easyDays.length); if (!cycleCutback) fullV = prevV; }
    perEasy = Math.max(2, perEasy);             // nunca menos de 2 km (si no cabe más, el aviso lo dice)

    for (let d = 0; d < 7; d++) {
      const date = addDaysISO(wStart, d);
      const base = { date, dow: d };
      if (date < cfg.startDate) { sessions.push(Object.assign(base, { type: "antes", title: "Antes de empezar", km: 0, min: 0, intensity: "descanso" })); continue; }
      if (raceInWeek) {
        if (date === raceInWeek) {
          sessions.push(Object.assign(base, { type: "carrera", title: goalLabel(cfg.goal), km: goalKm, min: paces ? paces.prediccion / 60 : minFromKm(goalKm, 0.92), zone: "objetivo", detail: paces ? "Previsión con tu marca: " + fmtTime(paces.prediccion) + " (" + fmtPace(paces.objetivo) + "). Sal un poco por debajo y aprieta en la segunda mitad." : "Sal a un ritmo que puedas mantener y aprieta en la segunda mitad.", intensity: "duro" }));
          continue;
        }
        if (date > raceInWeek) { sessions.push(Object.assign(base, { type: "descanso", title: "Recuperar", km: 0, min: 0, intensity: "descanso", detail: "Descanso o paseo. Disfruta lo hecho." })); continue; }
        const daysToRace = daysBetween(date, raceInWeek);
        if (!runDays.includes(d) || daysToRace === 1) { sessions.push(Object.assign(base, { type: "descanso", title: "Descanso", km: 0, min: 0, intensity: "descanso" })); continue; }
        if (daysToRace === 2 || (q && d === qDay)) {
          sessions.push(Object.assign(base, { type: "suave", title: "Suave + rectas", km: round05(Math.max(minRun, Math.min(5, V * 0.2))), zone: "rectas", detail: "20–30 min muy suave y 4 rectas de 15 s", intensity: "suave" }));
        } else {
          sessions.push(Object.assign(base, { type: "suave", title: "Rodaje suave", km: round05(Math.max(minRun, Math.min(perEasy, V * 0.3))), zone: "suave", intensity: "suave" }));
        }
        continue;
      }
      if (!runDays.includes(d)) { sessions.push(Object.assign(base, { type: "descanso", title: "Descanso", km: 0, min: 0, intensity: "descanso" })); continue; }
      if (d === cfg.longDay) {
        sessions.push(Object.assign(base, { type: "larga", title: "Tirada larga", km: round05(L), zone: "larga", detail: phase === "pico" && goalKm > 15 && !cycleCutback ? "Suave; si te encuentras bien, los últimos 3 km a ritmo de carrera" : beginner && phase === "base" ? "Suave. Si hace falta, alterna correr y caminar (por ejemplo, 4 min + 1 min)" : "Suave y constante, sin mirar el reloj", intensity: "larga" }));
        continue;
      }
      if (q && q.hard && d === qDay) {
        sessions.push(Object.assign(base, { type: "calidad", title: q.title, km: qKm, zone: q.zone, detail: q.detail, intensity: "duro" }));
        continue;
      }
      const isStrides = q && !q.hard && d === qDay;
      sessions.push(Object.assign(base, {
        type: "suave", title: isStrides ? q.title : "Rodaje suave", km: round05(perEasy), zone: isStrides ? q.zone : "suave",
        detail: isStrides ? q.detail : beginner && phase === "base" ? "Suave. Si hace falta, alterna correr y caminar" : "", intensity: "suave"
      }));
    }
    // Minutos estimados y aviso de lesión en cada sesión con carrera
    for (const s of sessions) {
      if (s.km > 0 && !s.min) s.min = minFromKm(s.km, s.type === "calidad" ? 0.93 : 1);
      const zones = [...new Set([...(lim.zones || []), ...(relief && out.zones || [])])];
      if (s.km > 0 && zones.length) s.care = "Si notas molestia en " + zones.join(", ").toLowerCase() + ", para y apúntalo.";
      else if (s.km > 0 && act === "baja") s.care = "Si vuelve la molestia, para y apúntalo.";
    }
    const km = sessions.reduce((a, s) => a + s.km, 0);
    longs.push(Math.max(0, ...sessions.filter(s => s.type !== "carrera").map(s => s.km)));
    weeks.push({ n: w + 1, start: wStart, phase, cutback: cycleCutback, relief: !!relief, km: Math.round(km * 10) / 10, min: Math.round(sessions.reduce((a, s) => a + (s.min || 0), 0)), sessions });

    // Sin fecha: cuando la larga cubre lo necesario, 3 semanas de mantenimiento y se para
    if (!cfg.goal.date) {
      if (reachedAt == null && lBuild >= lPeak - 0.01 && vBuild >= Math.min(vTarget, lPeak / lShare) - 0.01) { reachedAt = w; vReach = vBuild; lReach = lBuild; }
      if (reachedAt != null && w >= reachedAt + 3) break;
    }
  }
  if (!cfg.goal.date && reachedAt == null) warnings.push("En un año no se llega a la tirada larga de " + goalLabel(cfg.goal) + " con este volumen: el plan sigue subiendo poco a poco.");

  const longest = Math.max(...weeks.flatMap(w => w.sessions.filter(s => s.type === "larga").map(s => s.km)), 0);
  const peakKm = Math.max(...weeks.map(w => w.km - w.sessions.filter(s => s.type === "carrera").reduce((a, s) => a + s.km, 0)));
  // Aviso con lo que sale de verdad: si la larga se queda corta para la distancia, por qué
  if (longest < lTable - 1.5 && goalKm > 5.5) {
    const why = longest >= lMax - 0.6 ? "a tu ritmo sería demasiado tiempo corriendo (como mucho, unos " + fmtMin(interp(LONG_MAX_MIN, goalKm)) + ")"
      : peakKm < vTarget - 1.5 || longest < lPeak - 1
      ? (cfg.goal.date ? "no da tiempo a subir más sin riesgo antes de la carrera" : "la larga y el volumen suben despacio") + (injured ? " (con una limitación sube más despacio)" : "")
      : "con " + fmtKm(vTarget) + " a la semana no cabe más; si puedes, sube el volumen semanal";
    warnings.unshift("La tirada larga llegará a " + fmtKm(longest) + ". Para tu objetivo (" + goalLabel(cfg.goal).toLowerCase() + ") suele rondar " + fmtKm(lTable) + ": " + why + ".");
  }
  return {
    createdAt: new Date().toISOString(),
    generator: 3,
    start: cfg.startDate,
    qualityDay: qDay,
    paces,
    paceKnown: !!easy,
    weeks,
    warnings,
    summary: {
      weeks: weeks.length,
      peakKm: Math.max(...weeks.map(w => w.km)),
      longestKm: longest,
      longestMin: Math.max(...weeks.flatMap(w => w.sessions.filter(s => s.type === "larga").map(s => s.min)), 0),
      reachedWeek: reachedAt != null ? reachedAt + 1 : null
    }
  };
}

/* ---------- Consultas sobre el plan ---------- */
function weekOf(plan, iso) { return plan && plan.weeks.find(w => iso >= w.start && iso <= addDaysISO(w.start, 6)) || null; }
function sessionOn(plan, iso) { const w = weekOf(plan, iso); return w ? w.sessions.find(s => s.date === iso) : null; }
function nextSession(plan, iso) {
  if (!plan) return null;
  for (const w of plan.weeks) for (const s of w.sessions) if (s.date > iso && s.km > 0) return s;
  return null;
}
// Texto de ritmo o sensación para una sesión
function zoneText(s, plan, cfg) {
  const z = ZONES[s.zone] || ZONES.suave;
  const p = plan.paces;
  let pace = "";
  if (p) {
    if (s.zone === "suave" || s.zone === "larga" || s.zone === "rectas") pace = fmtTime(p.suave[0]) + "–" + fmtPace(p.suave[1]);
    else if (s.zone === "umbral") pace = fmtPace(p.umbral);
    else if (s.zone === "intervalos") pace = fmtPace(p.intervalos);
    else if (s.zone === "objetivo") pace = fmtPace(p.objetivo);
  }
  return { z: z.z, rpe: z.rpe, talk: z.talk, hr: cfg && cfg.equipment && cfg.equipment.hr ? z.hr : "", pace };
}
