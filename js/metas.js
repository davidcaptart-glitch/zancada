/* Zancada · metas: las etapas hasta la distancia y el hito de cada semana. Todo sale del plan y del registro.
   Funciones puras (sin DOM): las prueba tests/run.js. */
"use strict";

const STEP_KM = [3, 5, 10, 15, 21.0975, 30];
function goalDate(plan, cfg) { return plan.raceDate || cfg.goal.date || null; }

// Etapas hacia la distancia: { km, label, date, week, done, goal }. date: cuándo se corrió o cuándo toca según el plan
function stagesOf(plan, cfg, log, today) {
  const goalKm = cfg.goal.distKm, from = cfg.level.longestKm || 0, out = [];
  const weekAt = iso => plan.weeks.findIndex(w => iso >= w.start && iso <= addDaysISO(w.start, 6)) + 1 || null;
  const ran = km => (log.find(e => e.status === "done" && e.realKm && e.date >= plan.start && e.km >= km - 0.05) || {}).date;
  for (const km of STEP_KM.filter(k => k > from && k < goalKm * 0.95)) {
    const done = ran(km);
    let date = done || null;
    if (!done) for (const w of plan.weeks) { const s = w.sessions.find(x => x.date >= today && x.km >= km && !logOn(log, x.date) && x.type !== "carrera"); if (s) { date = s.date; break; } }
    // Una etapa que solo se cumple el día de la meta no es un paso intermedio
    if (date && (done || date !== goalDate(plan, cfg))) out.push({ km, label: goalLabel({ distKm: km }), date, week: weekAt(date), done: !!done, goal: false });
  }
  const end = goalDate(plan, cfg), got = (log.find(e => e.status === "done" && e.date === end && e.km >= goalKm * 0.95) || {}).date;
  if (end) out.push({ km: goalKm, label: goalLabel(cfg.goal), date: got || end, week: weekAt(got || end), done: !!got, goal: true });
  for (const r of cleanRaces(cfg.races)) if (r.date >= plan.start && (!end || r.date < end)) { const e = logOn(log, r.date); if (!e || e.status === "done") out.push({ km: r.km, label: raceName(r), date: r.date, week: weekAt(r.date), done: !!e, goal: false, race: true }); }
  return out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}
// Lo que pide una semana: días, minutos, km y tirada larga
function weekTarget(w) {
  const runs = plannedRuns(w), long = runs.reduce((a, s) => (!a || s.km > a.km ? s : a), null);
  return { days: runs.length, min: runs.reduce((a, s) => a + s.min, 0), km: runs.reduce((a, s) => a + s.km, 0), long };
}
// El hito de la semana en una frase
function weekMilestone(plan, cfg, i) {
  const w = plan.weeks[i], t = weekTarget(w);
  if (!t.days) return "Semana de descanso";
  const race = w.sessions.find(s => s.type === "carrera");
  if (race) return race.date === goalDate(plan, cfg) ? "¡Tu día! " + (cfg.goal.name || goalLabel(cfg.goal)) : "Carrera: " + race.title;
  if (w.phase === "recuperacion") return "Recuperarte de la carrera";
  if (w.relief) return "Recuperar: semana corta y suave";
  if (w.cutback) return "Descargar: menos volumen para asimilar lo hecho";
  if (w.phase === "taper") return "Afinar: menos volumen para llegar fresco";
  const before = Math.max(cfg.level.longestKm || 0, ...plan.weeks.slice(0, i).flatMap(x => x.sessions.map(s => s.km)));
  const step = STEP_KM.filter(k => k > before && k <= t.long.km).pop();
  if (step) return "Tus primeros " + (step === 21.0975 ? "21 km" : fmtKm(step)) + " seguidos";
  const hard = x => x.sessions.some(s => s.type === "calidad");
  if (hard(w) && !plan.weeks.slice(0, i).some(hard)) return "Tu primera sesión de calidad";
  if (t.long.km > before) return "Tu carrera más larga: " + (cfg.volume.unit === "min" ? fmtMin(t.long.min) : fmtKm(t.long.km));
  if (i === 0) return "Coger el hábito: " + plural(t.days, "día") + " esta semana";
  return "Completar " + (t.days === 1 ? "tu sesión" : "las " + t.days + " sesiones");
}
// Cuánto se lleva de la semana
function weekProgress(w, log) {
  const t = weekTarget(w), end = addDaysISO(w.start, 6), done = log.filter(e => e.status === "done" && e.date >= w.start && e.date <= end);
  const days = done.length, min = done.reduce((a, e) => a + e.min, 0), long = Math.max(0, ...done.map(e => e.km));
  return { days, min, long, complete: t.days > 0 && days >= t.days && !!t.long && long >= t.long.km * 0.95 };
}
// Con fecha: cuándo se llegaría sin prisas. null si no hace falta decirlo
function comfortableDate(cfg) {
  if (!cfg.goal.date) return null;
  try { const d = generatePlan(Object.assign({}, cfg, { goal: { distKm: cfg.goal.distKm, date: null } })).raceDate; return d && d > cfg.goal.date ? d : null; } catch (e) { return null; }
}
