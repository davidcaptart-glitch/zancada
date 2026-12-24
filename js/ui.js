/* Zancada · pantallas: Hoy, Plan y Ajustes (Historial y registro, en registro.js); tema; service worker. */
"use strict";

let currentTab = "hoy";
let selectedDay = null;        // día elegido en la tira de «Hoy»

const PHASE_COLOR = p => `var(--ph-${p})`;
const TYPE_LABEL = { suave: "Suave", calidad: "Calidad", larga: "Larga", carrera: "Carrera", descanso: "Descanso", antes: "" };

/* ---------- Cantidades: km o minutos según lo que eligió el usuario ---------- */
function useMinutes() { return S.config && S.config.volume.unit === "min"; }
function qtyMain(x) {              // x: sesión o semana con km y min
  if (!x.km) return "";
  return useMinutes() ? fmtMin(x.min) : fmtKm(x.km);
}
function qtyAlt(x) {
  if (!x.km) return "";
  if (useMinutes()) return S.plan.paceKnown ? "≈ " + fmtKm(x.km) : "";
  return "≈ " + fmtMin(x.min);
}

/* ---------- Tema ---------- */
function applyTheme() {
  const t = S.prefs.theme;
  if (t === "light" || t === "dark") document.documentElement.dataset.theme = t;
  else delete document.documentElement.dataset.theme;
  if (NATIVE) NATIVE.tema(t === "dark" || (t !== "light" && matchMedia("(prefers-color-scheme: dark)").matches));
}

/* ---------- Pintar ---------- */
function render() {
  applyTheme();
  suiteSync();
  if (!S.config || !S.plan) { openWizard(false); return; }
  document.body.classList.remove("wizard");
  const upd = autoClose(S.plan, S.config, S.log, todayISO());
  if (upd !== S.plan) { S.plan = upd; save(); }
  const nav = document.querySelector("nav.tabs");
  nav.hidden = false;
  nav.querySelectorAll("button").forEach(b => b.setAttribute("aria-current", b.dataset.tab === currentTab ? "page" : "false"));
  const g = S.config.goal;
  document.getElementById("sub").textContent = goalLabel(g) + (goalDate(S.plan, S.config) ? " · " + shortDate(goalDate(S.plan, S.config)) : "");
  const main = document.getElementById("main");
  main.innerHTML = R ? renderLogForm() : K ? renderRaceForm() : C ? renderConnect() : currentTab === "historial" ? renderHistorial() : currentTab === "plan" ? renderPlan() : currentTab === "ajustes" ? renderAjustes() : renderHoy();
}

function zoneBlock(s) {
  if (!s.km) return "";
  const z = zoneText(s, S.plan, S.config);
  const showPace = z.pace && (S.config.equipment.watch || S.plan.paces);
  return `<div class="zone">
    <div><b>${esc(z.z)}</b><span>Zona</span></div>
    <div><b>${esc(z.rpe)}</b><span>Esfuerzo</span></div>
    ${showPace ? `<div><b>${esc(z.pace)}</b><span>Ritmo orientativo</span></div>` : ""}
    ${z.hr ? `<div><b>${esc(z.hr)}</b><span>Pulso</span></div>` : ""}
  </div><p class="small muted" style="margin-top:8px">${esc(z.talk)}</p>`;
}
function sessionCard(s, label) {
  const rest = !s.km;
  return `<section class="card hero">
    <p class="eyebrow">${esc(label)}</p>
    <div class="row between"><h2>${esc(s.title)}</h2>${s.type !== "descanso" && s.type !== "antes" ? `<span class="tag ${s.type}">${TYPE_LABEL[s.type]}</span>` : ""}</div>
    ${rest ? `<p class="muted">${esc(s.detail || "Hoy toca descansar. El músculo se construye cuando recuperas.")}</p>` : `
      <div class="big">${qtyMain(s)} <small>${esc(qtyAlt(s))}</small></div>
      ${s.detail ? `<p>${esc(s.detail)}</p>` : ""}
      ${zoneBlock(s)}
      ${s.care ? `<p class="care">${esc(s.care)}</p>` : ""}`}
    ${s.type === "antes" ? "" : logBlock(s)}
  </section>`;
}

