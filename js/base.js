/* Zancada · base: utilidades, estado guardado en el móvil, migraciones y copia de seguridad.
   Las utilidades de fechas y de ritmo están adaptadas de RunTrack (MIT, © 2026 Ahmed Abdelsalam):
   ver LICENSE-THIRD-PARTY.md. */
"use strict";

// Versión de la app: súbela (y el ?v= de index.html y VERSION de sw.js) en cada mejora.
const APP_VERSION = 8;
const STATE_KEY = "zancada-v1";
const SNAP_KEY = "zancada-copia";
const SCHEMA = 1;            // versión del formato de datos guardado (para migrar)

/* ---------- Días (índice 0 = lunes, como en Táper) ---------- */
const DAYS = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];
const DSHORT = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];
const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

/* ---------- Fechas (siempre locales, formato AAAA-MM-DD) ---------- */
function pad2(n) { return String(n).padStart(2, "0"); }
function toISO(d) { return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate()); }
function parseISO(s) { const [y, m, d] = String(s).split("-").map(Number); return new Date(y, m - 1, d); }
function isISODate(s) { return typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && toISO(parseISO(s)) === s; }
function addDaysISO(s, n) { const d = parseISO(s); d.setDate(d.getDate() + n); return toISO(d); }
function daysBetween(a, b) { return Math.round((parseISO(b) - parseISO(a)) / 864e5); }
function dow(s) { return (parseISO(s).getDay() + 6) % 7; }                 // 0 = lunes
function mondayOf(s) { return addDaysISO(s, -dow(s)); }
// En las pruebas se puede fijar "hoy" con ZANCADA_HOY
function todayISO() {
  const forced = typeof globalThis !== "undefined" && globalThis.ZANCADA_HOY;
  return forced || toISO(new Date());
}
function longDate(s) { const d = parseISO(s); return DAYS[dow(s)].toLowerCase() + ", " + d.getDate() + " de " + MONTHS[d.getMonth()]; }
function shortDate(s) { const d = parseISO(s); return d.getDate() + " " + MONTHS[d.getMonth()].slice(0, 3); }

