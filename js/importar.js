/* Zancada · importar: abre FIT, GPX y TCX (sueltos, en .zip o en .gz) y los convierte en actividades.
   Todo ocurre en el móvil: ningún archivo sale de él. Los archivos se tratan como no fiables (tamaño máximo e integridad). */
"use strict";

const MAX_FILE = 25 * 1024 * 1024;       // por archivo, ya descomprimido
const MAX_ZIP_FILES = 200;
let fitLib = null;
// El lector FIT pesa: solo se carga al importar un FIT (está en la copia para usar sin conexión)
function loadFit() {
  if (!fitLib) { fitLib = import("../vendor/fit-file-parser-7.1.0.js").then(m => (m.default && m.default.default) || m.default); fitLib.catch(() => { fitLib = null; }); }
  return fitLib;
}
async function inflate(bytes, kind) {
  if (typeof DecompressionStream === "undefined") throw new Error("Este navegador no abre archivos comprimidos: descomprímelo antes");
  const rd = new Blob([bytes]).stream().pipeThrough(new DecompressionStream(kind)).getReader(), parts = [];
  let n = 0;
  try {
    for (;;) {
      const { done, value } = await rd.read();
      if (done) break;
      n += value.length; if (n > MAX_FILE) { rd.cancel(); throw new RangeError("Es demasiado grande"); }
      parts.push(value);
    }
  } catch (e) { throw e instanceof RangeError ? e : new Error("El archivo comprimido está dañado"); }
  const out = new Uint8Array(n); let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}
// Lista de archivos de un .zip: { name, read() }
function zipEntries(b) {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength), bad = () => new Error("El .zip está dañado");
  let e = b.length - 22; const low = Math.max(0, b.length - 65557);
  while (e >= low && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < low || e < 0) throw bad();
  const count = v.getUint16(e + 10, true); let p = v.getUint32(e + 16, true); const out = [];
  if (count > MAX_ZIP_FILES) throw new Error("El .zip trae demasiados archivos: impórtalos por partes (" + MAX_ZIP_FILES + " como mucho)");
  for (let i = 0; i < count; i++) {
    if (p + 46 > b.length || v.getUint32(p, true) !== 0x02014b50) throw bad();
    const flags = v.getUint16(p + 8, true), method = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), off = v.getUint32(p + 42, true);
    const name = new TextDecoder().decode(b.subarray(p + 46, p + 46 + nl));
    p += 46 + nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
    if (name.endsWith("/")) continue;
    out.push({ name, read: async () => {
      if (flags & 1) throw new Error("Tiene contraseña");
      if (off + 30 > b.length || v.getUint32(off, true) !== 0x04034b50) throw bad();
      const s = off + 30 + v.getUint16(off + 26, true) + v.getUint16(off + 28, true), raw = b.subarray(s, s + size);
      if (method === 0) return raw.slice();
      if (method === 8) return inflate(raw, "deflate-raw");
      throw new Error("Usa una compresión que no se entiende");
    } });
  }
  return out;
}
function fileKind(b) {
  if (b[0] === 0x50 && b[1] === 0x4b && b[2] === 3) return "zip";
  if (b[0] === 0x1f && b[1] === 0x8b) return "gz";
  if (b.length > 12 && String.fromCharCode(b[8], b[9], b[10], b[11]) === ".FIT") return "fit";
  const head = new TextDecoder().decode(b.subarray(0, 4000));
  return /<(\w+:)?gpx[\s>]/.test(head) ? "gpx" : /<(\w+:)?TrainingCenterDatabase[\s>]/.test(head) ? "tcx" : null;
}
async function sha256(b) { return [...new Uint8Array(await crypto.subtle.digest("SHA-256", b))].map(x => x.toString(16).padStart(2, "0")).join(""); }
const FIT_ERR = [[/CRC/, "El archivo está dañado"], [/exceeds|small/, "El archivo está cortado"]];

