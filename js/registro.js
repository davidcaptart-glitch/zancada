/* Zancada · registro: formulario para apuntar una sesión, cierre de la semana e historial. */
"use strict";

let R = null;         // borrador del registro abierto (null = formulario cerrado)

const LOG_ERR = () => (R.errors && R.errors.length ? `<div class="error" role="alert">${R.errors.map(esc).join("<br>")}</div>` : "");

/* ---------- Formulario ---------- */
function openLog(iso) {
  if (!isISODate(iso) || iso > todayISO()) return;
  const e = logOn(S.log, iso), acts = actsOn(iso), sum = dayTotals(acts), fresh = acts.length && (!e || e.status === "skip");
  const km = e && e.realKm ? e.km : fresh ? sum.km : null, sec = e && e.realMin ? e.min * 60 : fresh ? sum.sec : null;
  R = { date: iso, exists: !!e, acts: acts.length, status: fresh ? "done" : e ? e.status : "done", km: km ? String(Math.round(km * 100) / 100).replace(".", ",") : "", time: sec ? fmtTime(sec) : "",
    feel: e ? e.feel : null, pain: !!(e && e.pain), zones: e ? e.zones.slice() : [], notes: e ? e.notes : "", errors: [] };
  render(); window.scrollTo(0, 0); document.getElementById("main").focus();
}
function closeLog() { R = null; render(); window.scrollTo(0, 0); }
function readLog() {
  if (!R) return;
  const v = id => document.getElementById(id);
  if (v("r-km")) R.km = v("r-km").value;
  if (v("r-time")) R.time = v("r-time").value;
  if (v("r-pain")) R.pain = v("r-pain").checked;
  if (v("r-notes")) R.notes = v("r-notes").value;
}
function logPlanned() {
  const s = sessionOn(S.plan, R.date);
  if (s && s.km) return s;
  const e = logOn(S.log, R.date);          // de un plan anterior
  return e && e.planned && e.planned.km ? e.planned : null;
}
function paceHint() {
  const km = num(R.km), sec = parseTime(R.time);
  return km > 0 && sec ? "Ritmo medio: " + fmtPace(sec / km) : "";
}
function rchip(k, v, label, on) { return `<button type="button" class="chip" data-r="${k}" data-v="${esc(v)}" aria-pressed="${on ? "true" : "false"}">${esc(label)}</button>`; }
function renderLogForm() {
  const p = logPlanned(), done = R.status === "done" || !p;
  return `<section class="card" aria-labelledby="r-t">
    <p class="eyebrow">${esc(longDate(R.date))}</p>
    <h2 id="r-t">${p ? esc(p.title) : "Carrera por libre"}</h2>
    ${p ? `<p class="muted small">Previsto: ${qtyMain(p)} ${esc(qtyAlt(p))}</p>
      <div class="chips" role="group" aria-label="¿La hiciste?">${rchip("status", "done", "La hice", done)}${rchip("status", "skip", "No la hice", !done)}</div>` : ""}
    <form id="logform" novalidate>
    ${done && R.acts ? `<p class="note info">${esc(actsLine(actsOn(R.date)))}</p>` : ""}
    ${done ? `
      <div class="two">
        <div class="field"><label for="r-km">Distancia (km)</label><input id="r-km" type="text" inputmode="decimal" autocomplete="off" value="${esc(R.km)}"></div>
        <div class="field"><label for="r-time">Tiempo</label><input id="r-time" type="text" autocomplete="off" placeholder="45:30" value="${esc(R.time)}"></div>
      </div>
      <p class="help" id="r-pace" aria-live="polite">${esc(paceHint())}</p>
      <p class="help">${p ? "Si no lo mediste, déjalo vacío: cuenta lo previsto." : "Con uno de los dos basta."} El tiempo, en minutos:segundos o en horas:minutos:segundos.</p>
      <div class="field"><span class="lbl">¿Cómo te ha ido?</span><div class="chips" role="group" aria-label="Sensación">${FEELS.map(([v, l]) => rchip("feel", v, l, R.feel === v)).join("")}</div></div>`
    : `<p class="muted" style="margin-top:14px">No pasa nada: no se recupera ni se acumula.</p>`}
      <label class="check"><input type="checkbox" id="r-pain"${R.pain ? " checked" : ""}><span>${done ? "He tenido molestias" : "Ha sido por molestias"}<br><span class="muted small">La semana siguiente bajará la carga.</span></span></label>
      ${R.pain ? `<div class="field"><span class="lbl">¿Dónde?</span><div class="chips" role="group" aria-label="Zona de la molestia">${LIMIT_ZONES.map(z => rchip("zone", z, z, R.zones.includes(z))).join("")}</div>
        <p class="note">Si el dolor es fuerte, te cambia la pisada o no se va en unos días, no corras y consulta a un profesional sanitario.</p></div>` : ""}
      <div class="field"><label for="r-notes">Notas (opcional)</label><textarea id="r-notes" maxlength="500">${esc(R.notes)}</textarea></div>
      ${LOG_ERR()}
      <div class="wz-nav"><button type="button" class="btn" data-r="cancel">Cancelar</button><button type="submit" class="btn primary">Guardar</button></div>
      ${R.exists ? `<button type="button" class="btn ghost block" data-r="delete" style="margin-top:8px">Borrar este registro</button>` : ""}
    </form></section>`;
}
// Aplica un cambio del registro y avisa si se ha cerrado (o vuelto a valorar) una semana
function commitLog(iso, msg) {
  const before = JSON.stringify(closedOf(S.plan));
  S.plan = applyLogChange(S.plan, S.config, S.log, iso, todayISO());
  save();
  toast(JSON.stringify(closedOf(S.plan)) !== before ? msg + ". Plan ajustado" : msg);
}
function saveLog() {
  readLog();
  const p = logPlanned(), done = R.status === "done" || !p;
  const d = { status: done ? "done" : "skip", km: R.km.trim() ? num(R.km) : null, sec: R.time.trim() ? parseTime(R.time) || 0 : null, feel: R.feel, pain: R.pain, zones: R.zones, notes: R.notes.trim() };
  if (Number.isNaN(d.km)) d.km = 0;
  R.errors = validateEntry(d, !!p);
  if (R.errors.length) { render(); const er = document.querySelector("#logform .error"); if (er) er.scrollIntoView({ block: "center" }); return; }
  const iso = R.date, old = logOn(S.log, iso), e = makeEntry(S.plan, iso, d);
  if (!e.planned && old && old.planned) {       // sesión de un plan anterior: se conserva lo que estaba previsto
    e.planned = old.planned;
    if (done && !e.realKm && !e.realMin) { e.km = old.planned.km; e.min = old.planned.min; }
  }
  if (done) e.activityIds = actsOn(iso).map(a => a.id);
  S.log = cleanLog(S.log.filter(x => x.date !== iso).concat(e));
  R = null;
  commitLog(iso, "Apuntado"); render(); window.scrollTo(0, 0);
}
function deleteLog() {
  if (!confirm("¿Borrar este registro?")) return;
  const iso = R.date;
  S.log = S.log.filter(x => x.date !== iso);
  R = null;
  commitLog(iso, "Registro borrado"); render(); window.scrollTo(0, 0);
}