function renderHoy() {
  const today = todayISO(), plan = S.plan;
  const lastDay = addDaysISO(plan.weeks[plan.weeks.length - 1].start, 6);
  if (today > lastDay) {
    return `<section class="card hero"><h2>Plan terminado 🎉</h2><p>Has llegado al final de tu plan. Cuando quieras, prepara el siguiente objetivo.</p>
      <button class="btn primary block" data-act="edit">Nuevo objetivo</button></section>`;
  }
  const week = weekOf(plan, today) || plan.weeks[0];
  const day = selectedDay && week.sessions.some(s => s.date === selectedDay) ? selectedDay : today;
  const s = week.sessions.find(x => x.date === day) || week.sessions[0];
  const label = day === today ? "Hoy · " + longDate(day) : longDate(day).replace(/^./, c => c.toUpperCase());
  let html = (NATIVE ? `<div id="u-hoy">${updateCard()}</div>` : "") + pendingCard() + closeCard() + suiteCard(s) + sessionCard(s, label) + watchCard(s) + voiceCard(s);
  if (day === today && !s.km) {
    const nx = nextSession(plan, today);
    if (nx) html += `<p class="muted small" style="margin:-4px 4px 14px">Próxima: <b>${esc(nx.title)}</b> el ${esc(longDate(nx.date))} · ${qtyMain(nx)}</p>`;
  }
  html += strengthCard(day) + weekGoalCard(week) + lastClosureCard();
  // Semana actual
  html += `<section class="card">
    <div class="row between"><h3>Semana ${week.n} de ${plan.weeks.length}</h3>
      <span class="tag phase"><i style="background:${PHASE_COLOR(week.phase)}"></i>${PHASE_LABEL[week.phase]}${phaseNote(week)}</span></div>
    <p class="small muted">${esc(week.race ? "Semana con carrera: menos volumen antes y descanso después." : week.relief ? "Semana de carga reducida: menos volumen y sin día de calidad." : week.cutback ? "Semana de descarga: menos volumen para asimilar lo hecho." : PHASE_HELP[week.phase])}</p>
    <div class="strip" role="group" aria-label="Días de la semana">
      ${week.sessions.map(x => `<button type="button" data-day="${x.date}" class="${x.intensity} ${x.date === today ? "today" : ""} ${x.date < today ? "past" : ""}" aria-pressed="${x.date === day ? "true" : "false"}" aria-label="${esc(DAYS[x.dow] + ": " + x.title + (x.km ? ", " + qtyMain(x) : "") + dayMark(x.date)[1])}">
        ${DSHORT[x.dow]}<b>${parseISO(x.date).getDate()}</b><i>${dayMark(x.date)[0]}</i></button>`).join("")}
    </div>
  </section>`;
  // Cuenta atrás
  const g = S.config.goal, end = goalDate(plan, S.config);
  if (end && end >= today) {
    const n = daysBetween(today, end);
    html += `<section class="card"><p class="eyebrow">${g.date ? "Carrera" : "Tu reto"}</p><div class="big">${n === 0 ? "¡Hoy!" : n} <small>${n === 0 ? "" : n === 1 ? "día" : "días"}</small></div>
      <p class="muted small">${esc(goalLabel(g))} · ${esc(longDate(end))}${plan.paces ? " · previsión con tu marca: " + fmtTime(plan.paces.prediccion) : ""}</p></section>`;
  }
  return html;
}

// Marca de un día en la tira: hecho, no hecho o nada; [visible, para lectores de pantalla]
function dayMark(iso) {
  const e = logOn(S.log, iso);
  return e ? (e.status === "done" ? ["✓", ", hecha"] : ["×", ", no hecha"]) : ["", ""];
}
function phaseNote(w) { return w.race ? " · carrera" : w.relief ? " · carga reducida" : w.cutback ? " · descarga" : ""; }

function weeklyChart(plan, today) {
  const W = 320, H = 120, padB = 16, n = plan.weeks.length;
  const vals = plan.weeks.map(w => useMinutes() ? w.min : w.km);
  const max = Math.max(...vals, 1), bw = W / n;
  const cur = weekOf(plan, today);
  let bars = "";
  plan.weeks.forEach((w, i) => {
    const h = Math.max(2, (vals[i] / max) * (H - padB - 14));
    const x = i * bw + bw * 0.15, y = H - padB - h;
    const isCur = cur && cur.n === w.n;
    bars += `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${(bw * 0.7).toFixed(1)}" height="${h.toFixed(1)}" rx="2" fill="${PHASE_COLOR(w.phase)}" opacity="${w.cutback ? 0.55 : 1}"${isCur ? ' stroke="var(--ink)" stroke-width="1.5"' : ""}><title>Semana ${w.n}: ${qtyMain(w)}</title></rect>`;
  });
  const step = n > 20 ? 4 : n > 10 ? 2 : 1;
  let labels = "";
  for (let i = 0; i < n; i += step) labels += `<text x="${(i * bw + bw / 2).toFixed(1)}" y="${H - 3}" text-anchor="middle">${i + 1}</text>`;
  labels += `<text x="2" y="10">${useMinutes() ? fmtMin(max) : fmtKm(max)}</text>`;
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Volumen semanal planificado: de ${qtyMain(plan.weeks[0])} a ${useMinutes() ? fmtMin(max) : fmtKm(max)}">${bars}${labels}</svg>`;
}

