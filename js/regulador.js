/* Zancada · regulador: valora cada semana registrada y ajusta las siguientes. También el calendario (.ics).
   Funciones puras (sin DOM): las prueba tests/run.js.
   Reglas: lo no hecho no se recupera; lo ya pasado o registrado no cambia; solo cambian los días que quedan. */
"use strict";

const FEELS = [["facil", "Más fácil de lo previsto"], ["plan", "Como tocaba"], ["duro", "Más dura de lo previsto"]];
const ACTION_LABEL = { sube: "Sube un poco", sigue: "Sigue lo previsto", repite: "Se mantiene la carga", baja: "Baja la carga", pausa: "Vuelta suave" };
const SHORT_RATIO = 0.7;       // por debajo de esto, una sesión cuenta como «a medias»

function logOn(log, iso) { return log.find(e => e.date === iso) || null; }
function plannedRuns(week) { return week.sessions.filter(s => s.km > 0); }
// Minutos por km del plan, para estimar lo que falte (distancia o tiempo)
function minPerKm(plan, s) {
  if (s && s.km) return s.min / s.km;
  for (const w of plan.weeks) for (const x of w.sessions) if (x.km && x.type !== "carrera") return x.min / x.km;
  return FALLBACK_PACE / 60;
}
// Crea la entrada del registro. d: { status, km|null, sec|null, feel, pain, zones, notes }
// Sin distancia ni tiempo cuenta lo previsto; con uno solo, se estima el otro (realKm / realMin dicen qué es medido).
function makeEntry(plan, iso, d) {
  const s = sessionOn(plan, iso), p = s && s.km ? s : null, r = minPerKm(plan, p);
  const e = {
    date: iso, status: d.status, planned: p ? { title: p.title, type: p.type, km: p.km, min: p.min } : null,
    km: 0, min: 0, realKm: false, realMin: false, feel: null, pain: !!d.pain, zones: d.pain ? (d.zones || []) : [], notes: d.notes || ""
  };
  if (d.status !== "done") return e;
  e.feel = d.feel; e.realKm = d.km > 0; e.realMin = d.sec > 0;
  e.km = e.realKm ? d.km : e.realMin ? d.sec / 60 / r : p ? p.km : 0;
  e.min = e.realMin ? d.sec / 60 : e.km * r;
  return e;
}
function validateEntry(d, hasPlan) {
  const err = [];
  if (d.status === "skip") return err;
  if (d.km != null && !(d.km >= 0.2 && d.km <= 200)) err.push("La distancia tiene que estar entre 0,2 y 200 km");
  if (d.sec != null && !(d.sec >= 60 && d.sec <= 48 * 3600)) err.push("No entiendo el tiempo: escríbelo como 45:30 o 1:20:00");
  if (!err.length && d.km && d.sec && !(d.sec / d.km >= 120 && d.sec / d.km <= 1500)) err.push("Sale un ritmo de " + fmtPace(d.sec / d.km) + ": revisa la distancia y el tiempo");
  if (!hasPlan && !d.km && !d.sec) err.push("Pon la distancia o el tiempo");
  if (!["facil", "plan", "duro"].includes(d.feel)) err.push("Di cómo te ha ido");
  return err;
}
// Parte de la sesión prevista que se hizo (1 = entera)
function doneRatio(e, s, inMinutes) {
  if (e.realMin && (inMinutes || !e.realKm)) return e.min / s.min;
  return e.realKm ? e.km / s.km : 1;
}

