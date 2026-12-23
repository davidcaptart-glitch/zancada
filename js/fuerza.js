/* Zancada · fuerza: sesiones cortas en casa para los músculos que más usa el corredor.
   Propuesta general y propia, sin equipo. Quien ya entrena con Dominada solo recibe un complemento (gemelo, sóleo y cadera) en los días que diga.
   Funciones puras (sin DOM): las prueba tests/run.js. */
"use strict";

// Cada músculo, tres niveles. u: "reps" o "s"; lado: por cada pierna o lado; zonas: con molestias ahí, se deja
const STRENGTH = {
  cuadriceps: { name: "Cuádriceps y glúteo", why: "Sostienen cada apoyo y te frenan en las bajadas", zones: ["Rodilla"], steps: [
    { name: "Sentarte y levantarte de una silla", how: "Baja despacio, toca la silla y sube sin impulso.", sets: 3, n: 10, u: "reps" },
    { name: "Zancada atrás", how: "Paso largo hacia atrás y baja recto. La rodilla de delante mira al pie.", sets: 3, n: 8, u: "reps", lado: true },
    { name: "Sentadilla búlgara", how: "Pie de atrás apoyado en una silla. Baja en tres segundos.", sets: 3, n: 8, u: "reps", lado: true }] },
  isquios: { name: "Isquios y glúteo", why: "Te empujan hacia delante", zones: ["Espalda"], steps: [
    { name: "Puente de glúteo", how: "Tumbado boca arriba, sube la cadera y aguanta un segundo arriba.", sets: 3, n: 12, u: "reps" },
    { name: "Puente a una pierna", how: "La cadera sube recta, sin girarse.", sets: 3, n: 8, u: "reps", lado: true },
    { name: "Puente a una pierna con el pie en una silla", how: "Silla contra la pared. Baja despacio.", sets: 3, n: 8, u: "reps", lado: true }] },
  gemelo: { name: "Gemelo", why: "Es el muelle de cada zancada", zones: ["Gemelo", "Tendón de Aquiles", "Fascia plantar", "Tobillo"], steps: [
    { name: "Elevación de talones", how: "Rodillas rectas. Sube en un segundo y baja en tres.", sets: 3, n: 15, u: "reps" },
    { name: "Elevación de talón a una pierna", how: "Apóyate en la pared solo para el equilibrio.", sets: 3, n: 10, u: "reps", lado: true },
    { name: "Elevación a una pierna en un escalón", how: "El talón baja por debajo del escalón. Agárrate.", sets: 3, n: 10, u: "reps", lado: true }] },
  soleo: { name: "Sóleo", why: "El que más trabaja en los rodajes largos", zones: ["Gemelo", "Tendón de Aquiles", "Fascia plantar", "Tobillo"], steps: [
    { name: "Talones con las rodillas dobladas", how: "Espalda en la pared y rodillas algo dobladas. Sube y baja los talones.", sets: 3, n: 15, u: "reps" },
    { name: "Talón a una pierna con la rodilla doblada", how: "No estires la rodilla al subir.", sets: 3, n: 10, u: "reps", lado: true },
    { name: "Talón a una pierna en escalón, rodilla doblada", how: "Recorrido completo y lento. Agárrate.", sets: 3, n: 10, u: "reps", lado: true }] },
  cadera: { name: "Lateral de la cadera", why: "Evita que la pelvis caiga en cada paso", zones: ["Cadera"], steps: [
    { name: "Elevación lateral de pierna", how: "Tumbado de lado, sube la pierna de arriba sin girar la cadera.", sets: 2, n: 12, u: "reps", lado: true },
    { name: "Plancha lateral con rodillas", how: "Cuerpo en línea de hombro a rodilla.", sets: 2, n: 20, u: "s", lado: true },
    { name: "Plancha lateral", how: "Cuerpo en línea de hombro a pies.", sets: 2, n: 20, u: "s", lado: true }] },
  core: { name: "Abdomen y espalda", why: "Mantienen la postura cuando llega el cansancio", zones: ["Espalda"], steps: [
    { name: "Plancha con rodillas", how: "Glúteos apretados y espalda recta.", sets: 3, n: 20, u: "s" },
    { name: "Plancha", how: "Codos bajo los hombros. Respira.", sets: 3, n: 25, u: "s" },
    { name: "Plancha tocando hombros", how: "Brazos estirados. Toca un hombro y luego el otro sin mover la cadera.", sets: 3, n: 25, u: "s" }] }
};
const STRENGTH_KINDS = { a: ["cuadriceps", "gemelo", "cadera", "core"], b: ["isquios", "soleo", "cadera", "core"], extra: ["gemelo", "soleo", "cadera"] };
const PER_LEVEL = 8;            // sesiones bien hechas en cada nivel antes de pasar al siguiente
const MODES = ["propia", "dominada", "no"];