function planMark(s, today) {
  if (s.type === "antes" || s.date > today) return "";
  const e = logOn(S.log, s.date);
  if (!e && !s.km) return "";
  return `<button type="button" class="mini" data-log="${s.date}" aria-label="${e ? "Cambiar el registro" : "Apuntar"}: ${esc(longDate(s.date))}">${e ? (e.status === "done" ? "✓ " : "") + entryQty(e) : "Apuntar"}</button>`;
}
function renderPlan() {
  const plan = S.plan, cfg = S.config, today = todayISO();
  const phasesUsed = [...new Set(plan.weeks.map(w => w.phase))];
  let html = pathCard() + racesCard() + `<section class="card">
    <div class="row between"><h2>Volumen por semana</h2><span class="muted small">${plural(plan.weeks.length, "semana")}</span></div>
    <p class="muted small">Tirada más larga: ${qtyMain({ km: plan.summary.longestKm, min: plan.summary.longestMin || 0 })}</p>
    <div class="phasebar" aria-hidden="true">${plan.weeks.map(w => `<i style="flex:1;background:${PHASE_COLOR(w.phase)};opacity:${w.cutback ? .55 : 1}"></i>`).join("")}</div>
    <div class="legend">${phasesUsed.map(p => `<span><i style="background:${PHASE_COLOR(p)}"></i>${PHASE_LABEL[p]}</span>`).join("")}<span><i style="background:var(--muted);opacity:.5"></i>Descarga</span></div>
    ${weeklyChart(plan, today)}
    ${plan.warnings.map(w => `<div class="note">${esc(w)}</div>`).join("")}
  </section>`;
  const cur = weekOf(plan, today);
  for (const w of plan.weeks) {
    const isCur = cur && cur.n === w.n, past = addDaysISO(w.start, 6) < today;
    const str = strengthWeek(plan, cfg, w);
    html += `<details class="week${isCur ? " current" : ""}${past ? " done" : ""}"${isCur ? " open" : ""}>
      <summary><span class="n">S${w.n}</span>
        <span class="grow"><span class="tag phase"><i style="background:${PHASE_COLOR(w.phase)}"></i>${PHASE_LABEL[w.phase]}${phaseNote(w)}</span>
          <span class="small muted" style="display:block;margin-top:3px"><b>${esc(weekMilestone(plan, cfg, w.n - 1))}</b><br>${esc(shortDate(w.start))} · ${esc(targetLine(w))}</span></span>
        <span class="km">${qtyMain(w)}</span></summary>
      ${w.sessions.map(s => `<div class="sess ${s.type}${s.date === today ? " today" : ""}">
        <div class="d">${DSHORT[s.dow]}<b>${parseISO(s.date).getDate()}</b></div>
        <div><div class="t">${esc(s.title)}${s.km ? ` <span class="tag ${s.type}">${TYPE_LABEL[s.type]}</span>` : ""}</div>${s.detail ? `<div class="x">${esc(s.detail)}</div>` : ""}${strengthLine(s.date, str)}</div>
        <div class="q">${qtyMain(s)}${planMark(s, today)}</div></div>`).join("")}
    </details>`;
  }
  return html;
}