// Valora una semana. prev: el cierre anterior (para detectar pausas y molestias repetidas)
function evaluateWeek(week, log, inMinutes, prev) {
  const runs = plannedRuns(week), end = addDaysISO(week.start, 6);
  const all = log.filter(e => e.date >= week.start && e.date <= end);
  const done = all.filter(e => e.status === "done");
  const raced = iso => runs.some(s => s.type === "carrera" && s.date === iso);        // una carrera es dura por definición: no cuenta como aviso
  const r = { planned: runs.length, done: 0, missing: 0, short: 0, hard: done.filter(e => e.feel === "duro" && !raced(e.date)).length, easy: done.filter(e => e.feel === "facil").length, pain: all.some(e => e.pain), zones: [...new Set(all.flatMap(e => e.zones || []))], empty: false };
  for (const s of runs) {
    const e = logOn(all, s.date);
    if (!e || e.status !== "done") r.missing++;
    else { r.done++; if (doneRatio(e, s, inMinutes) < SHORT_RATIO) r.short++; }
  }
  r.longest = Math.max(0, ...done.map(e => e.km));       // para no subir la larga sobre lo que no se corrió
  r.empty = runs.length > 0 && !done.length;
  if (r.pain) r.action = "baja";
  else if (r.empty && prev && prev.empty) r.action = "pausa";
  else if (r.missing || r.short || r.hard) r.action = "repite";
  else if (r.planned && r.easy > done.length / 2) r.action = "sube";
  else r.action = "sigue";
  r.repeatPain = r.pain && !!(prev && (prev.pain || prev.recentPain));
  r.recentPain = !!(prev && prev.pain);       // la molestia fue hace una semana: cuenta también para la siguiente
  return r;
}
function closureReason(c) {
  if (c.manual) return "Has seguido sin ajustar.";
  if (c.action === "baja") return "Has apuntado molestias" + (c.zones.length ? " (" + c.zones.join(", ").toLowerCase() + ")" : "") + ".";
  if (c.action === "pausa") return "Llevas dos semanas o más sin correr.";
  if (c.action === "sube") return "Lo hiciste todo y se te hizo fácil.";
  if (c.action === "sigue") return c.planned ? "Lo hiciste todo como tocaba." : "No había sesiones esta semana.";
  const why = [];
  if (c.empty) why.push("no corriste");
  else if (c.missing) why.push(c.missing === 1 ? "faltó una sesión" : "faltaron " + c.missing + " sesiones");
  if (c.short) why.push(c.short === 1 ? "una se quedó a medias" : c.short + " se quedaron a medias");
  if (c.hard) why.push(c.hard === 1 ? "una fue más dura de lo previsto" : c.hard + " fueron más duras de lo previsto");
  const t = why.length > 1 ? why.slice(0, -1).join(", ") + " y " + why[why.length - 1] : why[0];
  return t.replace(/^./, x => x.toUpperCase()) + ".";
}
// Qué cambia en la semana siguiente (next: esa semana ya recalculada)
function closureEffect(c, next) {
  if (c.manual || !next) return "";
  const taper = next.phase === "taper" || next.phase === "carrera";
  if (c.action === "baja") return "La siguiente baja de volumen y va sin día de calidad.";
  if (c.action === "pausa") return "Retomas con menos volumen y sin día de calidad.";
  if (taper) return "La siguiente ya es para llegar fresco a la carrera: no cambia.";
  if (next.phase === "recuperacion") return "La siguiente es de recuperación tras la carrera: no cambia.";
  if (next.race) return "La siguiente se adapta a tu carrera.";
  if (next.cutback) return "La siguiente es de descarga: no cambia.";
  if (c.action === "sube") return c.after > c.before + 0.2 ? "La siguiente sube algo más de lo previsto." : "La siguiente se queda como estaba: o ya estás en tu volumen, o subir más deprisa no conviene.";
  if (c.action === "repite") return "La siguiente no sube la carga. Lo que no hiciste no se recupera.";
  return "La siguiente sigue la progresión prevista.";
}

