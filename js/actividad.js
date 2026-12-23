/* Zancada · actividad: modelo común de una carrera importada, lectura de GPX, TCX y FIT ya descodificado, y duplicados.
   Funciones puras (sin DOM): las prueba tests/run.js.
   Reglas: lo que no se sabe es null, nunca 0 ni inventado; cada fuente se conserva; unir no borra.
   Las ideas de elegir la fuente de distancia, parciales y avisos de calidad vienen de Stride (MIT, ver LICENSE-THIRD-PARTY.md). */
"use strict";

const ACT_NUM = {           // campo: [mínimo, máximo] con sentido
  elapsedS: [1, 4e5], timerS: [1, 4e5], movingS: [1, 4e5], distanceM: [1, 5e5], ascentM: [0, 2e4], descentM: [0, 2e4],
  avgHrBpm: [30, 250], maxHrBpm: [30, 250], avgCadenceSpm: [30, 300], maxCadenceSpm: [30, 350], avgPowerW: [1, 2000], caloriesKcal: [1, 3e4],
  stepLengthM: [0.2, 3], verticalOscillationMm: [10, 300], groundContactMs: [80, 1000], tzOffsetMin: [-840, 840]
};
const SPORT_LABEL = { run: "Carrera", trail: "Trail", treadmill: "Cinta" };
const FORMAT_RANK = { fit: 3, tcx: 2, gpx: 1, reloj: 0 };   // reloj: el resumen que manda la app del Garmin; si luego llega el archivo, manda el archivo
const FLAG_TEXT = {
  sinGps: "Sin GPS: la distancia es la del reloj.", distanciaGps: "Distancia calculada con el GPS.", desnivelCalculado: "Desnivel calculado con la altitud del archivo: es aproximado.",
  huecos: "Hay pausas o huecos en la grabación.", saltosGps: "El GPS dio saltos raros; se han descartado.", sinDeporte: "El archivo no dice qué deporte es."
};
function inRange(v, [lo, hi]) { return typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi ? v : null; }
function toNum(v) { if (v == null || v === "") return null; const n = Number(v); return Number.isFinite(n) ? n : null; }
// Cadencia en pasos por minuto. Los archivos suelen contar un solo pie
function toSpm(v) { return v > 0 ? (v < 120 ? v * 2 : v) : null; }