function renderAjustes() {
  const c = S.config, p = S.plan, snap = snapshot();
  const lim = c.limits;
  const limTxt = [...lim.zones, lim.noHills ? "sin cuestas" : "", lim.noIntervals ? "sin series rápidas" : ""].filter(Boolean).join(", ") || "Ninguna";
  const eq = [c.equipment.watch && "reloj GPS", c.equipment.hr && "pulsómetro", c.equipment.track && "pista", c.equipment.treadmill && "cinta"].filter(Boolean).join(", ") || "Nada en especial";
  return `
  <section class="card">
    <h2>Tu configuración</h2>
    <dl class="sum">
      <dt>Objetivo</dt><dd>${esc(goalLabel(c.goal))}${c.goal.date ? " · " + esc(longDate(c.goal.date)) : goalDate(p, c) ? " · hacia el " + esc(longDate(goalDate(p, c))) : " · sin fecha"}</dd>
      <dt>Nivel al empezar</dt><dd>${fmtKm(c.level.weeklyKm)}/sem · larga ${fmtKm(c.level.longestKm)}${c.level.mark ? " · " + esc(fmtKm(c.level.mark.distKm)) + " en " + fmtTime(c.level.mark.sec) : ""}</dd>
      <dt>Volumen deseado</dt><dd>${c.volume.unit === "km" ? fmtKm(c.volume.value) : fmtMin(c.volume.value)} por semana como mucho${c.volume.auto ? " (recomendado)" : ""}</dd>
      <dt>Días</dt><dd>${c.days.map(i => DSHORT[i]).join(", ")} · larga el ${DAYS[c.longDay].toLowerCase()}</dd>
      <dt>Limitaciones</dt><dd>${esc(limTxt)}${lim.notes ? `<br><span class="muted small">${esc(lim.notes)}</span>` : ""}</dd>
      <dt>Equipamiento</dt><dd>${esc(eq)}</dd>
      <dt>Fuerza</dt><dd>${esc(strengthSummary(c, p.qualityDay))}</dd>
      <dt>Plan creado</dt><dd>${esc(longDate(p.start))}</dd>
    </dl>
    <button class="btn block" data-act="edit">Cambiar configuración</button>
    <p class="help">El plan se rehace desde hoy y tu historial se conserva. Antes se guarda una copia por si quieres volver atrás.</p>
  </section>
  ${p.paces ? `<section class="card"><h3>Tus ritmos</h3><p class="small muted">Calculados con tu marca (VDOT ${p.paces.vdot}). Son orientativos: manda la sensación.</p>
    <table class="paces">
      <tr><td>Suave y tirada larga</td><td>${fmtTime(p.paces.suave[0])}–${fmtPace(p.paces.suave[1])}</td></tr>
      <tr><td>Ritmo de carrera (${esc(goalLabel(c.goal).toLowerCase())})</td><td>${fmtPace(p.paces.objetivo)}</td></tr>
      <tr><td>Umbral</td><td>${fmtPace(p.paces.umbral)}</td></tr>
      <tr><td>Series</td><td>${fmtPace(p.paces.intervalos)}</td></tr>
    </table></section>` : `<section class="card"><h3>Ritmos</h3><p class="small muted">Sin una marca reciente te guío por sensaciones: zona, esfuerzo de 1 a 10 y si puedes hablar. Si añades una marca en la configuración verás también ritmos.</p></section>`}
  ${connectCard()}
  ${watchSettings()}
  ${voiceSettings()}
  ${suitePlatoCard()}
  <section class="card">
    <h3>Copia de seguridad</h3>
    <p class="small muted">Tus datos solo están en este móvil. Guarda una copia de vez en cuando. Incluye el resumen de tus actividades, no los recorridos.</p>
    <div class="stack">
      <button class="btn block" data-act="export">Guardar copia en un archivo</button>
      <button class="btn block" data-act="import">Cargar una copia</button>
      ${snap && snap.estado ? `<button class="btn block" data-act="restore">Volver a la copia del ${esc(shortDate(snap.at.slice(0, 10)))}<br><span class="small muted">${esc(snap.motivo || "")}</span></button>` : ""}
    </div>
    <input type="file" id="importFile" accept="application/json,.json" hidden>
  </section>
  <section class="card">
    <h3>Calendario</h3>
    <p class="small muted">Lleva las sesiones que quedan a tu calendario. Es una foto de hoy: si el plan se ajusta, tendrás que volver a importarlo.</p>
    <button class="btn block" data-act="ics">Descargar para el calendario (.ics)</button>
  </section>
  <section class="card">
    <h3>Apariencia</h3>
    <div class="chips" role="group" aria-label="Tema">
      ${[["auto", "Automático"], ["light", "Claro"], ["dark", "Oscuro"]].map(([v, l]) => `<button type="button" class="chip" data-theme-set="${v}" aria-pressed="${S.prefs.theme === v}">${l}</button>`).join("")}
    </div>
  </section>
  ${updateSettings()}
  <section class="card">
    <h3>Sobre Zancada</h3>
    <p class="small muted">Versión ${APP_VERSION}. Funciona sin conexión y sin cuenta. Zancada da orientaciones generales de entrenamiento y no sustituye a un profesional sanitario ni a un entrenador: si algo duele, para y consulta.</p>
    <p class="small muted">Incluye ideas y utilidades adaptadas de RunTrack (MIT, © 2026 Ahmed Abdelsalam), Stride (MIT, © 2026 Eduardo Silva Navarrete) y Zoned (MIT, © 2026 alarboulletmarin). Lee los FIT con fit-file-parser (MIT, © 2015 Pierre Jacquier).</p>
    <button class="btn danger block" data-act="reset">Borrar todos mis datos</button>
  </section>`;
}

