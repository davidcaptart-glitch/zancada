/* Zancada · connect: pantallas para importar actividades, verlas y gestionarlas. */
"use strict";

let C = null;         // null | { view: "reading" } | { view: "preview", items } | { view: "detail", id }

/* ---------- Textos ---------- */
function actTitle(a) { return a.sport === "run" && !a.sportKnown ? "Actividad" : SPORT_LABEL[a.sport]; }
function actPace(a) { const s = runSeconds(a); return a.distanceM && s ? fmtPace(s / (a.distanceM / 1000)) : ""; }
function km2(m) { return (m / 1000).toFixed(2).replace(".", ",") + " km"; }
function actLine(a) { return [a.distanceM ? km2(a.distanceM) : "Sin distancia", fmtTime(runSeconds(a)), actPace(a), a.avgHrBpm ? Math.round(a.avgHrBpm) + " ppm" : ""].filter(Boolean).join(" · "); }
function actsLine(list) { return (list.length > 1 ? "De tus " + list.length + " actividades importadas: " : "De tu actividad importada: ") + list.map(actLine).join(" + "); }
function actWhen(a) { return longDate(a.localDate).replace(/^./, x => x.toUpperCase()) + (a.localDate.slice(0, 4) !== todayISO().slice(0, 4) ? " de " + a.localDate.slice(0, 4) : "") + ", " + localTimeOf(a); }

/* ---------- Trozos para otras pantallas ---------- */
// Días del plan con una actividad importada y sin apuntar cómo fue (últimas dos semanas)
function pendingDays() {
  const today = todayISO(), from = addDaysISO(today, -14);
  return [...new Set(ACTS.map(a => a.localDate))].filter(d => d >= from && d <= today && d >= S.plan.start && (logOn(S.log, d) || {}).status !== "done").sort();
}
function pendingCard() {
  const days = pendingDays();
  if (!days.length) return "";
  return `<section class="card adj"><p class="eyebrow">${days.length === 1 ? "Actividad importada" : "Actividades importadas"}</p><h3>¿Cómo te fue?</h3>
    <p class="small muted">La distancia y el tiempo ya están. Falta tu sensación para ajustar el plan.</p>
    <div class="stack">${days.map(d => `<button type="button" class="btn block spread" data-log="${d}"><span>${DSHORT[dow(d)]} ${esc(shortDate(d))}</span><span class="muted small">${esc(actsOn(d).map(a => (a.distanceM ? km2(a.distanceM) : fmtTime(runSeconds(a)))).join(" + "))}</span></button>`).join("")}</div></section>`;
}
function actsCard() {
  if (!ACTS.length) return `<section class="card"><h3>Actividades importadas</h3><p class="small muted">Trae tus carreras desde el archivo de tu reloj o de otra app.</p><button type="button" class="btn block" data-c="pick">Importar actividades</button></section>`;
  const all = C_ALL || ACTS.length <= 10, list = all ? ACTS : ACTS.slice(0, 10);
  return `<section class="card flush"><h3>Actividades importadas</h3>${list.map(a => `<button type="button" class="sess entry" data-c="open" data-id="${esc(a.id)}">
      <span class="d">${DSHORT[dow(a.localDate)]}<b>${esc(shortDate(a.localDate))}</b></span>
      <span><span class="t">${esc(actTitle(a))}</span><span class="x">${esc([fmtTime(runSeconds(a)), actPace(a), a.avgHrBpm ? Math.round(a.avgHrBpm) + " ppm" : ""].filter(Boolean).join(" · "))}</span></span>
      <span class="q">${a.distanceM ? fmtKm(a.distanceM / 1000) : "–"}</span></button>`).join("")}
    <div class="stack" style="padding:12px 18px">${all ? "" : `<button type="button" class="btn block" data-c="all">Ver las ${ACTS.length}</button>`}<button type="button" class="btn block" data-c="pick">Importar actividades</button></div></section>`;
}
let C_ALL = false;
function connectCard() {
  const last = ACTS.flatMap(a => a.sources.map(s => s.importedAt)).sort().pop();
  return `<section class="card"><h3>Zancada Connect</h3>
    <p class="small muted">Trae tus carreras desde archivos FIT, GPX o TCX, también en .zip. Se leen en tu móvil y no se envían a ningún sitio.</p>
    ${ACTS.length ? `<p class="small">${plural(ACTS.length, "actividad", "actividades")} · última importación el ${esc(shortDate(toISO(new Date(last))))}</p>` : ""}
    <button type="button" class="btn primary block" data-c="pick">Importar actividades</button>
    <p class="help">En Garmin Connect (web), abre la actividad, pulsa el engranaje y elige «Exportar archivo».</p>
    <label class="check"><input type="checkbox" id="c-gps"${S.prefs.keepGps ? " checked" : ""}><span>Guardar también el recorrido<br><span class="muted small">Tu ubicación y el archivo original, solo en este móvil. Nunca van en la copia de seguridad.</span></span></label>
    <dl class="sum"><dt>Garmin</dt><dd>Conexión directa pendiente. De momento, con archivos.</dd>
      <dt>Strava</dt><dd>Sin conexión: sus condiciones no permiten usar los datos para ajustar un plan.</dd></dl></section>`;
}