/* ---------- Trozos para otras pantallas ---------- */
function entryQty(e) { return e.status === "skip" ? "No hecha" : useMinutes() ? fmtMin(e.min) : fmtKm(e.km); }
function entryLine(e) {
  if (e.status === "skip") return e.pain ? "No hecha, por molestias" : "No hecha";
  const f = FEELS.find(x => x[0] === e.feel);
  return [e.realKm ? fmtKm(e.km) : "", e.realMin ? fmtTime(e.min * 60) : "", e.realKm && e.realMin ? fmtPace(e.min * 60 / e.km) : "", !e.realKm && !e.realMin ? "Hecha como estaba prevista" : "", f ? f[1].toLowerCase() : "", e.pain ? "con molestias" : ""].filter(Boolean).join(" · ");
}
// Botón o resumen del registro bajo la sesión del día
function logBlock(s) {
  if (s.date > todayISO()) return "";
  const e = logOn(S.log, s.date);
  if (e) return `<div class="logged"><span>${e.status === "done" ? "✓ " : ""}${esc(entryLine(e))}</span><button type="button" class="btn" data-log="${s.date}">Cambiar</button></div>`;
  if (s.km) return `<button type="button" class="btn primary block" style="margin-top:14px" data-log="${s.date}">Apuntar sesión</button>`;
  return `<button type="button" class="btn block" style="margin-top:12px" data-log="${s.date}">Apuntar una carrera por libre</button>`;
}
// Semana terminada con sesiones sin apuntar
function closeCard() {
  const w = weekToClose(S.plan, todayISO());
  // Con actividades importadas de esa semana sin valorar, primero se valoran: si no, contarían como no hechas
  if (!w || pendingDays().some(d => d >= w.start && d <= addDaysISO(w.start, 6))) return "";
  const miss = missingLogs(w, S.log);
  return `<section class="card"><p class="eyebrow">Cerrar la semana ${w.n}</p>
    <p>${miss.length === 1 ? "Queda una sesión sin apuntar." : "Quedan " + miss.length + " sesiones sin apuntar."} Al cerrar la semana se ajusta la siguiente.</p>
    <div class="stack">${miss.map(s => `<button type="button" class="btn block spread" data-log="${s.date}"><span>${esc(s.title)}</span><span class="muted small">${DSHORT[s.dow]} ${esc(shortDate(s.date))}</span></button>`).join("")}</div>
    <div class="wz-nav"><button type="button" class="btn" data-act="close-manual">Seguir sin ajustar</button><button type="button" class="btn primary" data-act="close-week">No hice ${miss.length === 1 ? "esa" : "esas"}</button></div>
  </section>`;
}
// Qué se decidió al cerrar la última semana (se ve durante la semana siguiente)
function lastClosureCard() {
  const cl = closedOf(S.plan), i = cl.length - 1, c = cl[i];
  if (!c || c.manual || daysBetween(c.start, todayISO()) > 13) return "";
  const next = S.plan.weeks[i + 1];
  return `<section class="card adj"><p class="eyebrow">Semana ${i + 1} cerrada</p><h3>${esc(ACTION_LABEL[c.action])}</h3>
    <p>${esc(closureReason(c))} ${esc(closureEffect(c, next))}</p>
    ${next ? `<p class="small muted">Semana ${i + 2}: <b>${qtyMain(next)}</b></p>` : ""}
    ${c.repeatPain ? `<p class="note">Las molestias se repiten. Lo prudente es parar y consultar a un profesional sanitario antes de seguir con el plan.</p>` : ""}</section>`;
}

