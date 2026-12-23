/* Zancada · auditor: comprueba un plan antes de guardarlo, venga del generador, de un ajuste o de una copia.
   Funciones puras (sin DOM): las prueba tests/run.js.
   - errores: el plan no se guarda.   - avisos: se guarda y se explican. */
"use strict";

// opts.today: lo anterior a hoy ya pasó y no se juzga.  opts.log: lo apuntado tampoco.
function auditPlan(plan, cfg, opts) {
  opts = opts || {};
  const errores = [], avisos = [], lim = cfg.limits || {}, days = cfg.days, closed = (plan && plan.closed) || [];
  const err = (w, t) => errores.push((w ? "Semana " + w.n + ": " : "") + t);
  if (!plan || !Array.isArray(plan.weeks) || !plan.weeks.length) return { errores: ["El plan está vacío"], avisos };
  const fixed = s => (opts.today && s.date < opts.today) || (opts.log || []).some(e => e.date === s.date);
  const raceKm = w => w.sessions.reduce((a, s) => a + (s.type === "carrera" ? s.km : 0), 0);
  const longs = [], vols = [];

  for (let i = 0; i < plan.weeks.length; i++) {
    const w = plan.weeks[i];
    if (!w || !isISODate(w.start) || !Array.isArray(w.sessions) || w.sessions.length !== 7 || w.sessions.some((s, d) => !s || s.date !== addDaysISO(w.start, d))) { err(w, "los días no cuadran"); break; }
    if (dow(w.start) !== 0 || (i && daysBetween(plan.weeks[i - 1].start, w.start) !== 7)) err(w, "no sigue a la anterior");
    if (w.sessions.some(s => !Number.isFinite(s.km) || s.km < 0 || (s.km > 0 && !(s.min > 0)))) { err(w, "hay cantidades que no se entienden"); break; }
    const runs = w.sessions.filter(s => s.km > 0 && s.type !== "carrera"), open = i >= closed.length ? runs.filter(s => !fixed(s)) : [];

    if (open.some(s => !days.includes(dow(s.date)))) err(w, "hay carrera en un día que no elegiste");
    const quality = runs.filter(s => s.type === "calidad");
    if (open.some(s => s.type === "calidad")) {
      if (quality.length > 1) err(w, "hay más de un día de calidad");
      if (w.relief) err(w, "hay calidad en una semana de carga reducida");
    }
    if (lim.noIntervals && open.some(s => /Series|Cuestas/.test(s.title))) err(w, "hay series y pediste evitarlas");
    if (lim.noHills && open.some(s => /Cuestas/.test(s.title))) err(w, "hay cuestas y pediste evitarlas");

    // Ninguna sesión pasa del límite sobre la más larga del último mes, ni la larga del tope de tiempo
    const ref = Math.max(0, i < 4 ? cfg.level.longestKm || 0 : 0, ...longs.slice(-4));
    const cap = longCap(ref), top = longMaxKm(cfg, plan.paces);
    for (const s of open) {
      if (s.km > cap + 0.01) err(w, "una sesión de " + fmtKm(s.km) + " sube demasiado sobre la más larga del último mes (" + fmtKm(ref) + ")");
      if (s.type === "larga" && s.km > top + 0.01) err(w, "la tirada larga dura demasiado para tu ritmo");
    }
    // Volumen: sin saltos sobre el máximo de las cuatro semanas anteriores (las que están a medias no cuentan)
    const own = w.km - raceKm(w), partial = w.sessions.some(s => s.type === "antes"), before = vols.slice(-4).filter(v => v != null);
    if (before.length && i < 4) before.push(cfg.level.weeklyKm || 0);        // al empezar cuenta lo que ya corrías
    if (open.length && before.length && own > Math.max(Math.max(...before) * 1.12 + 3, cfg.days.length * 2 + 1.5)) err(w, "el volumen salta a " + fmtKm(own));
    vols.push(partial ? null : own);
    longs.push(Math.max(0, closed[i] && closed[i].longest || 0, ...runs.map(s => s.km)));
  }
  const race = cfg.goal.date || plan.raceDate || null;
  const raceDates = plan.weeks.flatMap(w => w.sessions.filter(s => s.type === "carrera").map(s => s.date)), known = new Set(cleanRaces(cfg.races).map(r => r.date));
  if (race && !raceDates.includes(race) || raceDates.some(d => d !== race && !known.has(d) && !(opts.today && d < opts.today))) err(null, "Hay una carrera fuera de su fecha");

  if (plan.qualityDay != null) {
    const x = Math.abs(plan.qualityDay - cfg.longDay);
    if (Math.min(x, 7 - x) === 1) avisos.push("El día de calidad queda pegado a la tirada larga. Si puedes, elige días que los separen.");
  }
  return { errores, avisos };
}
// Genera un plan y solo lo devuelve si pasa la revisión
function makePlan(cfg) {
  const plan = generatePlan(cfg), a = auditPlan(plan, cfg);
  if (a.errores.length) throw new Error("No he podido hacer un plan seguro con estos datos. " + a.errores[0] + ".");
  plan.warnings = plan.warnings.concat(a.avisos);
  return plan;
}
