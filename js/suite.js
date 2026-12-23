/* Zancada · conexión con Plato, que coordina la suite (Zancada, Dominada y Táper).
   Zancada le cuenta sus carreras y lee de él la semana. Con las demás apps no habla.
   Contrato: docs/contrato-suite.md de Plato. Si Plato no está, todo funciona igual. */
"use strict";

const SUITE_CARGA = "zancada.carga.v1", SUITE_SEMANA = "plato.semana.v1";
const SUITE_BACK = 28, SUITE_AHEAD = 14;
const SUITE_TYPE = { suave: "rodaje", calidad: "series", larga: "tirada_larga", carrera: "competicion", descanso: "descanso" };
let PLATO_WEEK = {};           // { fecha: { piernaDura } }
let suiteLast = "", suiteTimer = null;

/* ---------- Lo que se cuenta a Plato ---------- */
// Una carrera, hecha o prevista. Sin notas, molestias, pulso ni recorridos
function suiteRun(date, done, type, km, feel, kcal) {
  const tipo = SUITE_TYPE[type] || "rodaje", hard = tipo === "series" || tipo === "competicion";
  return Object.assign({
    fecha: date, estado: done ? "realizada" : "planificada", tipo,
    intensidad: hard ? "dura" : tipo === "tirada_larga" || feel === "duro" ? "media" : "suave",
    cargaPierna: tipo !== "rodaje" ? "alta" : km >= 12 ? "media" : "baja", km: Math.round(km * 100) / 100
  }, kcal ? { kcal } : {});
}
// Calorías del reloj, solo si las traen todas las actividades del día
function suiteKcal(acts) {
  return acts.length && acts.every(a => a.caloriesKcal > 0) ? Math.round(acts.reduce((t, a) => t + a.caloriesKcal, 0)) : 0;
}
function suiteLoad(st, acts, today) {
  const from = addDaysISO(today, -SUITE_BACK), out = [], seen = {};
  const on = d => acts.filter(a => a.localDate === d);
  for (const e of st.log) {
    if (e.date < from || e.date > today) continue;
    seen[e.date] = true;
    if (e.status !== "done") out.push({ fecha: e.date, estado: "realizada", tipo: "descanso" });
    else if (e.km > 0) out.push(suiteRun(e.date, true, e.planned ? e.planned.type : "suave", e.km, e.feel, suiteKcal(on(e.date).filter(a => e.activityIds.includes(a.id)))));
  }
  // Importadas y aún sin valorar: también se han corrido
  for (const d of new Set(acts.map(a => a.localDate))) {
    const km = dayTotals(on(d)).km, s = st.plan && sessionOn(st.plan, d);
    if (seen[d] || d < from || d > today || !km) continue;
    seen[d] = true;
    out.push(suiteRun(d, true, s && s.km ? s.type : "suave", km, null, suiteKcal(on(d))));
  }
  for (let i = 0; i < SUITE_AHEAD; i++) {
    const d = addDaysISO(today, i), s = st.plan && sessionOn(st.plan, d);
    if (!s || seen[d] || s.type === "antes") continue;
    out.push(s.km ? suiteRun(d, false, s.type, s.km) : { fecha: d, estado: "planificada", tipo: "descanso" });
  }
  return out.sort((a, b) => (a.fecha < b.fecha ? -1 : 1));
}
function suiteEnvelope(datos, today) {
  return { esquema: SUITE_CARGA, origen: "zancada", versionApp: APP_VERSION, generado: new Date().toISOString(), desde: addDaysISO(today, -SUITE_BACK), hasta: addDaysISO(today, SUITE_AHEAD - 1), datos };
}