/* ---------- Pantallas ---------- */
function renderConnect() {
  if (C.view === "reading") return `<section class="card hero" aria-live="polite"><h2>Leyendo…</h2><p class="muted">${esc(C.text || "")}</p></section>`;
  return C.view === "detail" ? renderActivity() : renderPreview();
}
function renderPreview() {
  const good = C.items.filter(i => !i.error && i.dup.kind !== "igual"), same = C.items.filter(i => !i.error && i.dup.kind === "igual"), bad = C.items.filter(i => i.error);
  const n = good.filter(i => !i.off).length;
  const other = id => ACTS.concat(C.items.filter(i => i.activity).map(i => i.activity)).find(a => a.id === id);
  return `<section class="card"><h2>${good.length ? "Revisa antes de guardar" : "Nada nuevo que guardar"}</h2>
    ${good.length ? `<p class="muted small">Quita la marca de lo que no quieras.</p>` : ""}</section>
  ${good.map(i => { const a = i.activity, k = C.items.indexOf(i), o = i.dup.id && other(i.dup.id); return `<section class="card">
    <label class="check" style="margin-top:0"><input type="checkbox" data-c-on="${k}"${i.off ? "" : " checked"}><span><b>${esc(actTitle(a))}</b> · ${esc(actWhen(a))}<br><span class="small">${esc(actLine(a))}</span></span></label>
    ${a.flags.includes("sinDeporte") ? `<p class="note">El archivo no dice qué deporte es: comprueba que sea una carrera.</p>` : ""}
    ${i.dup.kind === "misma" ? `<p class="help">Es la misma carrera que otra: se juntan. ${esc(i.dup.why)}.</p>` : ""}
    ${i.dup.kind === "duda" && !i.off ? `<div class="note">${esc(i.dup.why)}${o ? `: <b>${esc(actWhen(o))}</b>, ${esc(actLine(o))}` : ""}.</div>
      <div class="chips" role="group" aria-label="¿Es la misma carrera?">${[["misma", "Es la misma"], ["nueva", "Es otra"]].map(([v, l]) => `<button type="button" class="chip" data-c="choice" data-k="${k}" data-v="${v}" aria-pressed="${i.choice === v}">${l}</button>`).join("")}</div>` : ""}
  </section>`; }).join("")}
  ${same.length ? `<section class="card"><p class="small muted">${same.length === 1 ? "Una ya la tenías" : same.length + " ya las tenías"}: no se repite.</p></section>` : ""}
  ${bad.length ? `<section class="card"><h3>No se han podido importar</h3>${bad.slice(0, 50).map(i => `<p class="small" style="overflow-wrap:anywhere"><b>${esc(i.name.slice(0, 80))}</b><br><span class="muted">${esc(i.error)}.</span></p>`).join("")}${bad.length > 50 ? `<p class="small muted">Y ${bad.length - 50} más.</p>` : ""}</section>` : ""}
  ${C.error ? `<div class="error" role="alert" style="margin:0 4px 12px">${esc(C.error)}</div>` : ""}
  <div class="wz-nav"><button type="button" class="btn" data-c="close">${good.length ? "Cancelar" : "Volver"}</button>${good.length ? `<button type="button" class="btn primary" data-c="save"${n && !C.busy ? "" : " disabled"}>Guardar ${n || ""}</button>` : ""}</div>`;
}
function renderActivity() {
  const a = ACTS.find(x => x.id === C.id);
  if (!a) return `<section class="card"><p>Esta actividad ya no está.</p><button type="button" class="btn block" data-c="close">Volver</button></section>`;
  const cell = (v, l) => (v ? `<div><b>${esc(v)}</b><span>${l}</span></div>` : ""), r = (v, u) => (v == null ? "" : Math.round(v) + u);
  const moving = a.movingS && Math.abs(a.movingS - runSeconds(a)) > 15 ? fmtTime(a.movingS) : "";
  const table = (rows, first) => `<table class="paces">${rows.map((x, i) => `<tr><td>${first(x, i)}</td><td>${fmtTime(x.s)}${x.m >= 100 && x.m !== 1000 ? ` · ${fmtPace(x.s / (x.m / 1000))}` : ""}${x.hr ? ` · ${Math.round(x.hr)} ppm` : ""}</td></tr>`).join("")}</table>`;
  const flags = a.flags.map(f => FLAG_TEXT[f]).filter(Boolean);
  return `<section class="card"><p class="eyebrow">${esc(actWhen(a))}</p><h2>${esc(actTitle(a))}</h2>
    <div class="zone">${cell(a.distanceM ? km2(a.distanceM) : "", "Distancia")}${cell(fmtTime(runSeconds(a)), "Tiempo")}${cell(actPace(a), "Ritmo medio")}${cell(moving, "En movimiento")}
      ${cell(r(a.avgHrBpm, " ppm"), "Pulso medio")}${cell(r(a.maxHrBpm, " ppm"), "Pulso máximo")}${cell(r(a.avgCadenceSpm, " ppm").replace("ppm", "pasos/min"), "Cadencia")}${cell(r(a.ascentM, " m"), "Subida")}${cell(r(a.descentM, " m"), "Bajada")}
      ${cell(r(a.avgPowerW, " W"), "Potencia")}${cell(r(a.caloriesKcal, " kcal"), "Calorías del reloj")}${cell(a.stepLengthM ? a.stepLengthM.toFixed(2).replace(".", ",") + " m" : "", "Longitud de paso")}${cell(r(a.groundContactMs, " ms"), "Contacto")}${cell(a.verticalOscillationMm ? (a.verticalOscillationMm / 10).toFixed(1).replace(".", ",") + " cm" : "", "Oscilación")}</div>
    ${flags.length ? `<p class="help">${flags.map(esc).join(" ")}</p>` : ""}</section>
  ${a.splits.length ? `<section class="card"><h3>Kilómetro a kilómetro</h3>${table(a.splits, (x, i) => (x.m === 1000 ? "Km " + (i + 1) : "Últimos " + x.m + " m"))}<p class="help">Tiempo en movimiento, sin contar las pausas.</p></section>` : ""}
  ${a.laps.length ? `<section class="card"><h3>Vueltas del reloj</h3>${table(a.laps, (x, i) => (i + 1) + (x.m ? " · " + (x.m < 1000 ? Math.round(x.m) + " m" : km2(x.m)) : ""))}</section>` : ""}
  <section class="card"><h3>De dónde sale</h3>${a.sources.map(s => `<p class="small">${s.format === "reloj" ? "Zancada en el reloj" : "Archivo " + s.format.toUpperCase()}${s.data.device ? " · " + esc(s.data.device) : ""} · importado el ${esc(shortDate(toISO(new Date(s.importedAt))))}</p>`).join("")}
    <div class="stack">${a.sources.length > 1 ? `<button type="button" class="btn block" data-c="split">No son la misma: separar</button>` : ""}<button type="button" class="btn danger block" data-c="delete">Borrar esta actividad</button></div></section>
  <button type="button" class="btn block" data-c="close">Volver</button>`;
}

