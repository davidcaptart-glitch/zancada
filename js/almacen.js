/* Zancada · almacén: actividades importadas, en IndexedDB (no caben en el almacén pequeño del plan y el registro).
   - actividades: resumen y fuentes.   - series: datos por segundo de cada fuente.   - archivos: el original, solo si se guarda el recorrido. */
"use strict";

let ACTS = [];                 // resúmenes en memoria, de la más reciente a la más antigua
let actsReady = false;         // false: aún no se han leído o el navegador no deja (entonces no van en la copia)
const DB_NAME = "zancada", DB_STORES = ["actividades", "series", "archivos"];
let dbPromise = null;

function openDb() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((ok, ko) => {
    if (typeof indexedDB === "undefined") { ko(new Error("Este navegador no permite guardar actividades")); return; }
    const rq = indexedDB.open(DB_NAME, 1);
    rq.onupgradeneeded = () => { for (const s of DB_STORES) if (!rq.result.objectStoreNames.contains(s)) rq.result.createObjectStore(s); };
    rq.onsuccess = () => { rq.result.onversionchange = () => { rq.result.close(); dbPromise = null; }; ok(rq.result); };
    rq.onerror = () => ko(rq.error || new Error("No se ha podido abrir el almacén"));
    rq.onblocked = () => ko(new Error("Cierra las otras pestañas de Zancada y prueba otra vez"));
  });
  dbPromise.catch(() => { dbPromise = null; });
  return dbPromise;
}
// Todo lo que haga fn(stores) se guarda junto o no se guarda nada
async function dbWrite(fn) {
  const db = await openDb();
  await new Promise((ok, ko) => {
    const tx = db.transaction(DB_STORES, "readwrite");
    tx.oncomplete = ok; tx.onerror = tx.onabort = () => ko(tx.error || new Error("No se ha podido guardar"));
    try { fn(Object.fromEntries(DB_STORES.map(s => [s, tx.objectStore(s)]))); } catch (e) { tx.abort(); }
  });
}
function sortActs(list) { return list.slice().sort((a, b) => (a.startUtc < b.startUtc ? 1 : -1)); }
async function loadActs() {
  try {
    const db = await openDb();
    const all = await new Promise((ok, ko) => { const rq = db.transaction("actividades").objectStore("actividades").getAll(); rq.onsuccess = () => ok(rq.result); rq.onerror = () => ko(rq.error); });
    ACTS = sortActs(all); actsReady = true;
  } catch (e) { ACTS = []; actsReady = false; }
}
const srcKey = s => s.sha + "#" + s.index;
// next: lista completa que debe quedar.  extra: [{ key, sha, streams, bytes }] de las fuentes nuevas
async function saveActs(next, extra) {
  const keep = new Set(next.map(a => a.id)), srcs = new Set(next.flatMap(a => a.sources.map(srcKey))), shas = new Set(next.flatMap(a => a.sources.map(s => s.sha)));
  const old = new Map(ACTS.map(a => [a.id, a]));
  await dbWrite(st => {
    for (const a of ACTS) {
      if (!keep.has(a.id)) st.actividades.delete(a.id);
      for (const s of a.sources) { if (!srcs.has(srcKey(s))) st.series.delete(srcKey(s)); if (!shas.has(s.sha)) st.archivos.delete(s.sha); }
    }
    for (const a of next) if (old.get(a.id) !== a) st.actividades.put(a, a.id);
    for (const x of extra || []) { if (x.streams) st.series.put(x.streams, x.key); if (x.bytes) st.archivos.put(x.bytes, x.sha); }
  });
  ACTS = sortActs(next); actsReady = true;
}
// Borra los recorridos guardados: coordenadas y archivos originales (los resúmenes y el resto de series se quedan)
async function dropGps() {
  await dbWrite(st => {
    st.archivos.clear();
    st.series.openCursor().onsuccess = e => { const c = e.target.result; if (!c) return; if (c.value.gps) c.update(Object.assign({}, c.value, { gps: null })); c.continue(); };
  });
}
async function clearActs() { await dbWrite(st => { for (const s of DB_STORES) st[s].clear(); }); ACTS = []; }
function actsOn(iso) { return ACTS.filter(a => a.localDate === iso); }