/* ---------- Lo que dice Plato ---------- */
function suiteReadWeek(v) {
  const out = {};
  if (!v || v.esquema !== SUITE_SEMANA || !Array.isArray(v.datos)) return out;
  for (const d of v.datos.slice(0, 60)) if (d && isISODate(d.fecha)) out[d.fecha] = { piernaDura: d.pierna_dura === true };
  return out;
}
// Solo aconseja: el plan de carrera no cambia
function suiteAdvice(s, week, today) {
  if (!s || s.date !== today || !s.km || !["calidad", "larga"].includes(s.type) || logOn(S.log, today)) return "";
  const y = week[addDaysISO(today, -1)];
  if (!y || !y.piernaDura) return "";
  return s.type === "larga" ? "Ayer entrenaste pierna fuerte. Sal más despacio de lo normal y acorta si las piernas no responden."
    : "Ayer entrenaste pierna fuerte. Si las notas cargadas, haz hoy un rodaje suave en lugar de las series.";
}
function suiteCard(s) {
  const t = suiteAdvice(s, PLATO_WEEK, todayISO());
  return t ? `<section class="card adj" role="status"><p class="eyebrow">Aviso de Plato</p><p>${esc(t)}</p></section>` : "";
}

function suitePlatoCard() {
  return `<section class="card"><h3>Plato</h3><p class="small muted">Plato recibe tus carreras si está en este mismo navegador: kilómetros, tipo y calorías del reloj. Ni notas, ni molestias, ni recorridos.</p>
    <p class="small muted">En otro móvil, o en iPhone con las apps instaladas, ábrele este archivo en Entrenos.</p>
    <button type="button" class="btn block" data-act="plato">Descargar carreras para Plato</button></section>`;
}
function suiteFile() {
  const t = todayISO(), a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify(suiteEnvelope(suiteLoad(S, ACTS, t), t))], { type: "application/json" }));
  a.download = "zancada-para-plato-" + t + ".json";
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/* ---------- Buzón: base «suite», almacén «buzon», una clave por mensaje ---------- */
function suiteOpen() {
  return new Promise((ok, ko) => {
    if (typeof indexedDB === "undefined") { ko(new Error("Sin buzón")); return; }
    const rq = indexedDB.open("suite");      // sin versión: la comparten todas las apps
    rq.onupgradeneeded = () => { if (!rq.result.objectStoreNames.contains("buzon")) rq.result.createObjectStore("buzon"); };
    rq.onsuccess = () => ok(rq.result);
    rq.onerror = rq.onblocked = () => ko(rq.error);
  });
}
async function suiteTx(mode, fn) {
  const db = await suiteOpen();
  try {
    return await new Promise((ok, ko) => {
      const t = db.transaction("buzon", mode), r = fn(t.objectStore("buzon"));
      t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => ko(t.error);
    });
  } finally { db.close(); }                  // abierta bloquearía a las demás
}
async function suitePublish() {
  const today = todayISO(), datos = S.config && S.plan ? suiteLoad(S, ACTS, today) : null, key = JSON.stringify(datos);
  if (key === suiteLast) return;
  try {
    await suiteTx("readwrite", s => (datos ? s.put(suiteEnvelope(datos, today), SUITE_CARGA) : s.delete(SUITE_CARGA)));
    suiteLast = key;
  } catch (e) { /* sin buzón, Zancada sigue igual */ }
}
// Se llama al pintar: junta los cambios seguidos en un solo envío
function suiteSync() {
  if (typeof indexedDB === "undefined") return;
  clearTimeout(suiteTimer); suiteTimer = setTimeout(suitePublish, 200);
}
async function suiteCheck() {
  let w = {};
  try { w = suiteReadWeek(await suiteTx("readonly", s => s.get(SUITE_SEMANA))); } catch (e) { /* sin Plato */ }
  if (JSON.stringify(w) === JSON.stringify(PLATO_WEEK)) return;
  PLATO_WEEK = w;
  if (currentTab === "hoy" && !R && !C && !K && !document.body.classList.contains("wizard")) render();
}
if (typeof document !== "undefined") {
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") suiteCheck(); });
}