/* ---------- Acciones ---------- */
function showConnect(v) { C = v; R = null; render(); window.scrollTo(0, 0); document.getElementById("main").focus(); }
function pickFiles() {
  const i = document.createElement("input");
  i.type = "file"; i.multiple = true;          // sin «accept»: en Android, los .fit y .tcx saldrían en gris
  i.id = "c-files"; i.hidden = true;
  i.addEventListener("change", () => { const f = [...i.files]; i.remove(); if (f.length) importFiles(f); });
  i.addEventListener("cancel", () => i.remove());
  const old = document.getElementById("c-files"); if (old) old.remove();
  document.body.appendChild(i); i.click();
}
async function importFiles(files) {
  const job = { view: "reading", text: plural(files.length, "archivo") };
  showConnect(job);
  if (!actsReady) await loadActs();
  if (!actsReady) { C = null; render(); toast("Este navegador no deja guardar actividades"); return; }
  const items = [];
  for (let k = 0; k < files.length; k++) {
    if (C !== job) return;                     // se ha ido a otra pantalla
    if (files.length > 3) { job.text = (k + 1) + " de " + files.length; render(); }
    const f = files[k];
    try { items.push(...(f.size > MAX_FILE * 4 ? [{ name: f.name, error: "Es demasiado grande" }] : await readActivityFile(f.name, new Uint8Array(await f.arrayBuffer())))); }
    catch (e) { items.push({ name: f.name, error: "No se ha podido leer" }); }
  }
  if (C !== job) return;
  showConnect({ view: "preview", items: classifyBatch(items, ACTS) });
}
// Tras cambiar las actividades, pone al día las entradas del registro que dependían de ellas. old: lista de antes
function syncLog(old, dates) {
  const today = todayISO(), changed = [];
  for (const d of dates) {
    const e = logOn(S.log, d);
    if (!e || e.status !== "done") continue;
    const n = linkEntry(e, old.filter(a => (e.activityIds || []).includes(a.id)), actsOn(d));
    if (JSON.stringify(n) === JSON.stringify(e)) continue;
    S.log = S.log.map(x => (x === e ? n : x)); changed.push(d);
  }
  if (!changed.length) return;
  for (const d of changed) S.plan = applyLogChange(S.plan, S.config, S.log, d, today);
  save();
}
async function savePreview() {
  if (C.busy) return;
  if (C.items.some(i => !i.error && !i.off && !i.choice)) { C.error = "Di si las dudosas son la misma carrera u otra."; render(); return; }
  C.busy = true; C.error = ""; render();
  const job = C, old = ACTS, b = applyBatch(C.items, ACTS, S.prefs.keepGps);
  try { await saveActs(b.next, b.extra); }
  catch (e) { job.busy = false; job.error = "No se ha podido guardar: puede que falte espacio en el móvil. No se ha cambiado nada."; if (C === job) render(); return; }
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  syncLog(old, [...new Set(ACTS.filter(a => b.ids.includes(a.id)).map(a => a.localDate))]);
  currentTab = pendingDays().length ? "hoy" : "historial";
  showConnect(null);
  toast([b.added ? plural(b.added, "actividad guardada", "actividades guardadas") : "", b.merged ? plural(b.merged, "archivo juntado", "archivos juntados") + " con otra" : ""].filter(Boolean).join(" y "));
}
async function changeActs(next, dates, msg) {
  const old = ACTS;
  try { await saveActs(next); } catch (e) { toast("No se ha podido guardar el cambio"); return; }
  syncLog(old, dates);
  showConnect(null); toast(msg);
}
function connectClick(e) {
  if (document.body.classList.contains("wizard")) return;
  const b = e.target.closest("[data-c]");
  if (!b) return;
  const k = b.dataset.c, a = C && C.view === "detail" ? ACTS.find(x => x.id === C.id) : null;
  if (k === "pick") pickFiles();
  else if (k === "open") showConnect({ view: "detail", id: b.dataset.id });
  else if (k === "all") { C_ALL = true; render(); }
  else if (k === "close") showConnect(null);
  else if (k === "save") savePreview();
  else if (k === "choice") { C.items[b.dataset.k].choice = b.dataset.v; C.error = ""; render(); const again = document.querySelector(`[data-c="choice"][data-k="${b.dataset.k}"][data-v="${b.dataset.v}"]`); if (again) again.focus(); }
  else if (k === "delete" && a) { if (confirm("¿Borrar esta actividad importada? Tu sensación y tus notas de ese día se conservan.")) changeActs(ACTS.filter(x => x !== a), [a.localDate], "Actividad borrada"); }
  else if (k === "split" && a) { const parts = splitActivity(a); changeActs(ACTS.filter(x => x !== a).concat(parts), [...new Set(parts.map(x => x.localDate))], "Actividades separadas"); }
}
async function gpsToggle(box) {
  if (!box.checked && ACTS.length && !confirm("¿Dejar de guardar los recorridos? También se borran los que ya estén guardados.")) { box.checked = true; return; }
  if (!box.checked && ACTS.length) { try { await dropGps(); } catch (e) { box.checked = true; toast("No se han podido borrar los recorridos"); return; } }
  S.prefs.keepGps = box.checked; save();
}
if (typeof document !== "undefined") {
  document.addEventListener("click", connectClick);
  document.addEventListener("change", e => {
    if (e.target.id === "c-gps") gpsToggle(e.target);
    else if (C && e.target.dataset.cOn) { const i = Number(e.target.dataset.cOn); C.items[i].off = !e.target.checked; render(); const x = document.querySelector(`[data-c-on="${i}"]`); if (x) x.focus(); }
  });
}
