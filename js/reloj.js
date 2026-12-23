/* Zancada · reloj: convierte la sesión del día en pasos para el Garmin, la envía por el buzón privado y recoge el resultado.
   Preparar la sesión no cambia el plan. La clave del buzón va aparte: ni en copias ni en exportaciones. */
"use strict";

const BUZON_URL = "https://zancada-buzon.taper-david.workers.dev";    // el buzón (servidor/)
const WATCH_KEY = "zancada-reloj";
const STEP = { TIEMPO: 0, DISTANCIA: 1, LIBRE: 0, PULSO: 1, RITMO: 2 };    // los mismos números que reloj/source/Motor.mc
let W = { date: null, kind: null, target: "auto", busy: false, error: "" };

/* ---------- La sesión en pasos: [nombre, medida, total, objetivo, a, b, nivel] ---------- */
const PACE_BAND = 0.03;                  // margen de ritmo a cada lado en series, umbral y ritmo de carrera
function watchGoal(kind, paces, target) {
  const zone = { suave: [2, 2], alegre: [3, 3], objetivo: [3, 4], umbral: [4, 4], intervalos: [5, 5] }[kind], level = zone[1];    // las zonas de ZONES
  const p = paces && kind !== "alegre" ? (kind === "suave" ? paces.suave : [paces[kind] * (1 - PACE_BAND), paces[kind] * (1 + PACE_BAND)]) : null;
  const byPace = p && (target === "ritmo" || (target === "auto" && kind !== "suave"));
  return byPace ? [STEP.RITMO, Math.round(p[0]), Math.round(p[1]), level] : [STEP.PULSO, zone[0], zone[1], level];
}
function watchReps(steps, n, name, work, rest) {
  for (let i = 1; i <= n; i++) {
    steps.push([name + " " + i + "/" + n].concat(work));
    if (i < n && rest) steps.push(["Recupera", STEP.TIEMPO, rest, STEP.LIBRE, 0, 0, 1]);
  }
}
const FREE_HARD = [STEP.LIBRE, 0, 0, 5]; // esfuerzos muy cortos: ni el pulso ni el GPS llegan a tiempo
// Lee el texto de la sesión del plan. Devuelve null si no lo entiende: entonces no se ofrece
function planSteps(s, paces, target) {
  const g = k => watchGoal(k, paces, target), t = (name, min, k) => [name, STEP.TIEMPO, min * 60].concat(g(k)), out = [];
  const num1 = x => Number(String(x).replace(",", "."));
  let m = s.detail.match(/(\d+) (?:rectas|progresiones) de (\d+) s/);
  if (m) {
    const n = Number(m[1]), sec = Number(m[2]), rest = sec >= 30 ? 90 : 60;
    out.push(["Suave", STEP.DISTANCIA, Math.max(1000, Math.round(s.km * 1000 - n * (sec * 3.5 + rest * 1.4)))].concat(g("suave")));
    watchReps(out, n, "Recta", [STEP.TIEMPO, sec].concat(FREE_HARD), rest);
    return out;
  }
  for (const part of s.detail.split(" · ")) {
    if ((m = part.match(/^Calentamiento (\d+) min/))) out.push(t("Calentar", Number(m[1]), "suave"));
    else if ((m = part.match(/^Vuelta a la calma (\d+) min/)) || (m = part.match(/^(\d+) min suave$/))) out.push(t("Soltar", Number(m[1]), "suave"));
    else if ((m = part.match(/^(\d+) × (\d+) min alegre con (\d+) min suave/))) { watchReps(out, Number(m[1]), "Alegre", [STEP.TIEMPO, m[2] * 60].concat(g("alegre")), m[3] * 60); }
    else if ((m = part.match(/^(\d+) × (\d+) s subiendo/))) watchReps(out, Number(m[1]), "Cuesta", [STEP.TIEMPO, Number(m[2])].concat(FREE_HARD), 120);
    else if ((m = part.match(/^(\d+)–(\d+) km seguidos a ritmo/))) out.push(["Ritmo", STEP.DISTANCIA, m[1] * 1000].concat(g("objetivo")));
    else if ((m = part.match(/^(\d+) × ([\d,]+) (min|km|m) (a umbral|fuerte|a ritmo)/))) {
      const kind = m[4] === "a umbral" ? "umbral" : m[4] === "fuerte" ? "intervalos" : "objetivo", v = num1(m[2]);
      const work = m[3] === "min" ? [STEP.TIEMPO, v * 60] : [STEP.DISTANCIA, m[3] === "km" ? v * 1000 : v], r = part.match(/recupera (\d+) min/);
      // «Recupera lo mismo»: en distancia, lo que se tarda más o menos en hacerla
      const rest = r ? r[1] * 60 : /lo mismo/.test(part) ? (m[3] === "min" ? v * 60 : Math.round(work[1] * 0.3 / 30) * 30) : 180;
      watchReps(out, Number(m[1]), kind === "intervalos" ? "Serie" : kind === "umbral" ? "Umbral" : "Ritmo", work.concat(g(kind)), rest);
    } else return null;
  }
  return out.length ? out : null;
}
function steadySteps(s, paces, target) {
  let goal = watchGoal("suave", paces, target);
  if (s.type === "carrera") {              // sin marca no se vigila: el esfuerzo de una carrera no cabe en una zona
    const p = paces && predictTime(paces.vdot, s.km) / s.km;
    goal = p ? [STEP.RITMO, Math.round(p * (1 - PACE_BAND)), Math.round(p * (1 + PACE_BAND)), 4] : [STEP.LIBRE, 0, 0, 4];
  }
  return [[s.type === "carrera" ? "Carrera" : "Seguido", STEP.DISTANCIA, Math.round(s.km * 1000)].concat(goal)];
}
// Rodaje con cambios suaves: los mismos kilómetros, con 3 a 5 ratos de 1 min algo más vivos. null si no caben
function gentleSteps(s, cfg, paces, target) {
  const sec = easyPaceOf(cfg, paces) || FALLBACK_PACE, n = Math.min(5, Math.floor((s.km * 0.5 * sec + 120) / 180));
  if (n < 3) return null;
  const first = Math.round(s.km * 350), last = Math.round(s.km * 1000 - first - (n * 180 - 120) / sec * 1000);
  const easy = watchGoal("suave", paces, target), out = [["Suave", STEP.DISTANCIA, first].concat(easy)];
  watchReps(out, n, "Alegre", [STEP.TIEMPO, 60].concat(watchGoal("alegre", paces, target)), 120);
  return out.concat([["Soltar", STEP.DISTANCIA, last].concat(easy)]);
}
// Por qué un rodaje no puede llevar cambios, o ""
function noChanges(s, plan, cfg, log) {
  const w = weekOf(plan, s.date), lim = cfg.limits || {};
  if (s.type === "larga") return "La tirada larga va seguida: lo que cuenta es la distancia.";
  if (w.cutback || w.relief || ["taper", "carrera", "recuperacion"].includes(w.phase) || w.race) return "Esta semana toca descargar.";
  if (lim.noIntervals || (lim.zones && lim.zones.length) || (lim.notes && lim.notes.trim())) return "Por tus limitaciones, mejor sin cambios.";
  if (log.some(e => e.pain && daysBetween(e.date, s.date) >= 0 && daysBetween(e.date, s.date) <= 14)) return "Has tenido molestias hace poco.";
  if (w.sessions.some(x => x !== s && x.km && (x.type === "calidad" || x.zone === "rectas"))) return "Esta semana ya tiene un día con cambios.";
  if ([-1, 1].some(n => { const x = sessionOn(plan, addDaysISO(s.date, n)); return x && x.km && ["larga", "carrera", "calidad"].includes(x.type); })) return "Está pegada a un día exigente.";
  return s.km < 4 ? "Es demasiado corta para meter cambios." : "";
}
// Las dos formas de hacer la sesión y cuál propone Zancada
function watchOptions(s, plan, cfg, log, target) {
  const own = s.detail && s.type !== "carrera" && s.type !== "larga" && (s.type === "calidad" || s.zone === "rectas") ? planSteps(s, plan.paces, target) : null;
  const steady = steadySteps(s, plan.paces, target);
  if (own) return { best: "cambios", why: "Hoy el plan pide cambios de ritmo: es el día que te hace mejorar. Si vienes cansado, hazla lineal y suave.", lineal: steady, cambios: own, no: "" };
  if (s.type === "carrera") return { best: "lineal", why: "Es día de carrera: un ritmo constante de principio a fin.", lineal: steady, cambios: null, no: "" };
  const soft = gentleSteps(s, cfg, plan.paces, target), no = s.type === "calidad" ? "No he podido pasar esta sesión a pasos." : noChanges(s, plan, cfg, log) || (soft ? "" : "Es demasiado corta para meter cambios.");
  return { best: "lineal", why: "Hoy toca sumar kilómetros cómodos: lineal, siempre al mismo esfuerzo.", lineal: steady, cambios: no ? null : soft, no };
}
function stepQty(st) { return st[1] === STEP.TIEMPO ? (st[2] < 60 ? st[2] + " s" : st[2] % 60 ? fmtTime(st[2]) : st[2] / 60 + " min") : st[2] >= 1000 ? fmtKm(Math.round(st[2] / 10) / 100) : st[2] + " m"; }
function stepGoal(st) { return st[3] === STEP.PULSO ? "Z" + st[4] + (st[5] > st[4] ? "–Z" + st[5] : "") : st[3] === STEP.RITMO ? fmtTime(st[4]) + "–" + fmtPace(st[5]) : "sin aviso"; }
// Resumen por líneas: las repeticiones se juntan
function stepLines(steps) {
  const out = [];
  for (let i = 0; i < steps.length; i++) {
    const m = steps[i][0].match(/^(.*) 1\/(\d+)$/), rest = m && steps[i + 1] && steps[i + 1][0] === "Recupera" ? steps[i + 1] : null;
    if (!m) { out.push([steps[i][0], stepQty(steps[i]), stepGoal(steps[i])]); continue; }
    out.push([m[1], m[2] + " × " + stepQty(steps[i]) + (rest ? ", recupera " + stepQty(rest) : ""), stepGoal(steps[i])]);
    i += Number(m[2]) * (rest ? 2 : 1) - (rest ? 2 : 1);
  }
  return out;
}
function watchPayload(s, steps, kind) {
  return { v: 1, id: s.date + "-" + Date.now().toString(36), fecha: s.date, titulo: s.title.slice(0, 40), resumen: (fmtKm(s.km) + (kind === "cambios" ? ", con cambios" : ", lineal")).slice(0, 40), pasos: steps };
}