/* ---------- Eventos ---------- */
function onClick(e) {
  if (document.body.classList.contains("wizard")) return;
  const tab = e.target.closest("nav.tabs button");
  if (tab) { currentTab = tab.dataset.tab; selectedDay = null; R = null; C = null; K = null; render(); window.scrollTo(0, 0); return; }
  const day = e.target.closest("[data-day]");
  if (day) { selectedDay = day.dataset.day; render(); return; }
  const th = e.target.closest("[data-theme-set]");
  if (th) { S.prefs.theme = th.dataset.themeSet; save(); render(); return; }
  const a = e.target.closest("[data-act]");
  if (!a) return;
  const act = a.dataset.act;
  if (act === "edit") { openWizard(true); window.scrollTo(0, 0); }
  else if (act === "ics") exportICS();
  else if (act === "close-week" || act === "close-manual") {
    const w = weekToClose(S.plan, todayISO());
    if (!w) return;
    S.plan = closeWeek(S.plan, S.config, S.log, w.n - 1, todayISO(), act === "close-manual");
    save(); render(); window.scrollTo(0, 0);
    toast("Semana " + w.n + " cerrada");
  }
  else if (act === "plato") suiteFile();
  else if (act === "export") exportFile();
  else if (act === "import") document.getElementById("importFile").click();
  else if (act === "restore") {
    if (!confirm("¿Volver a la copia guardada en el móvil? Lo que tienes ahora se sustituirá.")) return;
    const now = JSON.parse(JSON.stringify(S));
    if (restoreSnapshot()) { try { localStorage.setItem(SNAP_KEY, JSON.stringify({ at: new Date().toISOString(), motivo: "Antes de volver a la copia", estado: now })); } catch (err) { /* sin espacio */ } toast("Copia recuperada"); render(); }
  } else if (act === "reset") {
    if (!confirm("¿Borrar tu plan, tu configuración y tu historial de este móvil? Se guardará una copia en el móvil por si te arrepientes." + (ACTS.length ? " Las actividades importadas se borran del todo." : "") + "")) return;
    makeSnapshot("Antes de borrar los datos");
    S = defaultState(); save(); currentTab = "hoy"; render();
    clearActs().catch(() => toast("No se han podido borrar las actividades importadas"));
  }
}
function onChange(e) {
  if (e.target.id !== "importFile" || !e.target.files[0]) return;
  const rd = new FileReader();
  rd.onload = async () => {
    const r = parseImport(rd.result);
    if (!r.ok) { toast(r.error); return; }
    if (!confirm("¿Sustituir tus datos por la copia del " + (r.at ? shortDate(r.at.slice(0, 10)) : "archivo") + "? Lo de ahora se guarda como copia en el móvil.")) return;
    if (r.actividades) { try { await saveActs(r.actividades); } catch (err) { toast("No se han podido guardar las actividades de la copia"); return; } }
    makeSnapshot("Antes de cargar una copia");
    S = r.estado; save(); currentTab = "hoy"; render(); toast("Copia cargada");
  };
  rd.readAsText(e.target.files[0]);
  e.target.value = "";
}

/* ---------- Arranque ---------- */
if (typeof document !== "undefined") {
  document.addEventListener("click", onClick);
  document.addEventListener("change", onChange);
  // Si el día cambia con la app abierta, se repinta al volver
  let lastDay = todayISO();
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && todayISO() !== lastDay) { lastDay = todayISO(); selectedDay = null; if (!R && !C && !K && !document.body.classList.contains("wizard")) render(); }
  });
  render();
  suiteCheck();
  loadActs().then(() => { suiteSync(); watchCheck(); if (ACTS.length && !R && !C && !K && !document.body.classList.contains("wizard")) render(); });
  if (!NATIVE && "serviceWorker" in navigator && location.protocol !== "file:") {
    let reloading = false;
    const hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (!hadController || reloading) return;
      reloading = true;
      if (!R && !C && !K && !document.body.classList.contains("wizard")) location.reload();
    });
    navigator.serviceWorker.register("sw.js").catch(() => { /* sin service worker: la app funciona igual con conexión */ });
  }
}
