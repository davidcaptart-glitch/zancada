/* Zancada · carreras: qué distancias correr y cuándo, registro de carreras y su resultado.
   Las reglas de la semana previa y de la recuperación están en plan.js (raceRules, adaptToRaces). */
"use strict";

let K = null;                   // null | formulario { date, km, custom, name, goal, errors }
const RACE_KM = [5, 10, 21.0975];

/* ---------- Cálculo (sin pantalla) ---------- */
// Por meses, la carrera más larga que ya encaja: { month, km, times, date } o { month, none: true }
function raceSuggestions(plan, cfg, today) {
  const end = goalDate(plan, cfg), lastDay = addDaysISO(plan.weeks[plan.weeks.length - 1].start, 6), taken = cleanRaces(cfg.races), out = [], used = [];
  const until = end || lastDay, longBy = iso => Math.max(cfg.level.longestKm || 0, 0, ...plan.weeks.flatMap(w => w.sessions).filter(s => s.date < iso && s.type !== "carrera").map(s => s.km));
  const free = (iso, km) => (!end || daysBetween(iso, end) >= raceGap(km, cfg.goal.distKm)) && [...taken, ...used].every(r => Math.abs(daysBetween(r.date, iso)) >= (km > 12 || r.km > 12 ? 42 : km > 6 || r.km > 6 ? 21 : 14));
  for (let m = today.slice(0, 7); m <= until.slice(0, 7); m = addDaysISO(m + "-28", 7).slice(0, 7)) {
    // Fines de semana del mes a los que se puede llegar preparado; mejor los de descarga
    const days = plan.weeks.flatMap(w => [w.sessions[6], w.sessions[5]].map(s => ({ iso: s.date, cut: w.cutback, long: s.dow === cfg.longDay }))).filter(d => d.iso.slice(0, 7) === m && daysBetween(today, d.iso) >= 7 && d.iso < until);
    let best = null;
    for (const km of RACE_KM.filter(k => k < cfg.goal.distKm * 0.95 || k <= 5 && cfg.goal.distKm >= 5)) {
      const ok = days.filter(d => longBy(d.iso) >= interp(LONG_READY, km) - 0.01 && free(d.iso, km)).sort((a, b) => b.cut - a.cut || b.long - a.long || (a.iso < b.iso ? -1 : 1))[0];
      if (ok) best = { km, date: ok.iso };
    }
    const mine = taken.filter(r => r.date.slice(0, 7) === m);
    if (best && !mine.length) { used.push(best); out.push({ month: m, km: best.km, date: best.date, times: best.km <= 6 ? "1 o 2 en el mes" : best.km <= 12 ? "1 en el mes" : "1, y ninguna otra en seis semanas", mine }); }
    else if (days.length || mine.length) out.push({ month: m, none: true, mine });
  }
  return out;
}
// Revisa una carrera antes de apuntarla: { errors, warnings, asGoal }
function checkRace(r, plan, cfg, today) {
  const errors = [], warnings = [], lastDay = addDaysISO(plan.weeks[plan.weeks.length - 1].start, 6), end = goalDate(plan, cfg);
  if (!(r.km >= 1 && r.km <= 100)) errors.push("Elige una distancia entre 1 y 100 km");
  if (!isISODate(r.date)) errors.push("Pon la fecha de la carrera");
  else if (r.date < today) errors.push("La fecha ya ha pasado: apunta esa carrera en su día, desde el plan o el historial");
  if (errors.length) return { errors, warnings };
  if (r.goal) {
    if (daysBetween(today, r.date) < 7) errors.push("Tu objetivo tiene que ser al menos dentro de una semana");
    else if (daysBetween(today, r.date) > MAX_WEEKS * 7) errors.push("Está a más de un año: apúntala más adelante");
    return { errors, warnings };
  }
  if (r.km >= cfg.goal.distKm * 0.95) errors.push("Es la distancia de tu objetivo o más: márcala como «Mi gran objetivo» y el plan irá hacia ella");
  else if (cfg.goal.date && r.date > cfg.goal.date) errors.push("Cae después de tu objetivo: espera a tenerlo hecho o márcala como nuevo objetivo");
  else if (cfg.goal.date && daysBetween(r.date, cfg.goal.date) < raceGap(r.km, cfg.goal.distKm)) errors.push("Está demasiado cerca de tu objetivo: deja al menos " + raceGap(r.km, cfg.goal.distKm) + " días");
  else if (r.date > addDaysISO(lastDay, 60)) errors.push("Está bastante después de tu plan: márcala como «Mi gran objetivo»");
  const close = cleanRaces(cfg.races).find(x => x.date !== r.old && x.date !== r.date && Math.abs(daysBetween(x.date, r.date)) <= raceRules(x.date < r.date ? x.km : r.km).soft);
  if (cleanRaces(cfg.races).some(x => x.date === r.date && x.date !== r.old)) errors.push("Ya tienes una carrera ese día");
  if (close) warnings.push("Está muy cerca de " + raceName(close) + ": llegarás sin recuperar del todo.");
  const long = Math.max(cfg.level.longestKm || 0, ...plan.weeks.flatMap(w => w.sessions).filter(s => s.date < r.date && s.type !== "carrera").map(s => s.km));
  if (long < interp(LONG_READY, r.km) - 0.01) warnings.push("Para esa fecha tu carrera más larga será de " + fmtKm(long) + ". Es pronto para " + goalLabel({ distKm: r.km }).toLowerCase() + ": busca una más corta o una fecha posterior.");
  if (!errors.length && !cfg.goal.date && end && daysBetween(r.date, end) < raceGap(r.km, cfg.goal.distKm)) warnings.push("Tu reto de " + goalLabel(cfg.goal).toLowerCase() + " se retrasará para que llegues recuperado.");
  return { errors, warnings };
}
// Configuración nueva con la carrera dentro (old: fecha anterior si se está cambiando)
function withRace(cfg, r) {
  const races = cleanRaces(cfg.races).filter(x => x.date !== r.old && x.date !== r.date);
  if (r.goal) return Object.assign({}, cfg, { goal: { distKm: r.km, date: r.date, name: r.name || "" }, races });
  return Object.assign({}, cfg, { races: cleanRaces(races.concat({ date: r.date, km: r.km, name: r.name })) });
}