/* ---------- Cierre y recálculo ---------- */
function closedOf(plan) { return plan.closed || []; }
// Primera semana sin cerrar que ya ha empezado (la última del plan no se cierra: no hay nada detrás que ajustar)
function openWeekIndex(plan, today) {
  const i = closedOf(plan).length;
  return i < plan.weeks.length - 1 && plan.weeks[i].start <= today ? i : -1;
}
function missingLogs(week, log) { return plannedRuns(week).filter(s => !logOn(log, s.date)); }
// Semana terminada con sesiones sin apuntar: la app pregunta antes de cerrarla
function weekToClose(plan, today) {
  const i = openWeekIndex(plan, today);
  return i >= 0 && addDaysISO(plan.weeks[i].start, 6) < today ? plan.weeks[i] : null;
}
// Respaldo si el recálculo se rechaza tras molestias o una pausa: la semana siguiente baja igual y va sin calidad
function easeNext(weeks, closed, log, today) {
  const i = closed.length, relief = i && RELIEF[closed[i - 1].action];
  if (!relief || !weeks[i] || weeks[i].relief) return weeks;
  const sessions = weeks[i].sessions.map(s => (!s.km || s.type === "carrera" || s.date < today || logOn(log, s.date) ? s
    : Object.assign({}, s, { type: s.type === "larga" ? "larga" : "suave", title: s.type === "larga" ? s.title : "Rodaje suave", zone: s.type === "larga" ? "larga" : "suave", intensity: s.type === "larga" ? "larga" : "suave", detail: "Suave y sin forzar", km: Math.max(2, floor05(s.km * relief)), min: s.min * relief })));
  const w = Object.assign({}, weeks[i], { relief: true, cutback: false, sessions, km: Math.round(sessions.reduce((a, s) => a + s.km, 0) * 10) / 10, min: Math.round(sessions.reduce((a, s) => a + (s.min || 0), 0)) });
  return weeks.map((x, k) => (k === i ? w : x));
}
// Sin fecha: el día en que ya se corrió la distancia, o null si sigue pendiente. Si pasó sin correrla, se busca otra fecha
function ranOn(plan, cfg, log, today) {
  const d = plan.raceDate;
  if (cfg.goal.date || !d) return null;
  const e = logOn(log, d), c = closedOf(plan)[plan.weeks.findIndex(w => d >= w.start && d <= addDaysISO(w.start, 6))];
  return e ? (e.status === "done" ? d : null) : d < today && (!c || c.manual) ? d : null;
}
// Recalcula lo que queda con los cierres que hay. No toca semanas cerradas, días pasados ni sesiones apuntadas.
function rebuildPlan(plan, cfg, log, today) {
  const closed = closedOf(plan), outcomes = {};
  closed.forEach((c, i) => { outcomes[i] = { action: c.action, zones: c.zones, longest: c.manual ? null : c.longest }; });
  const fresh = generatePlan(cfg, { outcomes, closed: closed.length, ran: ranOn(plan, cfg, log, today) });
  const weeks = fresh.weeks.map((w, i) => {
    const old = plan.weeks[i];
    if (!old) return w;
    if (i < closed.length) return old;
    const keep = s => s.date < today || logOn(log, s.date);
    if (!old.sessions.some(keep)) return w;
    const sessions = w.sessions.map((s, d) => (keep(old.sessions[d]) ? old.sessions[d] : s));
    return Object.assign({}, w, { sessions, km: Math.round(sessions.reduce((a, s) => a + s.km, 0) * 10) / 10, min: Math.round(sessions.reduce((a, s) => a + (s.min || 0), 0)) });
  });
  const out = Object.assign({}, fresh, { createdAt: plan.createdAt, closed, weeks });
  // Si el plan recalculado no pasa la revisión, se queda el que había
  const a = auditPlan(out, cfg, { today, log });
  if (a.errores.length) return Object.assign({}, plan, { closed, rejected: a.errores.slice(0, 5), weeks: easeNext(plan.weeks, closed, log, today) });
  out.warnings = out.warnings.concat(a.avisos);
  return out;
}
// Cierra la semana i (o la vuelve a valorar si ya lo estaba) y devuelve el plan nuevo
function closeWeek(plan, cfg, log, i, today, manual) {
  const closed = closedOf(plan).slice(), prev = closed[i - 1], again = i < closed.length;
  const c = evaluateWeek(plan.weeks[i], log, cfg.volume.unit === "min", prev);
  if (manual) Object.assign(c, { manual: true, action: "sigue", empty: false });
  c.start = plan.weeks[i].start;
  const nx = plan.weeks[i + 1];
  c.before = again ? closed[i].before : nx ? nx.km : 0;
  closed[i] = c;
  const out = rebuildPlan(Object.assign({}, plan, { closed }), cfg, log, today);
  c.after = again && i < closed.length - 1 ? plan.closed[i].after : out.weeks[i + 1] ? out.weeks[i + 1].km : 0;
  return out;
}
// Cierra solas las semanas con todo apuntado
function autoClose(plan, cfg, log, today) {
  for (let i = openWeekIndex(plan, today); i >= 0 && !missingLogs(plan.weeks[i], log).length; i = openWeekIndex(plan, today)) plan = closeWeek(plan, cfg, log, i, today);
  return plan;
}
// Tras añadir, cambiar o borrar una entrada: si su semana ya estaba cerrada, se vuelve a valorar
function applyLogChange(plan, cfg, log, iso, today) {
  const i = plan.weeks.findIndex(w => iso >= w.start && iso <= addDaysISO(w.start, 6));
  const c = closedOf(plan)[i];
  if (c && !c.manual) plan = closeWeek(plan, cfg, log, i, today);
  return autoClose(plan, cfg, log, today);
}