/* ---------- Buzón ---------- */
function watchUrl() {
  try { if (location.hostname === "localhost") return localStorage.getItem("zancada-buzon") || BUZON_URL; } catch (e) { /* sin navegador */ }
  return BUZON_URL;
}
function watchLink() { try { return JSON.parse(localStorage.getItem(WATCH_KEY)) || {}; } catch (e) { return {}; } }
function setWatchLink(v) { try { if (v) localStorage.setItem(WATCH_KEY, JSON.stringify(v)); else localStorage.removeItem(WATCH_KEY); } catch (e) { /* sin sitio */ } }
async function watchCall(method, route, body) {
  const key = watchLink().clave;
  let r;
  try {
    r = await fetch(watchUrl() + route, { method, headers: Object.assign({ "Content-Type": "application/json" }, key ? { Authorization: "Bearer " + key } : {}), body: body ? JSON.stringify(body) : undefined, cache: "no-store", credentials: "omit", signal: AbortSignal.timeout(15000) });
  } catch (e) { throw new Error("Sin conexión con el buzón. Prueba otra vez."); }
  const d = await r.json().catch(() => ({}));
  if (r.status === 401 && key) { setWatchLink(null); throw new Error("El reloj ya no está vinculado. Vincúlalo otra vez."); }
  if (!r.ok) throw new Error(d.error || "El buzón no ha respondido bien.");
  return d;
}
// Un resultado del reloj, como actividad importada. null si no vale
async function watchActivity(r) {
  if (!r || typeof r.id !== "string" || !(r.inicio > 0)) return null;
  const data = cleanData({ sport: "run", sportKnown: true, startUtc: new Date(r.inicio * 1000).toISOString(), tzOffsetMin: r.tz, timerS: r.seg, elapsedS: r.total, distanceM: r.metros || null, avgHrBpm: r.pulso, device: "Garmin · Zancada" });
  if (activityProblem(data)) return null;
  return newActivity(makeSource({ format: "reloj", sha: await sha256(new TextEncoder().encode("zancada-reloj:" + r.id)), data }));
}
// Recoge las carreras terminadas y las borra del buzón solo cuando ya están guardadas aquí
let watchBusy = false;
async function watchCheck() {
  if (watchBusy || !watchUrl() || !watchLink().clave || !actsReady || !S.plan) return;
  watchBusy = true;
  try {
    const list = (await watchCall("GET", "/resultados")).resultados || [], items = [];
    if (!list.length) return;
    for (const r of list) { const a = await watchActivity(r); if (a) items.push({ activity: a, key: a.sources[0].sha + "#0", sha: a.sources[0].sha }); }
    classifyBatch(items, ACTS);
    for (const i of items) if (i.choice === null) i.choice = "nueva";      // en la duda no se junta: se conservan las dos
    const b = applyBatch(items, ACTS, false);
    if (b.added || b.merged) await saveActs(b.next, b.extra);
    await watchCall("POST", "/recibidos", { ids: list.map(r => String(r.id)) });
    if (items.length < list.length && !items.length) toast("La carrera del reloj era demasiado corta para guardarla");
    if (b.added) toast(b.added === 1 ? "Ha llegado tu carrera del reloj" : "Han llegado " + b.added + " carreras del reloj");
    if (!R && !C && !K && !document.body.classList.contains("wizard")) render();
  } catch (e) { /* se prueba otra vez al volver a abrir */ } finally { watchBusy = false; }
}
async function watchSend(s, steps, kind) {
  W.busy = true; W.error = ""; render();
  try {
    const p = watchPayload(s, steps, kind);
    await watchCall("PUT", "/sesion", p);
    setWatchLink(Object.assign(watchLink(), { fecha: s.date, enviada: new Date().toISOString() }));
    toast("Enviada. Abre Zancada en el reloj");
  } catch (e) { W.error = e.message; }
  W.busy = false; render();
}
async function watchPair() {
  const code = document.getElementById("w-code").value.replace(/\D/g, "");
  W.error = "";
  if (code.length !== 6) W.error = "El código tiene 6 números.";
  else { try { setWatchLink({ clave: (await watchCall("POST", "/vincular/" + code)).clave }); toast("Reloj vinculado"); } catch (e) { W.error = e.message; } }
  render();
}