/* ---------- Pantallas ---------- */
function monthLabel(m) { return MONTHS[Number(m.slice(5)) - 1].replace(/^./, c => c.toUpperCase()) + (m.slice(0, 4) !== todayISO().slice(0, 4) ? " " + m.slice(0, 4) : ""); }
function raceResult(r) {
  const e = logOn(S.log, r.date);
  return !e ? "" : e.status !== "done" ? "No la corriste" : [fmtKm(e.km), e.realMin ? fmtTime(e.min * 60) : "", e.realMin && e.realKm ? fmtPace(e.min * 60 / e.km) : ""].filter(Boolean).join(" · ");
}
// Una carrera corrida y medida sirve de marca para los ritmos
function raceMark(r) {
  const e = logOn(S.log, r.date);
  if (!e || e.status !== "done" || !e.realMin || r.km < 3 || (e.realKm && Math.abs(e.km - r.km) > r.km * 0.05)) return null;
  const m = S.config.level.mark, sec = Math.round(e.min * 60);
  return daysBetween(r.date, todayISO()) > 90 || (m && m.distKm === r.km && m.sec === sec) ? null : { distKm: r.km, sec };
}
function racesCard() {
  const today = todayISO(), races = cleanRaces(S.config.races), sug = raceSuggestions(S.plan, S.config, today).slice(0, 6);
  const row = r => { const past = r.date < today || logOn(S.log, r.date), mark = raceMark(r); return `<div class="race"><div><b>${esc(raceName(r))}</b><span class="x">${esc(dayLabel(r.date))} · ${esc(goalLabel({ distKm: r.km }))}</span>${raceResult(r) ? `<span class="x">✓ ${esc(raceResult(r))}</span>` : ""}</div>
    ${past ? (logOn(S.log, r.date) ? (mark ? `<button type="button" class="mini" data-k-act="mark" data-d="${r.date}">Usar para mis ritmos</button>` : "") : `<button type="button" class="mini" data-log="${r.date}">Apuntar</button>`) : `<button type="button" class="mini" data-k-act="edit" data-d="${r.date}">Cambiar</button>`}</div>`; };
  return `<section class="card"><h2>Carreras</h2>
    ${races.length ? races.map(row).join("") : `<p class="muted small">Apunta las carreras en las que vayas a participar: el plan baja la semana de antes y te deja recuperar después.</p>`}
    <button type="button" class="btn primary block" style="margin-top:12px" data-k-act="new">Añadir una carrera</button>
    ${sug.length ? `<h3 style="margin-top:18px">Qué te conviene correr</h3>${sug.map(s => `<div class="race"><div><b>${esc(monthLabel(s.month))}</b><span class="x">${s.none ? (s.mine.length ? "Con la que tienes es suficiente" : "Mejor ninguna: toca entrenar o descansar") : esc(goalLabel({ distKm: s.km })) + " · " + s.times + `<br>Buen momento: ${esc(dayLabel(s.date))}`}</span></div>
      ${s.none ? "" : `<button type="button" class="mini" data-k-act="new" data-d="${s.date}" data-km="${s.km}">Añadir</button>`}</div>`).join("")}
      <p class="help">Son fechas orientativas. Zancada no conoce el calendario de carreras: busca una cerca de esos días.</p>` : ""}</section>`;
}
function renderRaceForm() {

  return `<section class="card"><h2>${K.old ? "Cambiar carrera" : "Nueva carrera"}</h2><form id="raceform" novalidate>
    <div class="field"><label for="k-name">Nombre</label><input type="text" id="k-name" maxlength="60" placeholder="Opcional" value="${esc(K.name)}"></div>
    <div class="field"><label for="k-date">Fecha</label><input type="date" id="k-date" min="${todayISO()}" value="${esc(K.date)}"></div>
    <div class="field"><span class="lbl">Distancia</span><div class="chips">${GOALS.map(g => `<button type="button" class="chip" data-k-act="km" data-km="${g.km}" aria-pressed="${K.km === g.km}">${esc(g.label)}</button>`).join("")}<button type="button" class="chip" data-k-act="km" data-km="otra" aria-pressed="${K.km === "otra"}">Otra</button></div>
      ${K.km === "otra" ? `<div class="inline" style="margin-top:10px"><input type="text" inputmode="decimal" id="k-custom" value="${esc(K.custom)}" placeholder="Distancia" aria-label="Distancia en km"><span class="muted">km</span></div>` : ""}</div>
    <div class="field"><span class="lbl">¿Qué es para ti?</span><div class="chips"><button type="button" class="chip" data-k-act="goal" data-v="" aria-pressed="${!K.goal}">Una carrera por el camino</button><button type="button" class="chip" data-k-act="goal" data-v="1" aria-pressed="${K.goal}">Mi gran objetivo</button></div>
      ${K.goal ? `<p class="help">El plan se rehará para llegar a ella. Sustituye a tu objetivo de ahora.</p>` : ""}</div>
    ${K.errors.length ? `<div class="error" role="alert">${K.errors.map(esc).join("<br>")}</div>` : ""}
    ${K.warnings.length ? `<div class="note" role="alert">${K.warnings.map(esc).join("<br>")}</div>` : ""}
    <div class="wz-nav"><button type="button" class="btn" data-k-act="cancel">Cancelar</button><button type="submit" class="btn primary">${K.warnings.length ? "Añadirla igualmente" : "Guardar"}</button></div></form>
    ${K.old ? `<button type="button" class="btn danger block" style="margin-top:12px" data-k-act="delete">Borrar carrera</button>` : ""}</section>`;
}
function openRace(o) { K = Object.assign({ old: null, date: "", km: null, custom: "", name: "", goal: false, errors: [], warnings: [] }, o); render(); window.scrollTo(0, 0); document.getElementById("main").focus(); }
function readRace() { const v = id => document.getElementById(id); if (v("k-name")) K.name = v("k-name").value; if (v("k-date")) K.date = v("k-date").value; if (v("k-custom")) K.custom = v("k-custom").value; }
// Aplica una configuración nueva al plan en marcha; false (y no cambia nada) si no sale un plan seguro
function applyConfig(cfg, why) {
  const errs = validateConfig(cfg);
  if (errs.length) return errs[0];
  let plan;
  try { plan = cfg.goal.date !== S.config.goal.date || cfg.goal.distKm !== S.config.goal.distKm ? makePlan(cfg) : rebuildPlan(S.plan, cfg, S.log, todayISO()); } catch (e) { return e.message; }
  if (plan.rejected && plan.rejected !== S.plan.rejected) return "Con esa carrera no sale un plan seguro. " + plan.rejected[0] + ".";
  makeSnapshot(why); S.config = cfg; S.plan = plan; save(); return "";
}
function saveRace() {
  readRace();
  const r = { old: K.old, date: K.date, km: K.km === "otra" ? num(K.custom) : K.km, name: K.name.trim().slice(0, 60), goal: K.goal }, c = checkRace(r, S.plan, S.config, todayISO());
  const seen = JSON.stringify(c.warnings) === JSON.stringify(K.warnings);
  K.errors = c.errors; K.warnings = c.errors.length ? [] : c.warnings;
  if (c.errors.length || (c.warnings.length && !seen)) { render(); const x = document.querySelector("#raceform [role=alert]"); if (x) x.scrollIntoView({ block: "center" }); return; }
  let cfg = withRace(S.config, r);
  if (r.goal) {            // objetivo nuevo: parte de hoy y del nivel de ahora
    const lv = currentLevel(S.log, S.plan, todayISO());
    cfg = Object.assign({}, cfg, { startDate: todayISO(), level: Object.assign({}, cfg.level, lv || {}) });
    if (cfg.volume.auto) cfg.volume = Object.assign({}, cfg.volume, { value: recommendedVolume(cfg) });
  }
  const err = applyConfig(cfg, "Antes de añadir una carrera");
  if (err) { K.errors = [err]; K.warnings = []; render(); return; }
  K = null; currentTab = "plan"; render(); window.scrollTo(0, 0);
  toast(r.goal ? "Nuevo objetivo: plan rehecho" : "Carrera añadida: el plan ya la tiene en cuenta");
}
if (typeof document !== "undefined") {
  document.addEventListener("submit", e => { if (e.target.id === "raceform") { e.preventDefault(); saveRace(); } });
  document.addEventListener("click", e => {
    const b = e.target.closest("[data-k-act]");
    if (!b || document.body.classList.contains("wizard")) return;
    const a = b.dataset.kAct, d = b.dataset.d;
    if (a === "new") openRace({ date: d || "", km: b.dataset.km ? Number(b.dataset.km) : null });
    else if (a === "edit") { const r = cleanRaces(S.config.races).find(x => x.date === d); if (r) { const std = GOALS.some(g => g.km === r.km); openRace({ old: d, date: d, name: r.name, km: std ? r.km : "otra", custom: std ? "" : String(r.km).replace(".", ",") }); } }
    else if (a === "cancel") { K = null; render(); }
    else if (a === "delete") {
      if (!confirm("¿Borrar esta carrera? El plan vuelve a contar con esa semana.")) return;
      const err = applyConfig(Object.assign({}, S.config, { races: cleanRaces(S.config.races).filter(x => x.date !== K.old) }), "Antes de borrar una carrera");
      if (err) { toast(err); return; }
      K = null; render(); toast("Carrera borrada");
    } else if (a === "mark") {
      const r = cleanRaces(S.config.races).find(x => x.date === d), m = r && raceMark(r); if (!m) return;
      const err = applyConfig(Object.assign({}, S.config, { level: Object.assign({}, S.config.level, { mark: m }) }), "Antes de actualizar los ritmos");
      if (err) { toast(err); return; }
      render(); toast("Ritmos actualizados con tu carrera");
    } else { readRace(); if (a === "km") K.km = b.dataset.km === "otra" ? "otra" : Number(b.dataset.km); else K.goal = !!b.dataset.v; K.errors = []; K.warnings = []; render(); }
  });
}
