/* Pruebas de la importación: archivos inventados (ningún recorrido real), duplicados, unión con el registro y copia.
   La llama tests/run.js con su contexto ya cargado. */
"use strict";
const zlib = require("zlib"), path = require("path"), { pathToFileURL } = require("url");

module.exports = async function ({ ctx, run, check, near, ROOT }) {
  Object.assign(ctx, { Uint8Array, ArrayBuffer, DataView, TextDecoder, Blob, DecompressionStream, crypto: globalThis.crypto, LIB: import(pathToFileURL(path.join(ROOT, "vendor/fit-file-parser-7.1.0.js")).href) });
  const lib = await ctx.LIB, { FitEncoder, FitBaseType: B } = lib, T = { ENUM: [B.Enum, 1], UINT8: [B.Uint8, 1], UINT16: [B.Uint16, 2], UINT32: [B.Uint32, 4], UINT32Z: [B.Uint32z, 4] };
  run("fitLib = LIB.then(m => (m.default && m.default.default) || m.default)");
  const enc = s => new TextEncoder().encode(s), read = async (name, bytes) => { ctx.B = bytes; ctx.N = name; return run("readActivityFile(N, B)"); };
  const T0 = Date.UTC(2026, 11, 15, 17, 0, 0), iso = s => new Date(T0 + s * 1000).toISOString();

  /* ---------- Carrera inventada: 3 km en línea recta a 5:00/km, con una pausa de 2 min y una colina de 20 m ---------- */
  const M_DEG = 6371008.8 * Math.PI / 180, pts = [];
  for (let s = 0; s <= 900; s += 5) { const m = s / 0.3, t = s > 450 ? s + 120 : s; pts.push({ t, m, lat: m / M_DEG, lon: 0.5, ele: 100 + (m < 1500 ? m / 75 : 20 - (m - 1500) / 75), hr: s < 450 ? 140 : 160 }); }
  const gpx = (o = {}) => enc(`\ufeff<?xml version="1.0" encoding="UTF-8"?>\n<!-- prueba > --><gpx version="1.1" creator="Prueba" xmlns:g="x"><trk><name>A &amp; B <![CDATA[<b>]]></name>${o.type === undefined ? "<type>running</type>" : o.type}<trkseg>${pts.map(p => `<trkpt lat="${p.lat + 40}" lon='${p.lon}'><ele>${p.ele}</ele>${o.noTime ? "" : `<time>${iso(p.t + (o.shift || 0))}</time>`}<extensions><g:TrackPointExtension><g:hr>${p.hr}</g:hr><g:cad>85</g:cad></g:TrackPointExtension></extensions></trkpt>`).join("")}</trkseg></trk></gpx>`);
  const tcx = (o = {}) => enc(`<TrainingCenterDatabase><Activities><Activity Sport="${o.sport || "Running"}"><Id>${iso(0)}</Id>${[0, 1].map(k => `<Lap StartTime="${iso(k ? 570 : 0)}"><TotalTimeSeconds>450</TotalTimeSeconds><DistanceMeters>1500</DistanceMeters><Calories>100</Calories><AverageHeartRateBpm><Value>${k ? 160 : 140}</Value></AverageHeartRateBpm><Track>${pts.filter(p => (p.m >= 1500) === !!k).map(p => `<Trackpoint><Time>${iso(p.t + (o.shift || 0))}</Time><DistanceMeters>${p.m}</DistanceMeters><HeartRateBpm><Value>${p.hr}</Value></HeartRateBpm><Extensions><TPX><RunCadence>85</RunCadence></TPX></Extensions></Trackpoint>`).join("")}</Track></Lap>`).join("")}</Activity></Activities></TrainingCenterDatabase>`);
  const fit = (o = {}) => {
    const e = new FitEncoder(), ft = s => FitEncoder.toFitTimestamp(new Date(T0 + s * 1000)), f = (number, [baseType, size], value) => ({ number, size, baseType, value });
    e.writeMessage(0, [f(0, T.ENUM, 4), f(1, T.UINT16, 1), f(2, T.UINT16, 1), f(3, T.UINT32Z, o.serial || 12345), f(4, T.UINT32, ft(0))]);
    for (const p of pts) e.writeMessage(20, [f(253, T.UINT32, ft(p.t)), f(5, T.UINT32, Math.round(p.m * 100)), f(3, T.UINT8, p.hr), f(4, T.UINT8, 85)]);
    e.writeMessage(18, [f(253, T.UINT32, ft(1020)), f(2, T.UINT32, ft(0)), f(7, T.UINT32, 1020000), f(8, T.UINT32, 900000), f(9, T.UINT32, 300400), f(5, T.ENUM, o.sport == null ? 1 : o.sport), f(6, T.ENUM, 0), f(16, T.UINT8, 151), f(17, T.UINT8, 165), f(18, T.UINT8, 86)]);
    e.writeMessage(34, [f(253, T.UINT32, ft(1020)), f(5, T.UINT32, ft(1020) + 3600), f(1, T.UINT16, 1)]);
    return e.close();
  };

  /* ---------- Lectura ---------- */
  const one = async (name, b) => { const r = await read(name, b); check(r.length === 1 && !r[0].error, `${name} se lee (${r[0].error || "bien"})`); return r[0]; };
  const G = await one("a.gpx", gpx()), X = await one("a.tcx", tcx()), F = await one("a.fit", fit());
  const g = G.activity, x = X.activity, f = F.activity;
  if (!g || !x || !f) return;
  check(near(g.distanceM, 3000, 3) && x.distanceM === 3000 && near(f.distanceM, 3004, 0.01), `distancias (${g.distanceM}, ${x.distanceM}, ${f.distanceM})`);
  check(g.elapsedS === 1020 && g.timerS === null && near(g.movingS, 900, 10) && x.timerS === 900 && f.timerS === 900 && f.elapsedS === 1020, `tiempos: total, reloj y en movimiento (${g.movingS}, ${f.movingS})`);
  check(near(g.ascentM, 20, 4) && near(g.descentM, 20, 4) && g.flags.includes("desnivelCalculado") && x.ascentM === null, "desnivel calculado y avisado; sin altitud, null");
  check(near(g.avgCadenceSpm, 170, 0.1) && near(x.avgCadenceSpm, 170, 0.1) && f.avgCadenceSpm === 172, "cadencia en pasos por minuto");
  check(near(g.avgHrBpm, 150, 2) && g.maxHrBpm === 160 && f.avgHrBpm === 151, "pulso medio y máximo");
  for (const a of [g, x, f]) check(a.splits.length >= 3 && a.splits.slice(0, 3).every(s => s.m === 1000 || s.m >= 995) && a.splits.slice(0, 3).every(s => near(s.s, 300, 11)), `parciales sin contar la pausa (${a.splits.map(s => s.s)})`);
  check(x.laps.length === 2 && x.laps[1].hr === 160, "vueltas del TCX");
  check(f.tzOffsetMin === 60 && f.localDate === "2026-12-15" && g.tzOffsetMin === null, "zona horaria: la del FIT; en GPX no se inventa");
  check(f.avgPowerW === null && f.stepLengthM === null && f.caloriesKcal === null && f.ascentM === null, "lo que falta es null, no 0");
  check(G.streams.gps.length === pts.length && F.streams.gps === null && f.flags.includes("sinGps"), "series por punto; sin GPS lo dice");
  check(run(`localDateOf("2026-12-15T23:30:00Z", 60)`) === "2026-12-16" && run(`localDateOf("2026-12-15T23:30:00Z", 0)`) === "2026-12-15", "la medianoche va con la zona horaria");

  /* ---------- Archivos que no valen: motivo y sin romper nada ---------- */
  const F0 = fit(), broken = F0.slice(); broken[200] ^= 255;
  const noType = await read("sin.gpx", gpx({ type: "" }));
  check(noType[0].activity.flags.includes("sinDeporte"), "sin deporte: se avisa");
  for (const [n, b, re] of [["dañado.fit", broken, /dañado/], ["cortado.fit", F0.slice(0, 900), /cortado/], ["bici.fit", fit({ sport: 2 }), /No es una carrera/], ["bici.tcx", tcx({ sport: "Biking" }), /No es una carrera/], ["ruta.gpx", gpx({ noTime: true }), /ruta/],
    ["cortado.gpx", gpx().slice(0, 5000), /cortado|dañado/], ["cruzado.gpx", enc("<gpx><trk></gpx></trk>"), /dañado/], ["foto.jpg", enc("no soy una actividad"), /No es un archivo/], ["vacio.fit", new Uint8Array(0), /vacío/], ["roto.zip", enc("PK\x03\x04roto"), /dañado/],
    ["bici.gpx", gpx({ type: "<type>cycling</type>" }), /No es una carrera/], ["futuro.gpx", gpx({ shift: 40 * 365 * 86400 }), /fecha/]]) {
    const r = await read(n, b); check(r.length === 1 && re.test(r[0].error || ""), `${n}: ${r[0] && r[0].error}`);
  }

  /* ---------- Comprimidos ---------- */
  const zip = files => {
    const L = [], D = []; let off = 0;
    for (const [name, data, store] of files) {
      const nb = Buffer.from(name), c = store ? Buffer.from(data) : zlib.deflateRawSync(data), h = Buffer.alloc(30), d = Buffer.alloc(46), m = store ? 0 : 8;
      h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(m, 8); h.writeUInt32LE(c.length, 18); h.writeUInt32LE(data.length, 22); h.writeUInt16LE(nb.length, 26);
      d.writeUInt32LE(0x02014b50, 0); d.writeUInt16LE(m, 10); d.writeUInt32LE(c.length, 20); d.writeUInt32LE(data.length, 24); d.writeUInt16LE(nb.length, 28); d.writeUInt32LE(off, 42);
      L.push(h, nb, c); D.push(d, nb); off += 30 + nb.length + c.length;
    }
    const cd = Buffer.concat(D), e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(files.length, 8); e.writeUInt16LE(files.length, 10); e.writeUInt32LE(cd.length, 12); e.writeUInt32LE(off, 16);
    return new Uint8Array(Buffer.concat([...L, cd, e]));
  };
  const Z = await read("garmin.zip", zip([["carpeta/1.fit", F0], ["2.gpx", gpx(), true], ["leeme.txt", enc("hola")]]));
  check(Z.length === 3 && Z[0].activity && Z[1].activity && Z[2].error, "un .zip con dos carreras y un texto: " + JSON.stringify(Z.map(z => z.error || "ok")));
  check(Z[0].sha === F.sha, "dentro del .zip es el mismo archivo");
  const gz = await read("a.fit.gz", new Uint8Array(zlib.gzipSync(F0))); check(gz[0].sha === F.sha, "un .gz");
  const bomb = await read("bomba.gz", new Uint8Array(zlib.gzipSync(Buffer.alloc(40 * 1024 * 1024)))); check(/grande/.test(bomb[0].error || ""), "un comprimido que se infla demasiado se corta");

  /* ---------- Duplicados ---------- */
  const dup = (a, list) => { ctx.NA = a; ctx.LA = list; return run("findDuplicate(NA, LA)"); };
  check(dup(f, [f]).kind === "igual" && dup(f, []).kind === "nueva", "el mismo archivo no se repite");
  check(dup(g, [f]).kind === "misma" && dup(x, [f]).kind === "misma" && dup(f, [x]).kind === "misma", "FIT, GPX y TCX de la misma carrera se reconocen");
  const later = (await read("tarde.gpx", gpx({ shift: 6 * 3600 + 1000 })))[0].activity, tz = (await read("zona.gpx", gpx({ shift: 3600 })))[0].activity, over = (await read("solapa.gpx", gpx({ shift: 400 })))[0].activity;
  check(dup(later, [f]).kind === "nueva", "otra carrera el mismo día es otra");
  check(dup(tz, [f]).kind === "duda" && dup(over, [f]).kind === "duda", "desplazada una hora o solapada: se pregunta");

  /* ---------- Lotes y uniones ---------- */
  const batch = (items, acts, gps) => { ctx.IT = items.map(i => Object.assign({}, i)); ctx.AC = acts; run("classifyBatch(IT, AC)"); ctx.KG = !!gps; return run("applyBatch(IT, AC, KG)"); };
  const b1 = batch([G, F, X], []);
  check(b1.next.length === 1 && b1.added === 1 && b1.merged === 2 && b1.next[0].sources.length === 3, "tres archivos de una carrera son una actividad con tres fuentes");
  const m = b1.next[0];
  check(near(m.distanceM, 3004, 0.01) && m.sources[m.fieldSource.distanceM].format === "fit" && m.sources[m.fieldSource.ascentM].format === "gpx", "cada dato sale de la fuente más completa que lo tiene");
  check(m.flags.includes("desnivelCalculado") && !m.flags.includes("sinGps") && !m.flags.includes("distanciaGps"), `los avisos son los de la fuente de cada dato (${m.flags})`);
  check(batch([F, G, X], b1.next).next.length === 1 && batch([F, G, X], b1.next).added === 0, "importar dos veces no duplica");
  check(b1.extra.every(e => e.bytes === null && (!e.streams || e.streams.gps === null)) && batch([G], [], true).extra[0].streams.gps, "sin permiso no se guarda el recorrido; con permiso, sí");
  ctx.MM = m; const parts = run("splitActivity(MM)");
  check(parts.length === 3 && new Set(parts.map(p => p.id)).size === 3 && near(parts[0].distanceM, 3000, 3), "separar devuelve las originales");
  ctx.IT = [Object.assign({}, G, { activity: tz, sha: "x", key: "x" })]; ctx.AC = [f]; run("classifyBatch(IT, AC)");
  check(ctx.IT[0].choice === null, "las dudosas no se deciden solas");

  /* ---------- Registro ---------- */
  const link = (e, before, acts) => { ctx.E = e; ctx.BE = before; ctx.AF = acts; return run("linkEntry(E, BE, AF)"); };
  const base = { date: "2026-12-15", status: "done", planned: null, km: 8, min: 50, realKm: false, realMin: false, feel: "duro", pain: true, zones: ["Rodilla"], notes: "viento" };
  let e = link(base, [], [f]);
  check(near(e.km, 3.004, 0.001) && e.min === 15 && e.realKm && e.feel === "duro" && e.pain && e.notes === "viento", "completa lo no medido y respeta sensación, molestias y notas");
  const two = link(e, [f], [f, later]); check(near(two.km, 6.004, 0.01) && two.activityIds.length === 2, "dos carreras en un día se suman");
  const hand = link(Object.assign({}, base, { km: 9, realKm: true, min: 60, realMin: true }), [], [f]); check(hand.km === 9 && hand.min === 60 && hand.activityIds.length === 1, "lo escrito a mano no se cambia");
  const sk = Object.assign({}, base, { status: "skip" }); check(link(sk, [], [f]) === sk, "una sesión marcada como no hecha no se cambia sola");
  ctx.LG = [e]; check(run("cleanLog(LG)")[0].activityIds[0] === f.id, "el registro conserva el enlace");
  ctx.LG = [Object.assign({}, e, { activityIds: ["<b>", 5, f.id] })]; check(run("cleanLog(LG)")[0].activityIds.length === 1, "y descarta enlaces raros");

  /* ---------- Copia de seguridad ---------- */
  ctx.ALL = b1.next; const js = run("JSON.stringify(exportPayload(ALL))"); ctx.JS = js; const back = run("parseImport(JS)");
  check(back.ok && JSON.stringify(back.actividades) === JSON.stringify(b1.next), "las actividades van y vuelven igual en la copia");
  check(!/"(gps|lat|lon)"|40\.0/.test(js), "la copia no lleva el recorrido");
  ctx.JS = run("JSON.stringify(exportPayload())"); check(run("parseImport(JS).actividades") === null, "una copia sin actividades no las borra");
  ctx.BAD = [null, {}, { id: "x", sources: [] }, { id: f.id, sources: [{ sha: "zz", format: "fit", data: {} }] }, { id: f.id, sources: [Object.assign({}, f.sources[0], { data: Object.assign({}, f.sources[0].data, { distanceM: "<img>", avgHrBpm: 9999, flags: ["constructor", "sinGps"] }) })] }];
  const cl = run("cleanActivities(BAD)"); check(cl.length === 1 && cl[0].distanceM === null && cl[0].avgHrBpm === null && cl[0].flags.length === 1, "una copia manipulada se sanea");
};