/* ---------- Pantallas ---------- */
function wchip(k, v, label, on, off) { return `<button type="button" class="chip" data-w="${k}" data-v="${v}" aria-pressed="${on ? "true" : "false"}"${off ? " disabled" : ""}>${esc(label)}</button>`; }
function watchCard(s) {
  if (!s || !s.km || s.date < todayISO() || logOn(S.log, s.date)) return "";
  if (W.date !== s.date) W = { date: s.date, kind: null, target: "auto", busy: false, error: "" };
  const o = watchOptions(s, S.plan, S.config, S.log, W.target), kind = W.kind && o[W.kind] ? W.kind : o.best, link = watchLink(), sent = link.fecha === s.date && link.enviada;
  const rec = k => (k === o.best ? " (propuesta)" : "");
  return `<section class="card"><p class="eyebrow">En el reloj</p><h3>¿Cómo la haces?</h3>
    <div class="chips" role="group" aria-label="Forma de la sesión">${wchip("kind", "lineal", "Lineal" + rec("lineal"), kind === "lineal")}${wchip("kind", "cambios", "Con cambios de ritmo" + rec("cambios"), kind === "cambios", !o.cambios)}</div>
    <p class="small muted">${esc(o.why)}${o.no ? " " + esc(o.no) : ""}</p>
    ${S.plan.paces ? `<div class="chips" role="group" aria-label="Qué vigila el reloj">${[["auto", "Lo mejor en cada parte"], ["pulso", "Pulso"], ["ritmo", "Ritmo"]].map(([v, l]) => wchip("target", v, l, W.target === v)).join("")}</div>` : ""}
    <dl class="sum">${stepLines(o[kind]).map(l => `<dt>${esc(l[0])}</dt><dd>${esc(l[1])} <span class="muted small">${esc(l[2])}</span></dd>`).join("")}</dl>
    <p class="help">El reloj vibra si te sales de la zona o del ritmo, y al cambiar de parte.</p>
    ${W.error ? `<div class="error" role="alert">${esc(W.error)}</div>` : ""}
    ${!watchUrl() ? `<p class="note">El envío al reloj todavía no está activado.</p>` : !link.clave ? `<button type="button" class="btn block" data-w="settings">Vincular el reloj</button>`
    : `<button type="button" class="btn primary block" data-w="send"${W.busy ? " disabled" : ""}>${W.busy ? "Enviando…" : sent ? "Enviar otra vez" : "Enviar al reloj"}</button>${sent ? `<p class="help">Enviada. Si la cambias, envíala de nuevo.</p>` : ""}`}</section>`;
}
function watchSettings() {
  const on = watchUrl(), link = watchLink();
  return `<section class="card" id="w-card"><h3>Reloj Garmin</h3>
    ${!on ? `<p class="small muted">Podrás enviar la sesión a la app de Zancada en tu Venu Sq y recibir aquí el resultado. Aún no está activado.</p>`
    : link.clave ? `<p class="small muted">Vinculado. Al terminar una carrera en el reloj, su resumen llega aquí: hora, tiempo, distancia y pulso medio. Sin recorrido.</p><button type="button" class="btn block" data-w="unlink">Desvincular y borrar lo que quede en el buzón</button>`
    : `<p class="small muted">Abre Zancada en el reloj, elige «Vincular» y escribe aquí el código que sale.</p>
      <div class="field"><label for="w-code">Código</label><input id="w-code" type="text" inputmode="numeric" autocomplete="off" maxlength="7"></div>${W.error ? `<div class="error" role="alert">${esc(W.error)}</div>` : ""}
      <button type="button" class="btn primary block" data-w="pair">Vincular</button>`}</section>`;
}
async function watchClick(e) {
  const b = e.target.closest("[data-w]");
  if (!b || document.body.classList.contains("wizard")) return;
  const k = b.dataset.w, v = b.dataset.v;
  if (k === "kind" || k === "target") { W[k] = v; render(); const again = document.querySelector(`[data-w="${k}"][data-v="${v}"]`); if (again) again.focus(); }
  else if (k === "settings") { currentTab = "ajustes"; W.error = ""; render(); document.getElementById("w-card").scrollIntoView(); }
  else if (k === "pair") watchPair();
  else if (k === "unlink") {
    if (!confirm("¿Desvincular el reloj?")) return;
    try { await watchCall("DELETE", "/vinculo"); setWatchLink(null); toast("Reloj desvinculado"); } catch (err) { toast(err.message); }
    render();
  } else if (k === "send") {
    const s = sessionOn(S.plan, W.date), o = watchOptions(s, S.plan, S.config, S.log, W.target), kind = W.kind && o[W.kind] ? W.kind : o.best;
    watchSend(s, o[kind], kind);
  }
}
if (typeof document !== "undefined") {
  document.addEventListener("click", watchClick);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") watchCheck(); });
}