/* ---------- Historial ---------- */
function weekActual(w) {
  const end = addDaysISO(w.start, 6), es = S.log.filter(e => e.status === "done" && e.date >= w.start && e.date <= end);
  return { km: es.reduce((a, e) => a + e.km, 0), min: es.reduce((a, e) => a + e.min, 0) };
}
function compareChart(weeks) {
  const W = 320, H = 130, padB = 16, k = useMinutes() ? "min" : "km", bw = W / Math.max(weeks.length, 6);
  const data = weeks.map(w => ({ n: w.n, plan: w[k], real: weekActual(w)[k] }));
  const max = Math.max(1, ...data.flatMap(d => [d.plan, d.real])), f = v => (useMinutes() ? fmtMin(v) : fmtKm(v));
  const bar = (x, v, cls) => { const h = (v / max) * (H - padB - 16); return v > 0 ? `<rect class="${cls}" x="${x.toFixed(1)}" y="${(H - padB - h).toFixed(1)}" width="${(bw * 0.36).toFixed(1)}" height="${h.toFixed(1)}" rx="2"/>` : ""; };
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc("Previsto y hecho por semana. " + data.map(d => `Semana ${d.n}: previsto ${f(d.plan)}, hecho ${f(d.real)}`).join(". "))}">
    ${data.map((d, i) => `<g><title>Semana ${d.n}: previsto ${f(d.plan)}, hecho ${f(d.real)}</title>${bar(i * bw + bw * 0.12, d.plan, "b-plan")}${bar(i * bw + bw * 0.52, d.real, "b-real")}<text x="${(i * bw + bw / 2).toFixed(1)}" y="${H - 3}" text-anchor="middle">${d.n}</text></g>`).join("")}
    <text x="2" y="10">${f(max)}</text></svg>
    <div class="legend"><span><i style="background:var(--surface-3)"></i>Previsto</span><span><i style="background:var(--accent)"></i>Hecho</span></div>`;
}
function renderHistorial() {
  const today = todayISO(), started = S.plan.weeks.filter(w => w.start <= today).slice(-12);
  const done = S.log.filter(e => e.status === "done");
  if (!S.log.length) return `<section class="card hero"><h2>Aún no hay nada apuntado</h2><p class="muted">Apunta cada sesión desde «Hoy»: con eso el plan se ajusta cada semana.</p></section>` + actsCard();
  const km = done.reduce((a, e) => a + e.km, 0), min = done.reduce((a, e) => a + e.min, 0);
  const est = done.some(e => !e.realKm || !e.realMin);
  return `<section class="card"><h2>Lo que llevas</h2>
    <div class="zone"><div><b>${done.length}</b><span>${done.length === 1 ? "Carrera" : "Carreras"}</span></div><div><b>${fmtKm(km)}</b><span>Distancia</span></div><div><b>${fmtMin(min)}</b><span>Tiempo</span></div></div>
    ${est ? `<p class="help">Incluye estimaciones en las carreras sin distancia o sin tiempo.</p>` : ""}</section>
  ${started.length ? `<section class="card"><h3>Previsto y hecho por semana</h3>${compareChart(started)}</section>` : ""}
  <section class="card flush"><h3>Sesiones</h3>${S.log.slice().reverse().map(e => `<button type="button" class="sess entry" data-log="${e.date}">
      <span class="d">${DSHORT[dow(e.date)]}<b>${esc(shortDate(e.date))}</b></span>
      <span><span class="t">${esc(e.planned ? e.planned.title : "Carrera por libre")}</span><span class="x">${esc(entryLine(e))}</span>${e.notes ? `<span class="x">${esc(e.notes)}</span>` : ""}</span>
      <span class="q">${e.status === "done" ? entryQty(e) : "–"}</span></button>`).join("")}</section>` + actsCard();
}
function exportICS() {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([planToICS(S.plan, S.config, todayISO())], { type: "text/calendar" }));
  a.download = "zancada.ics";
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/* ---------- Eventos ---------- */
function logClick(e) {
  if (document.body.classList.contains("wizard")) return;
  const open = e.target.closest("[data-log]");
  if (open) { openLog(open.dataset.log); return; }
  const b = R && e.target.closest("[data-r]");
  if (!b) return;
  readLog();
  const k = b.dataset.r, v = b.dataset.v;
  if (k === "cancel") { closeLog(); return; }
  if (k === "delete") { deleteLog(); return; }
  if (k === "zone") { const i = R.zones.indexOf(v); if (i >= 0) R.zones.splice(i, 1); else R.zones.push(v); }
  else R[k] = v;
  R.errors = [];
  render();
  const again = [...document.querySelectorAll(`[data-r="${k}"]`)].find(x => x.dataset.v === v);
  if (again) again.focus();
}
if (typeof document !== "undefined") {
  document.addEventListener("click", logClick);
  document.addEventListener("submit", e => { if (e.target.id === "logform") { e.preventDefault(); saveLog(); } });
  document.addEventListener("input", e => { if (R && (e.target.id === "r-km" || e.target.id === "r-time")) { readLog(); document.getElementById("r-pace").textContent = paceHint(); } });
  document.addEventListener("change", e => { if (R && e.target.id === "r-pain") { readLog(); render(); document.getElementById("r-pain").focus(); } });
}