// Lee un archivo ya abierto y devuelve sus actividades: [{ name, activity, streams, key, sha, bytes }] y los fallos [{ name, error }]
async function readActivityFile(name, bytes, depth) {
  const fail = error => [{ name, error }];
  try {
    if (!bytes.length) return fail("Está vacío");
    if (bytes.length > MAX_FILE) return fail("Es demasiado grande");
    const kind = fileKind(bytes);
    if (kind === "zip" || kind === "gz") {
      if (depth) return fail("Hay un comprimido dentro de otro");
      if (kind === "gz") return await readActivityFile(name.replace(/\.gz$/i, ""), await inflate(bytes, "gzip"), 1);
      const out = [];
      for (const z of zipEntries(bytes)) {
        if (/(^|\/)(__MACOSX|\.)/.test(z.name)) continue;
        const short = z.name.split("/").pop();
        try { out.push(...await readActivityFile(short, await z.read(), 1)); } catch (e) { out.push({ name: short, error: e.message }); }
      }
      return out.length ? out : fail("El .zip está vacío");
    }
    if (!kind) return fail("No es un archivo FIT, GPX ni TCX");
    let raws;
    if (kind === "fit") {
      const Fit = await loadFit(); let fit;
      try { fit = await new Fit({ force: false, mode: "list", speedUnit: "m/s", lengthUnit: "m" }).parseAsync(bytes.slice().buffer); }
      catch (e) { const m = FIT_ERR.find(x => x[0].test(String(e && e.message || e))); return fail(m ? m[1] : "No se ha podido leer el FIT"); }
      raws = rawFromFIT(fit);
    } else {
      const enc = /^[^>]*encoding=["']([\w-]+)["']/.exec(new TextDecoder().decode(bytes.subarray(0, 200)));
      let dec; try { dec = new TextDecoder(enc ? enc[1] : "utf-8"); } catch (e) { dec = new TextDecoder(); }
      const root = parseXML(dec.decode(bytes).trim());
      raws = kind === "gpx" ? rawFromGPX(root) : rawFromTCX(root);
    }
    const sha = await sha256(bytes), out = [];
    raws.forEach((raw, index) => {
      const label = raws.length > 1 ? name + " (" + (index + 1) + ")" : name;
      if (raw.other) { out.push({ name: label, error: "No es una carrera (" + raw.other.replace(/_/g, " ").slice(0, 30) + ")" }); return; }
      try {
        const { data, streams } = summarize(raw), p = activityProblem(data);
        if (p) { out.push({ name: label, error: p }); return; }
        const src = makeSource({ format: kind, sha, index, fitKey: raw.fitKey, data });
        out.push({ name: label, activity: newActivity(src), streams, key: sha + "#" + index, sha, bytes });
      } catch (e) { out.push({ name: label, error: e.message }); }
    });
    return out.length ? out : fail("No tiene ninguna actividad");
  } catch (e) { return fail(e && e.message || "No se ha podido leer"); }
}
// Decide qué se haría con cada actividad leída, contando también con las anteriores del mismo lote
function classifyBatch(items, acts) {
  const seen = acts.slice();
  for (const it of items) {
    if (it.error) continue;
    it.dup = findDuplicate(it.activity, seen);
    it.choice = it.dup.kind === "duda" ? null : it.dup.kind;
    if (it.dup.kind !== "igual") seen.push(it.activity);
  }
  return items;
}
// Aplica las decisiones: devuelve la lista completa que queda y lo nuevo por guardar
function applyBatch(items, acts, keepGps) {
  const map = new Map(acts.map(a => [a.id, a])), into = {}, extra = [], ids = [];
  const target = id => { while (into[id]) id = into[id]; return id; };
  let added = 0, merged = 0;
  for (const it of items) {
    if (it.error || it.off || it.choice === "igual") continue;
    const t = it.choice === "misma" ? target(it.dup.id) : null;
    if (t && map.has(t)) { map.set(t, mergeActivities(map.get(t), it.activity)); into[it.activity.id] = t; merged++; ids.push(t); }
    else { map.set(it.activity.id, it.activity); added++; ids.push(it.activity.id); }
    extra.push({ key: it.key, sha: it.sha, streams: it.streams && !keepGps ? Object.assign({}, it.streams, { gps: null }) : it.streams, bytes: keepGps ? it.bytes : null });
  }
  return { next: [...map.values()], extra, added, merged, ids: [...new Set(ids)] };
}