function strengthMode(cfg) { const m = cfg.strength && cfg.strength.mode; return MODES.includes(m) ? m : "propia"; }
// Lo mal que viene poner fuerza de pierna ese día de la semana (0 = lunes)
function strengthCost(d, cfg, qDay) {
  const next = (d + 1) % 7, prev = (d + 6) % 7, runs = cfg.days.includes(d);
  let c = runs ? 0.5 : 0;
  if (d === cfg.longDay) c += 8;
  if (next === cfg.longDay) c += 6;
  if (qDay != null && next === qDay) c += 4;
  if (prev === cfg.longDay) c += 2;
  if (d === qDay) c += 0.5;           // junto a la calidad: lo duro, el mismo día
  return c;
}
// Días de la semana para la fuerza: lejos de la tirada larga y de la calidad, y separados entre sí
function strengthDows(cfg, qDay, n) {
  const pool = strengthMode(cfg) === "dominada" && cfg.strength.days && cfg.strength.days.length ? cfg.strength.days : [0, 1, 2, 3, 4, 5, 6];
  const cost = d => strengthCost(d, cfg, qDay), by = (a, b) => cost(a) - cost(b) || a - b;
  const sorted = pool.slice().sort(by);
  if (n < 2 || pool.length < 2) return sorted.slice(0, Math.min(n, 1));
  let best = null;
  for (const a of pool) for (const b of pool) if (a < b) {
    const gap = Math.min(b - a, 7 - (b - a)), c = cost(a) + cost(b) + (gap === 1 ? 5 : gap === 2 ? 0.4 : 0);
    if (!best || c < best.c - 1e-9) best = { c, days: [a, b] };
  }
  return best.days;
}
// Cuántas tocan según la semana
function strengthCount(w) { return w.phase === "carrera" ? 0 : w.phase === "recuperacion" || w.race || w.relief || w.cutback || w.phase === "pico" || w.phase === "taper" ? 1 : 2; }
// Sesiones de fuerza de una semana: [{ date, kind }]
function strengthWeek(plan, cfg, w) {
  const mode = strengthMode(cfg), n = strengthCount(w);
  if (mode === "no" || !n) return [];
  const dows = strengthDows(cfg, plan.qualityDay, n), race = goalDate(plan, cfg), races = cleanRaces(cfg.races).concat(race ? { date: race, km: cfg.goal.distKm } : []);
  return dows.map((d, i) => ({ date: addDaysISO(w.start, d), kind: mode === "dominada" ? "extra" : n === 1 ? (w.n % 2 ? "a" : "b") : i ? "b" : "a" }))
    .filter(s => s.date >= plan.start && !races.some(r => { const n = daysBetween(s.date, r.date); return n >= 0 ? n < (r.date === race ? 6 : 4) : -n <= raceRules(r.km).rest + 1; }));
}
function strengthOn(plan, cfg, iso) { const w = weekOf(plan, iso); return (w && strengthWeek(plan, cfg, w).find(s => s.date === iso)) || null; }

// Nivel: sube solo con lo hecho antes de ese día. Las que costaron demasiado no cuentan
function strengthLevel(done, iso) {
  const ok = done.filter(e => e.date < iso && e.feel !== "duro").length;
  return { level: Math.min(2, Math.floor(ok / PER_LEVEL)), step: ok < PER_LEVEL * 3 ? ok % PER_LEVEL : PER_LEVEL - 1, ok };
}
// La sesión con sus ejercicios. Con molestias en una zona, se quitan los que la cargan
function strengthSession(kind, done, iso, zones) {
  const { level, step } = strengthLevel(done, iso), items = [], skipped = [];
  for (const id of STRENGTH_KINDS[kind] || []) {
    const m = STRENGTH[id];
    if (m.zones.some(z => (zones || []).includes(z))) { skipped.push(m.name); continue; }
    const x = m.steps[level], n = x.n + (x.u === "s" ? 5 : 1) * Math.floor(step / 2);
    items.push({ id, muscle: m.name, why: m.why, name: x.name, how: x.how, sets: x.sets, n, u: x.u, lado: !!x.lado });
  }
  const sec = items.reduce((a, x) => a + x.sets * ((x.u === "s" ? x.n : x.n * 3) * (x.lado ? 2 : 1) + 45), 0);
  return { kind, level: level + 1, items, skipped, min: items.length ? Math.round((sec + 120) / 60) : 0 };
}
function strengthQty(x) { return x.sets + " × " + x.n + (x.u === "s" ? " s" : "") + (x.lado ? " por lado" : ""); }
// Zonas con molestias: las de la configuración y las apuntadas en las dos últimas semanas
function soreZones(cfg, log, iso) {
  return [...new Set([...((cfg.limits && cfg.limits.zones) || []), ...log.filter(e => e.pain && e.date <= iso && daysBetween(e.date, iso) <= 14).flatMap(e => e.zones || [])])];
}
function cleanStrength(list) {
  const by = {};
  for (const e of Array.isArray(list) ? list : []) if (e && isISODate(e.date)) by[e.date] = { date: e.date, feel: ["facil", "plan", "duro"].includes(e.feel) ? e.feel : "plan" };
  return Object.keys(by).sort().map(k => by[k]);
}