/* ---------- XML (GPX y TCX), sin navegador para poder probarlo ---------- */
function xmlText(s) {
  return s.replace(/&(?:#(\d+)|#x([0-9a-f]+)|(\w+));/gi, (m, d, h, n) => {
    const cp = d ? Number(d) : h ? parseInt(h, 16) : null;
    if (cp != null) return cp > 0 && cp < 0x110000 ? String.fromCodePoint(cp) : "";
    return { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" }[n] || m;
  });
}
// Devuelve la raíz como { n: nombre sin prefijo, a: atributos, t: texto, c: hijos }
function parseXML(text) {
  const re = /<!--[\s\S]*?-->|<!\[CDATA\[([\s\S]*?)\]\]>|<\?[\s\S]*?\?>|<![A-Za-z][^>]*>|<(\/?)([^\s>\/!?]+)((?:"[^"]*"|'[^']*'|[^>"'])*)>|[^<]+/g;
  const top = { n: "", a: {}, t: "", c: [] }, stack = [top];
  let m, end = 0;
  while ((m = re.exec(text))) {
    if (m.index !== end) throw new Error("El archivo está dañado");
    end = re.lastIndex;
    const cur = stack[stack.length - 1];
    if (m[1] != null) cur.t += m[1];
    else if (m[3]) {
      const name = m[3].replace(/^.*:/, "");
      if (m[2]) { if (stack.length < 2 || cur.n !== name) throw new Error("El archivo está dañado"); stack.pop(); continue; }
      const node = { n: name, a: {}, t: "", c: [] };
      for (const x of m[4].matchAll(/([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) node.a[x[1].replace(/^.*:/, "")] = xmlText(x[2] != null ? x[2] : x[3]);
      cur.c.push(node);
      if (!/\/\s*$/.test(m[4])) stack.push(node);
    } else if (m[0][0] !== "<" && stack.length > 1) cur.t += xmlText(m[0]);
  }
  if (end !== text.length || stack.length !== 1 || !top.c.length) throw new Error("El archivo está cortado o dañado");
  return top.c[0];
}
function kid(x, name) { return x ? x.c.find(c => c.n === name) || null : null; }
function kids(x, name) { return x ? x.c.filter(c => c.n === name) : []; }
function kidText(x, ...path) { for (const p of path) x = kid(x, p); return x ? x.t.trim() : null; }
function deepNum(x, names) {            // primer descendiente con uno de esos nombres
  if (!x) return null;
  for (const c of x.c) { if (names.includes(c.n)) { const v = toNum(c.t.trim()); if (v != null) return v; } const d = deepNum(c, names); if (d != null) return d; }
  return null;
}
function timeMs(v) { const t = v && typeof v.getTime === "function" ? v.getTime() : v ? Date.parse(v) : NaN; return Number.isFinite(t) ? t : null; }

/* ---------- Cálculos con los puntos ----------
   punto: { t (ms), lat, lon, ele, hr, cad, pow, d (metros acumulados del reloj), seg } */
function haversine(a, b) {
  const r = Math.PI / 180, dLat = (b.lat - a.lat) * r, dLon = (b.lon - a.lon) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371008.8 * Math.asin(Math.min(1, Math.sqrt(h)));
}
function cleanPoints(pts) {
  const out = [];
  for (const p of pts) {
    if (p.t == null || (out.length && p.t <= out[out.length - 1].t)) continue;
    const gps = Number.isFinite(p.lat) && Number.isFinite(p.lon) && Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180 && !(p.lat === 0 && p.lon === 0);
    out.push({ t: p.t, lat: gps ? p.lat : null, lon: gps ? p.lon : null, ele: inRange(p.ele, [-500, 9000]), hr: inRange(p.hr, [30, 250]), cad: p.cad > 0 ? p.cad : null, pow: inRange(p.pow, [1, 2500]), d: p.d != null && p.d >= 0 ? p.d : null, seg: p.seg || 0 });
  }
  return out;
}
// Distancia acumulada en cada punto: la del reloj si la hay; si no, la del GPS. Devuelve { dist, source, jumps }
function cumulative(pts) {
  const own = pts.filter(p => p.d != null).length;
  if (own > pts.length / 2 && Math.max(...pts.slice(-50).map(p => p.d || 0)) > 0) {
    const first = pts.find(p => p.d != null).d, zero = first > 200 ? first : 0;     // en un triatlón sigue contando desde lo anterior
    let d = 0; return { dist: pts.map(p => (d = Math.max(d, (p.d || 0) - zero))), source: "reloj", jumps: 0 };
  }
  const gps = pts.filter(p => p.lat != null).length;
  if (gps < 2) return { dist: null, source: null, jumps: 0 };
  const steps = []; let last = null;
  pts.forEach((p, i) => { if (p.lat == null) return; if (last != null && pts[last].seg === p.seg) { const m = haversine(pts[last], p); steps.push({ i, m, fast: m / ((p.t - pts[last].t) / 1000) > 12 && m > 30 }); } last = i; });
  const fast = steps.filter(s => s.fast).length, drop = fast && fast < steps.length * 0.05;      // si casi todo va rápido, no son saltos: no es una carrera
  const at = {}; for (const s of steps) at[s.i] = drop && s.fast ? 0 : s.m;
  let d = 0; return { dist: pts.map((p, i) => (d += at[i] || 0)), source: "gps", jumps: drop ? fast : 0 };
}
// Segundos en movimiento acumulados en cada punto. Se mira en tramos de 10 s; una pausa larga es un tramo aparte
function activeSeconds(pts, dist) {
  const out = [0]; let i = 0, acc = 0, stopped = 0;
  while (i < pts.length - 1) {
    let j = i + 1;
    if (pts[j].t - pts[i].t <= 10000) while (j < pts.length - 1 && pts[j].t - pts[i].t < 10000 && pts[j + 1].t - pts[j].t <= 10000) j++;
    const dt = (pts[j].t - pts[i].t) / 1000, moving = (dist[j] - dist[i]) / dt >= 0.5;
    for (let k = i + 1; k <= j; k++) { if (moving) acc += (pts[k].t - pts[k - 1].t) / 1000; out[k] = acc; }
    if (!moving) stopped = Math.max(stopped, dt);
    i = j;
  }
  return { active: out, stopped };
}
// Subida y bajada: altitud suavizada y cambios de al menos 3 m desde el último extremo
function climb(pts) {
  const e = pts.map(p => p.ele).filter(v => v != null);
  if (e.length < 10) return null;
  const s = e.map((_, i) => { const w = e.slice(Math.max(0, i - 2), i + 3); return w.reduce((a, b) => a + b, 0) / w.length; });
  let up = 0, down = 0, ref = s[0];
  for (const v of s) { if (v - ref >= 3) { up += v - ref; ref = v; } else if (ref - v >= 3) { down += ref - v; ref = v; } }
  return { up, down };
}
function timeAvg(pts, key, from, to) {        // media ponderada por tiempo (sin contar huecos)
  let sum = 0, w = 0;
  for (let i = Math.max(1, from); i <= to; i++) { const dt = pts[i].t - pts[i - 1].t; if (pts[i][key] != null && dt <= 10000) { sum += pts[i][key] * dt; w += dt; } }
  return w ? sum / w : null;
}
function kmSplits(pts, dist, active) {
  const out = []; let from = 0, sT = 0, sD = 0;
  const total = dist[dist.length - 1];
  for (let i = 1; i < pts.length; i++) {
    while (dist[i] >= sD + 1000) {
      const f = (sD + 1000 - dist[i - 1]) / (dist[i] - dist[i - 1] || 1), t = active[i - 1] + (active[i] - active[i - 1]) * f;
      out.push({ m: 1000, s: t - sT, hr: timeAvg(pts, "hr", from + 1, i) });
      sD += 1000; sT = t; from = i;
    }
  }
  if (total - sD >= 50) out.push({ m: total - sD, s: active[active.length - 1] - sT, hr: timeAvg(pts, "hr", from + 1, pts.length - 1) });
  return out.map(x => ({ m: Math.round(x.m), s: Math.round(x.s * 10) / 10, hr: x.hr == null ? null : Math.round(x.hr) }));
}

/* ---------- Del archivo a una fuente ----------
   raw: { sport, sportKnown, points, laps, y lo que diga el reloj }. Devuelve { data, streams } */
function summarize(raw) {
  const pts = cleanPoints(raw.points || []), flags = [], n = pts.length;
  const cum = n > 1 ? cumulative(pts) : { dist: null, source: null, jumps: 0 };
  // Si la distancia por punto no llega a la que dice el reloj, no sirve para parciales ni para el tiempo en movimiento
  const far = cum.dist ? cum.dist[n - 1] : 0, usable = far > 0 && (raw.distanceM == null || Math.abs(far - raw.distanceM) < Math.max(100, raw.distanceM * 0.1));
  const act = usable ? activeSeconds(pts, cum.dist) : null, el = climb(pts);
  const start = raw.startMs != null ? raw.startMs : n ? pts[0].t : null;
  if (start == null) throw new Error("No tiene hora de inicio: parece una ruta, no una carrera hecha");
  const gps = pts.some(p => p.lat != null), cads = pts.map(p => p.cad).filter(v => v != null);
  if (!raw.sportKnown) flags.push("sinDeporte");
  if (raw.distanceM == null && cum.source === "gps") flags.push("distanciaGps");
  if (!gps) flags.push("sinGps");
  if (cum.jumps) flags.push("saltosGps");
  if (act && act.stopped > 30) flags.push("huecos");
  if (raw.ascentM == null && el) flags.push("desnivelCalculado");
  const pick = (a, b) => (a != null ? a : b), hrs = pts.map(p => p.hr).filter(v => v != null);
  const maxOf = a => a.reduce((x, y) => Math.max(x, y), -Infinity);
  const d = {
    sport: SPORT_LABEL[raw.sport] ? raw.sport : "run", sportKnown: !!raw.sportKnown, startUtc: new Date(start).toISOString(), tzOffsetMin: raw.tzOffsetMin,
    elapsedS: pick(raw.elapsedS, n > 1 ? (pts[n - 1].t - pts[0].t) / 1000 : null), timerS: raw.timerS, movingS: act ? act.active[n - 1] : null,
    distanceM: pick(raw.distanceM, far || null), ascentM: pick(raw.ascentM, el && el.up), descentM: pick(raw.descentM, el && el.down),
    avgHrBpm: pick(raw.avgHrBpm, n > 1 ? timeAvg(pts, "hr", 1, n - 1) : null), maxHrBpm: pick(raw.maxHrBpm, hrs.length ? maxOf(hrs) : null),
    avgCadenceSpm: pick(toSpm(raw.avgCad), cads.length ? toSpm(timeAvg(pts, "cad", 1, n - 1)) : null), maxCadenceSpm: toSpm(raw.maxCad),
    avgPowerW: pick(raw.avgPowerW, n > 1 ? timeAvg(pts, "pow", 1, n - 1) : null), caloriesKcal: raw.caloriesKcal,
    stepLengthM: raw.stepLengthM, verticalOscillationMm: raw.verticalOscillationMm, groundContactMs: raw.groundContactMs,
    laps: raw.laps || [], splits: act && cum.dist[n - 1] >= 1000 ? kmSplits(pts, cum.dist, act.active) : [], flags, device: raw.device || ""
  };
  const r = (v, k) => (v == null ? null : Math.round(v * k) / k);
  const streams = n > 1 ? {
    t: pts.map(p => Math.round((p.t - start) / 1000)), d: cum.dist ? cum.dist.map(v => r(v, 10)) : null,
    hr: hrs.length ? pts.map(p => p.hr) : null, ele: el ? pts.map(p => r(p.ele, 10)) : null, cad: cads.length ? pts.map(p => p.cad) : null,
    gps: gps ? pts.map(p => (p.lat == null ? null : [r(p.lat, 1e6), r(p.lon, 1e6)])) : null
  } : null;
  return { data: cleanData(d), streams };
}
// Sanea los datos de una fuente (también los que llegan en una copia de seguridad)
function cleanData(d) {
  const o = { sport: SPORT_LABEL[d.sport] ? d.sport : "run", sportKnown: !!d.sportKnown, startUtc: new Date(timeMs(d.startUtc)).toISOString(), device: String(d.device || "").slice(0, 60) };
  for (const k of Object.keys(ACT_NUM)) o[k] = inRange(d[k], ACT_NUM[k]);
  const lap = x => ({ m: inRange(x && x.m, [0, 5e5]), s: inRange(x && x.s, [0, 4e5]), hr: inRange(x && x.hr, [30, 250]) });
  for (const k of ["laps", "splits"]) o[k] = (Array.isArray(d[k]) ? d[k] : []).slice(0, 400).map(lap).filter(x => x.s != null);
  o.flags = (Array.isArray(d.flags) ? d.flags : []).filter(f => Object.prototype.hasOwnProperty.call(FLAG_TEXT, f));
  return o;
}
// Motivo por el que no puede ser una carrera, o ""
function activityProblem(d) {
  const sec = runSeconds(d), year = Number(d.startUtc.slice(0, 4));
  if (year < 2000 || timeMs(d.startUtc) > Date.now() + 864e5) return "La fecha del reloj no es válida";
  if (!sec || sec < 60) return "Dura menos de un minuto";
  if (d.distanceM != null && d.distanceM < 200) return "Tiene menos de 200 metros";
  if (d.distanceM > 200000 || sec > 48 * 3600) return "Es demasiado larga para ser una carrera";
  if (d.distanceM && sec / (d.distanceM / 1000) < 120) return "Va demasiado rápido para ser una carrera";
  return "";
}
function runSeconds(a) { return a.timerS != null ? a.timerS : a.movingS != null ? a.movingS : a.elapsedS; }

function rawFromGPX(root) {
  return kids(root, "trk").map(trk => {
    const points = [];
    kids(trk, "trkseg").forEach((seg, k) => { for (const p of kids(seg, "trkpt")) { const ext = kid(p, "extensions"); points.push({ t: timeMs(kidText(p, "time")), lat: toNum(p.a.lat), lon: toNum(p.a.lon), ele: toNum(kidText(p, "ele")), hr: deepNum(ext, ["hr", "heartrate"]), cad: deepNum(ext, ["cad", "cadence"]), pow: deepNum(ext, ["power", "PowerInWatts"]), seg: k }); } });
    if (points.length && !points.some(p => p.t != null)) throw new Error("No tiene horas: parece una ruta, no una carrera hecha");
    const type = (kidText(trk, "type") || "").toLowerCase();
    const run = /run|carrera|correr|^9$/.test(type), trail = /trail/.test(type);
    return { sport: trail ? "trail" : /treadmill/.test(type) ? "treadmill" : "run", sportKnown: run || trail, other: type && !run && !trail && !/^\d+$/.test(type) ? type : "", points, device: root.a.creator };
  }).filter(r => r.points.length);
}
function rawFromTCX(root) {
  return kids(kid(root, "Activities"), "Activity").map(a => {
    const points = [], laps = [], sum = { t: 0, d: 0, c: 0 };
    const L = kids(a, "Lap");
    L.forEach(l => {
      const s = toNum(kidText(l, "TotalTimeSeconds")), m = toNum(kidText(l, "DistanceMeters"));
      sum.t += s || 0; sum.d += m || 0; sum.c += toNum(kidText(l, "Calories")) || 0;
      if (s) laps.push({ m, s, hr: toNum(kidText(l, "AverageHeartRateBpm", "Value")) });
      kids(l, "Track").forEach(tr => { for (const p of kids(tr, "Trackpoint")) { const pos = kid(p, "Position"), ext = kid(p, "Extensions"), cad = toNum(kidText(p, "Cadence")); points.push({ t: timeMs(kidText(p, "Time")), lat: toNum(kidText(pos, "LatitudeDegrees")), lon: toNum(kidText(pos, "LongitudeDegrees")), ele: toNum(kidText(p, "AltitudeMeters")), d: toNum(kidText(p, "DistanceMeters")), hr: toNum(kidText(p, "HeartRateBpm", "Value")), cad: cad != null ? cad : deepNum(ext, ["RunCadence"]), pow: deepNum(ext, ["Watts"]) }); } });
    });
    const sport = (a.a.Sport || "").toLowerCase(), creator = kid(a, "Creator");
    return { sport: "run", sportKnown: sport === "running", other: sport && sport !== "running" && sport !== "other" ? sport : "", startMs: timeMs(L[0] && L[0].a.StartTime), points, laps: laps.length > 1 ? laps : [], timerS: sum.t || null, distanceM: sum.d || null, caloriesKcal: sum.c || null, device: creator ? kidText(creator, "Name") : "" };
  });
}
// fit: lo que devuelve fit-file-parser con { mode: "list", speedUnit: "m/s", lengthUnit: "m" }
function rawFromFIT(fit) {
  const act = fit.activity || {}, a = timeMs(act.timestamp), b = timeMs(act.local_timestamp);
  const tz = a != null && b != null ? Math.round((b - a) / 6e4 / 15) * 15 : null;
  const id = (Array.isArray(fit.file_ids) ? fit.file_ids[0] : fit.file_id) || {};
  if (id.type && id.type !== "activity") throw new Error("Es un archivo FIT, pero no de una actividad");
  const recs = (fit.records || []).map(r => ({ t: timeMs(r.timestamp), lat: r.position_lat, lon: r.position_long, ele: r.enhanced_altitude != null ? r.enhanced_altitude : r.altitude, d: r.distance, hr: r.heart_rate, cad: r.cadence, pow: r.power }));
  const key = id.serial_number && id.time_created ? [id.manufacturer, id.product, id.serial_number, new Date(id.time_created).toISOString()].join("|") : null;
  const device = [id.manufacturer, id.product_name].filter(x => typeof x === "string").join(" ");
  const sessions = fit.sessions && fit.sessions.length ? fit.sessions : [{}];
  return sessions.map(s => {
    const from = timeMs(s.start_time), el = s.total_elapsed_time, to = from != null && el ? from + el * 1000 + 2000 : null;
    const inside = x => sessions.length < 2 || from == null || to == null || (x >= from && x <= to);
    const sport = s.sport || "", sub = s.sub_sport || "", frac = s.avg_fractional_cadence || 0;
    const laps = (fit.laps || []).filter(l => inside(timeMs(l.start_time)) && l.total_timer_time > 0).map(l => ({ m: toNum(l.total_distance), s: l.total_timer_time, hr: toNum(l.avg_heart_rate) }));
    return {
      sport: /treadmill|indoor_running/.test(sub) ? "treadmill" : /trail/.test(sub) ? "trail" : "run", sportKnown: sport === "running", other: sport && !/^(running|generic)$/.test(sport) ? sport : "",
      startMs: from, tzOffsetMin: tz, points: recs.filter(p => inside(p.t)), laps: laps.length > 1 ? laps : [], elapsedS: toNum(el), timerS: toNum(s.total_timer_time), distanceM: s.total_distance > 0 ? s.total_distance : null,
      ascentM: toNum(s.total_ascent), descentM: toNum(s.total_descent), avgHrBpm: toNum(s.avg_heart_rate), maxHrBpm: toNum(s.max_heart_rate), avgCad: s.avg_cadence ? s.avg_cadence + frac : null, maxCad: toNum(s.max_cadence),
      avgPowerW: toNum(s.avg_power), caloriesKcal: toNum(s.total_calories), stepLengthM: s.avg_step_length ? s.avg_step_length / 1000 : null, verticalOscillationMm: toNum(s.avg_vertical_oscillation), groundContactMs: toNum(s.avg_stance_time), device, fitKey: key
    };
  });
}

/* ---------- Actividad = una o varias fuentes de la misma carrera ---------- */
function localDateOf(startUtc, tz) {
  const t = timeMs(startUtc);
  return tz == null ? toISO(new Date(t)) : new Date(t + tz * 6e4).toISOString().slice(0, 10);
}
function localTimeOf(a) {
  const t = timeMs(a.startUtc), d = new Date(a.tzOffsetMin == null ? t : t + a.tzOffsetMin * 6e4);
  return a.tzOffsetMin == null ? pad2(d.getHours()) + ":" + pad2(d.getMinutes()) : d.toISOString().slice(11, 16);
}
// Junta las fuentes: cada dato sale de la más completa que lo tenga, y fieldSource dice cuál
function composeActivity(id, sources) {
  const order = sources.map((s, i) => i).sort((a, b) => (FORMAT_RANK[sources[b].format] || 0) - (FORMAT_RANK[sources[a].format] || 0) || a - b);
  const a = { schema: 1, id, fieldSource: {}, sources }, best = sources[order[0]].data;
  for (const k of [...Object.keys(ACT_NUM), "laps", "splits"]) {
    const i = order.find(x => { const v = sources[x].data[k]; return Array.isArray(v) ? v.length : v != null; });
    a[k] = i == null ? (k === "laps" || k === "splits" ? [] : null) : sources[i].data[k];
    if (i != null) a.fieldSource[k] = i;
  }
  const known = order.find(i => sources[i].data.sportKnown);
  a.sport = known != null ? sources[known].data.sport : best.sport;
  a.sportKnown = known != null;
  a.startUtc = best.startUtc; a.device = best.device;
  const flagged = (k, f) => a.fieldSource[k] != null && sources[a.fieldSource[k]].data.flags.includes(f);      // el aviso es el de la fuente de ese dato
  a.flags = Object.keys(FLAG_TEXT).filter(f => (f === "sinDeporte" ? known == null : f === "sinGps" ? sources.every(s => s.data.flags.includes(f))
    : f === "desnivelCalculado" ? flagged("ascentM", f) : f === "huecos" ? flagged("splits", f) || best.flags.includes(f) : flagged("distanceM", f)));
  a.localDate = localDateOf(a.startUtc, a.tzOffsetMin);
  return a;
}
function makeSource(o) { return { provider: "archivo", format: o.format, sha: o.sha, index: o.index || 0, fitKey: o.fitKey ? o.fitKey + "#" + (o.index || 0) : null, importedAt: o.importedAt || new Date().toISOString(), data: o.data }; }
function sourceId(s) { return "a-" + s.sha.slice(0, 24) + "-" + s.index; }
function newActivity(source) { return composeActivity(sourceId(source), [source]); }
function mergeActivities(a, b) {
  const has = s => a.sources.some(x => x.sha === s.sha && x.index === s.index);
  return composeActivity(a.id, a.sources.concat(b.sources.filter(s => !has(s))));
}
function splitActivity(a) { return a.sources.map((s, i) => composeActivity(i ? sourceId(s) : a.id, [s])); }
// Lee una lista de actividades de una copia de seguridad: descarta lo que no se entienda
function cleanActivities(list) {
  const out = new Map();
  for (const a of Array.isArray(list) ? list.slice(0, 20000) : []) {
    try {
      const src = a.sources.slice(0, 10).filter(s => /^[0-9a-f]{64}$/.test(s.sha) && Object.prototype.hasOwnProperty.call(FORMAT_RANK, s.format)).map(s => ({
        provider: "archivo", format: s.format, sha: s.sha, index: Math.min(99, Math.max(0, s.index | 0)), fitKey: s.fitKey ? String(s.fitKey).slice(0, 200) : null,
        importedAt: new Date(timeMs(s.importedAt) || 0).toISOString(), data: cleanData(s.data) }));
      if (src.length && /^a-[0-9a-f]{24}-\d{1,2}$/.test(a.id)) out.set(a.id, composeActivity(a.id, src));
    } catch (e) { /* entrada dañada: fuera */ }
  }
  return [...out.values()];
}

/* ---------- Duplicados ---------- */
const DUP = { startS: 120, ratio: 0.03, minS: 30, minM: 100 };    // umbrales propios, sin calibrar todavía con datos reales
function closeEnough(a, b, min) { return a != null && b != null && Math.abs(a - b) <= Math.max(min, Math.max(a, b) * DUP.ratio); }
function sameDuration(a, b) { return ["timerS", "elapsedS", "movingS"].some(x => ["timerS", "elapsedS", "movingS"].some(y => closeEnough(a[x], b[y], DUP.minS))); }
// Compara una actividad nueva con las que hay → { kind: "igual" | "misma" | "duda" | "nueva", id, why }
function findDuplicate(n, list) {
  const src = n.sources[0];
  for (const a of list) if (a.sources.some(s => s.sha === src.sha && s.index === src.index)) return { kind: "igual", id: a.id, why: "Ya la tenías" };
  if (src.fitKey) for (const a of list) if (a.sources.some(s => s.fitKey === src.fitKey)) return { kind: "misma", id: a.id, why: "Es la misma grabación del reloj" };
  let doubt = null;
  const n0 = timeMs(n.startUtc), n1 = n0 + (n.elapsedS || runSeconds(n)) * 1000;
  for (const a of list) {
    const a0 = timeMs(a.startUtc), a1 = a0 + (a.elapsedS || runSeconds(a)) * 1000, gap = Math.abs(n0 - a0) / 1000;
    const dur = sameDuration(n, a), dis = closeEnough(n.distanceM, a.distanceM, DUP.minM);
    if (gap <= DUP.startS && dur && dis) return { kind: "misma", id: a.id, why: "Coinciden hora, duración y distancia" };
    const over = Math.min(n1, a1) - Math.max(n0, a0);
    if (over > 0.5 * Math.min(n1 - n0, a1 - a0)) doubt = doubt || { kind: "duda", id: a.id, why: "Se solapa en hora con otra, pero los datos no coinciden del todo" };
    // La hora de GPX y TCX a veces viene en otra zona: misma carrera, desplazada en cuartos de hora
    else if ((n.tzOffsetMin == null || a.tzOffsetMin == null) && dur && dis && gap <= 14 * 3600 && Math.abs(gap - Math.round(gap / 900) * 900) <= 60) doubt = doubt || { kind: "duda", id: a.id, why: "Es igual que otra salvo por la hora: puede ser un cambio de zona horaria" };
  }
  return doubt || { kind: "nueva", id: null, why: "" };
}

/* ---------- Actividades y registro ---------- */
function dayTotals(acts) {
  const m = acts.reduce((t, a) => t + (a.distanceM || 0), 0), s = acts.reduce((t, a) => t + (runSeconds(a) || 0), 0);
  return { km: acts.length && acts.every(a => a.distanceM) ? m / 1000 : null, sec: s || null };
}
// Completa lo medido de una entrada hecha. Solo cambia distancia y tiempo si no estaban medidos o venían de sus actividades:
// lo escrito a mano, la sensación, las molestias y las notas no se tocan. before: actividades que tenía enlazadas
function linkEntry(e, before, acts) {
  if (!e || e.status !== "done") return e;
  const o = Object.assign({}, e, { activityIds: acts.map(a => a.id) }), was = dayTotals(before), now = dayTotals(acts);
  if (!acts.length) return o;
  if (now.km && (!e.realKm || (before.length && was.km && Math.abs(e.km - was.km) < 0.05))) { o.km = now.km; o.realKm = true; }
  if (now.sec && (!e.realMin || (before.length && was.sec && Math.abs(e.min * 60 - was.sec) < 2))) { o.min = now.sec / 60; o.realMin = true; }
  return o;
}