/* ---------- Tiempo y ritmo ---------- */
// "45:30", "1:52:10" o "52" (minutos) → segundos; null si no se entiende
function parseTime(str) {
  const t = String(str || "").trim().replace(/[hm']/g, ":").replace(/[s"]/g, "").replace(/::+/g, ":").replace(/:$/, "");
  if (!t) return null;
  const parts = t.split(":").map(p => p.trim());
  if (parts.some(p => !/^\d+$/.test(p)) || parts.length > 3) return null;
  const n = parts.map(Number);
  let sec;
  if (n.length === 1) sec = n[0] * 60;
  else if (n.length === 2) { if (n[1] > 59) return null; sec = n[0] * 60 + n[1]; }
  else { if (n[1] > 59 || n[2] > 59) return null; sec = n[0] * 3600 + n[1] * 60 + n[2]; }
  return sec > 0 ? sec : null;
}
function fmtTime(sec) {
  sec = Math.round(sec);
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  return h ? h + ":" + pad2(m) + ":" + pad2(s) : m + ":" + pad2(s);
}
function fmtPace(secPerKm) { return fmtTime(secPerKm) + "/km"; }
function fmtMin(min) {
  min = Math.round(min);
  if (min < 60) return min + " min";
  const h = Math.floor(min / 60), m = min % 60;
  return h + " h" + (m ? " " + pad2(m) + " min" : "");
}
function fmtKm(km) {
  const r = Math.round(km * 10) / 10;
  return (Number.isInteger(r) ? String(r) : r.toFixed(1).replace(".", ",")) + " km";
}
function round05(x) { return Math.round(x * 2) / 2; }
function clamp(x, lo, hi) { return Math.max(lo, Math.min(hi, x)); }

/* ---------- Texto ---------- */
function esc(v) {
  return String(v == null ? "" : v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
function plural(n, one, many) { return n + " " + (n === 1 ? one : (many || one + "s")); }

/* ---------- Estado ----------
   S = { schema, createdAt, config|null, plan|null, log:[], fuerza:[], prefs:{} }
   - fuerza: sesiones de fuerza hechas, { date, feel } (ver fuerza.js).
   - config: lo que dice el usuario en la configuración (nunca se precarga).
   - plan: lo que genera plan.js a partir de config.
   - log: sesiones registradas, una por día (ver regulador.js). El plan guarda en plan.closed las semanas cerradas.
   Las actividades importadas van aparte, en IndexedDB (almacen.js); cada entrada las enlaza con activityIds.
   La clave de Garmin NUNCA se guarda aquí: irá aparte y no entra en copias ni exportaciones. */
function defaultState() {
  return { schema: SCHEMA, createdAt: new Date().toISOString(), config: null, plan: null, log: [], fuerza: [], prefs: { theme: "auto", keepGps: false } };
}
function storage() {
  try { return globalThis.localStorage || null; } catch (e) { return null; }
}
// Migraciones: cada versión antigua de schema se pasa a la siguiente
const MIGRATIONS = {
  // 1: s => { ...; s.schema = 2; return s; }
};
function migrate(s) {
  if (!s || typeof s !== "object") return defaultState();
  let guard = 0;
  while (s.schema < SCHEMA && MIGRATIONS[s.schema] && guard++ < 50) s = MIGRATIONS[s.schema](s);
  const base = defaultState();
  if (s.config && typeof s.config === "object" && s.config.races && typeof cleanRaces === "function") s.config.races = cleanRaces(s.config.races);
  return Object.assign(base, s, { prefs: Object.assign(base.prefs, s.prefs || {}), log: cleanLog(s.log), fuerza: typeof cleanStrength === "function" ? cleanStrength(s.fuerza) : Array.isArray(s.fuerza) ? s.fuerza : [] });
}
// Registro saneado: solo entradas con fecha y números que se entienden, una por día, por orden de fecha
function cleanLog(log) {
  const n = (v, max) => (typeof v === "number" && v > 0 && v <= max ? v : 0);
  const txt = (v, max) => String(v == null ? "" : v).slice(0, max);
  const byDate = {};
  for (const e of Array.isArray(log) ? log : []) {
    if (!e || !isISODate(e.date) || !["done", "skip"].includes(e.status)) continue;
    const p = e.planned && typeof e.planned === "object" ? e.planned : null, done = e.status === "done";
    byDate[e.date] = {
      date: e.date, status: e.status,
      planned: p ? { title: txt(p.title, 80), type: txt(p.type, 20).replace(/[^a-z]/g, ""), km: n(p.km, 300), min: n(p.min, 3000) } : null,
      km: done ? n(e.km, 300) : 0, min: done ? n(e.min, 3000) : 0, realKm: done && !!e.realKm, realMin: done && !!e.realMin,
      feel: done && ["facil", "plan", "duro"].includes(e.feel) ? e.feel : done ? "plan" : null,
      pain: !!e.pain, zones: Array.isArray(e.zones) ? e.zones.slice(0, 12).map(z => txt(z, 40)) : [], notes: txt(e.notes, 500),
      activityIds: Array.isArray(e.activityIds) ? e.activityIds.filter(x => typeof x === "string" && /^a-[0-9a-f]{24}-\d{1,2}$/.test(x)).slice(0, 10) : []
    };
  }
  return Object.keys(byDate).sort().map(k => byDate[k]);
}
function loadState() {
  const ls = storage();
  try { const raw = ls && ls.getItem(STATE_KEY); if (raw) return migrate(JSON.parse(raw)); } catch (e) { /* datos dañados: empezar de cero */ }
  return defaultState();
}
let S = loadState();
function save() {
  const ls = storage();
  try { ls && ls.setItem(STATE_KEY, JSON.stringify(S)); return true; }
  catch (e) { toast("No se ha podido guardar en el móvil"); return false; }
}

/* ---------- Copia de seguridad ---------- */
// Copia en el propio móvil (se guarda sola antes de cambios grandes: reconfigurar, importar, borrar)
function snapshot() { const ls = storage(); try { return JSON.parse((ls && ls.getItem(SNAP_KEY)) || "null"); } catch (e) { return null; } }
function makeSnapshot(motivo) {
  const ls = storage();
  try { ls && ls.setItem(SNAP_KEY, JSON.stringify({ at: new Date().toISOString(), motivo: motivo || "", estado: S })); return true; }
  catch (e) { return false; }
}
function restoreSnapshot() {
  const s = snapshot();
  if (!s || !s.estado) return false;
  S = migrate(s.estado); save(); return true;
}
// Archivo para guardar fuera del móvil
// Lleva el resumen de las actividades, nunca los recorridos. Si no se han podido leer, no se incluyen (y al cargarla no se tocan)
function exportPayload(acts) {
  return Object.assign({ app: "zancada", version: APP_VERSION, schema: SCHEMA, at: new Date().toISOString(), estado: S }, acts ? { actividades: acts } : {});
}
function exportFile() {
  saveFile("zancada-copia-" + todayISO() + ".json", "application/json", JSON.stringify(exportPayload(actsReady ? ACTS : null), null, 1), "Copia guardada en Descargas");
}
const NATIVE = (typeof globalThis !== "undefined" && globalThis.ZancadaAndroid) || null;    // la app de Android; null en el navegador
function saveFile(name, type, text, done) {
  if (NATIVE) { toast(NATIVE.guarda(name, type, text) ? done : "No se ha podido guardar el archivo"); return; }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  toast(done);
}
// Valida un archivo importado; devuelve {ok, estado|error}
function parseImport(text) {
  let o;
  try { o = JSON.parse(text); } catch (e) { return { ok: false, error: "El archivo no es una copia válida" }; }
  if (!o || o.app !== "zancada" || !o.estado || typeof o.estado !== "object") return { ok: false, error: "El archivo no es una copia de Zancada" };
  if ((o.estado.schema || 0) > SCHEMA) return { ok: false, error: "La copia es de una versión más nueva de Zancada: actualiza la app" };
  const st = migrate(o.estado);
  if (st.config && typeof validateConfig === "function" && validateConfig(st.config).length) return { ok: false, error: "La copia tiene una configuración que no se entiende" };
  return { ok: true, estado: st, at: o.at, actividades: Array.isArray(o.actividades) ? cleanActivities(o.actividades) : null };
}

/* ---------- Avisos breves ---------- */
let toastTimer = null;
function toast(msg) {
  if (typeof document === "undefined") return;
  const t = document.getElementById("toast");
  if (!t) return;
  t.textContent = msg; t.classList.add("on");
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("on"), 3200);
}