/* ---------- Calendario (.ics) ---------- */
function icsText(v) { return String(v).replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/([,;])/g, "\\$1"); }
// El formato pide líneas de 75 bytes como mucho; las siguientes empiezan con un espacio
function icsFold(line) {
  let out = "", n = 0;
  for (const ch of line) {
    const cp = ch.codePointAt(0), b = cp < 0x80 ? 1 : cp < 0x800 ? 2 : cp < 0x10000 ? 3 : 4;
    if (n + b > 74) { out += "\r\n "; n = 1; }
    out += ch; n += b;
  }
  return out;
}
function planToICS(plan, cfg, today) {
  const d = iso => iso.replace(/-/g, "");
  const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
  const L = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Zancada//ES", "CALSCALE:GREGORIAN", "X-WR-CALNAME:Zancada"];
  for (const w of plan.weeks) for (const s of w.sessions) {
    if (!s.km || s.date < today) continue;
    const z = zoneText(s, plan, cfg), qty = cfg.volume.unit === "min" ? fmtMin(s.min) : fmtKm(s.km);
    const desc = [s.detail, "Zona " + z.z + " · esfuerzo " + z.rpe, z.pace && "Ritmo orientativo: " + z.pace, z.talk, s.care].filter(Boolean).join("\n");
    L.push("BEGIN:VEVENT", "UID:" + s.date + "@zancada", "DTSTAMP:" + stamp, "DTSTART;VALUE=DATE:" + d(s.date), "DTEND;VALUE=DATE:" + d(addDaysISO(s.date, 1)),
      "SUMMARY:" + icsText(s.title + " · " + qty), "DESCRIPTION:" + icsText(desc), "TRANSP:TRANSPARENT", "END:VEVENT");
  }
  // La fuerza, como evento aparte
  for (const w of plan.weeks) for (const s of strengthWeek(plan, cfg, w)) if (s.date >= today) L.push("BEGIN:VEVENT", "UID:" + s.date + "-fuerza@zancada", "DTSTAMP:" + stamp, "DTSTART;VALUE=DATE:" + d(s.date), "DTEND;VALUE=DATE:" + d(addDaysISO(s.date, 1)),
    "SUMMARY:" + icsText(s.kind === "extra" ? "Gemelo, sóleo y cadera" : "Fuerza " + s.kind.toUpperCase()), "DESCRIPTION:" + icsText("Los ejercicios están en Zancada."), "TRANSP:TRANSPARENT", "END:VEVENT");
  L.push("END:VCALENDAR");
  return L.map(icsFold).join("\r\n") + "\r\n";
}
