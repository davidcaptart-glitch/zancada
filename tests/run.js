/* Pruebas de Zancada: node tests/run.js  (-v para ver cada caso)
   Cargan los mismos scripts que index.html, sin navegador, y comprueban:
   - sistema: que los scripts cargan juntos, sin nombres globales repetidos, y que las versiones coinciden;
   - utilidades: tiempos, ritmos, VDOT y copia de seguridad;
   - registro y regulador: simula semanas con todas las sensaciones y planes enteros;
   - plan: cientos de configuraciones distintas cumplen las reglas del plan. */
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm");
const ROOT = path.join(__dirname, "..");
const VERBOSE = process.argv.includes("-v");
// Los planes y las simulaciones se reparten en 4 procesos a la vez; --parte=N ejecuta solo una parte
const PARTS = 4, partArg = process.argv.find(a => a.startsWith("--parte="));
if (!partArg) {
  let bad = 0;
  for (let i = 0; i < PARTS; i++) {
    require("child_process").spawn(process.execPath, [__filename, "--parte=" + i, ...process.argv.slice(2)], { stdio: "inherit" })
      .on("close", code => { if (code !== 0) bad++; process.exitCode = bad ? 1 : 0; });
  }
  return;
}
const PART = Number(partArg.slice(8));
let ok = 0, fails = [];
function check(cond, msg) { if (cond) ok++; else fails.push(msg); }
function near(a, b, tol) { return Math.abs(a - b) <= tol; }

/* ---------- Sistema ---------- */
const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
const scripts = [...html.matchAll(/<script src="([^"?]+)\?v=(\d+)"/g)].map(m => ({ file: m[1], v: Number(m[2]) }));
check(scripts.length >= 4, "index.html carga los scripts");
const ctx = { console, ZANCADA_HOY: "2026-12-15", localStorage: memoryStorage() };
vm.createContext(ctx);
const declared = {};
for (const s of scripts) {
  const src = fs.readFileSync(path.join(ROOT, s.file), "utf8");
  for (const m of src.matchAll(/^(?:const|let|var|function|class)\s+([A-Za-z_$][\w$]*)/gm)) {
    check(!declared[m[1]], `«${m[1]}» se declara en ${declared[m[1]]} y en ${s.file}`);
    declared[m[1]] = s.file;
  }
  try { vm.runInContext(src, ctx, { filename: s.file }); check(true); }
  catch (e) { check(false, `${s.file} no carga: ${e.message}`); }
}
const run = code => vm.runInContext(code, ctx);
// Las funciones que se llaman miles de veces, directas (compilar cada llamada tardaba casi un minuto)
const [daysBetween, dow, addDaysISO, generatePlan, makeEntry, autoClose] = ["daysBetween", "dow", "addDaysISO", "generatePlan", "makeEntry", "autoClose"].map(run);
const APP_VERSION = run("APP_VERSION");
check(scripts[scripts.length - 1].file === "js/ui.js", "ui.js se carga el último: pinta la primera pantalla y necesita a los demás");
check(scripts.every(s => s.v === APP_VERSION), "el ?v= de index.html coincide con APP_VERSION");
const css = [...html.matchAll(/href="(css\/[^"?]+)\?v=(\d+)"/g)];
check(css.every(m => Number(m[2]) === APP_VERSION), "el ?v= del CSS coincide con APP_VERSION");
const sw = fs.readFileSync(path.join(ROOT, "sw.js"), "utf8");
check(sw.includes(`const VERSION = "zancada-v${APP_VERSION}"`), "VERSION de sw.js coincide con APP_VERSION");
const shell = [...sw.matchAll(/"([^"]+)"/g)].map(m => m[1]).filter(x => /\.(html|css|js|png|svg|webmanifest)(\?|$)|^\.\/$/.test(x));
for (const f of shell) if (f !== "./") check(fs.existsSync(path.join(ROOT, f.split("?")[0])), `sw.js guarda ${f}, que no existe`);
for (const s of scripts) check(shell.includes(`${s.file}?v=${s.v}`), `sw.js no guarda ${s.file}?v=${s.v}`);
for (const m of css) check(shell.includes(`${m[1]}?v=${m[2]}`), `sw.js no guarda ${m[1]}`);
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, "manifest.webmanifest"), "utf8"));
for (const i of manifest.icons) check(fs.existsSync(path.join(ROOT, i.src)), `falta el icono ${i.src}`);
check(manifest.icons.some(i => i.purpose === "maskable"), "el manifest tiene icono maskable");

// La descarga de Android: misma versión y el archivo que dice
const down = JSON.parse(fs.readFileSync(path.join(ROOT, "landing/version.json"), "utf8")), apk = fs.readFileSync(path.join(ROOT, "landing/zancada.apk"));
check(down.version === APP_VERSION, "landing/version.json es de otra versión: ejecuta node android/prepara.js");
check(down.bytes === apk.length && down.sha256 === require("crypto").createHash("sha256").update(apk).digest("hex"), "landing/zancada.apk no es el de version.json");

/* ---------- Utilidades ---------- */
check(run(`parseTime("52:30")`) === 3150, "parseTime mm:ss");
check(run(`parseTime("1:55:00")`) === 6900, "parseTime h:mm:ss");
check(run(`parseTime("45")`) === 2700, "parseTime minutos");
check(run(`parseTime("5:75")`) === null && run(`parseTime("abc")`) === null && run(`parseTime("")`) === null, "parseTime rechaza basura");
check(run(`fmtKm(7.25)`) === "7,3 km" && run(`fmtKm(10)`) === "10 km", "fmtKm usa coma decimal");
check(run(`fmtTime(6900)`) === "1:55:00" && run(`fmtPace(330)`) === "5:30/km", "fmtTime y fmtPace");
check(run(`dow("2026-12-14")`) === 0 && run(`mondayOf("2026-12-20")`) === "2026-12-14", "lunes como primer día");
check(run(`isISODate("2027-02-30")`) === false, "isISODate rechaza fechas imposibles");
// VDOT: tablas de Daniels (VDOT 50 ≈ 5K 19:57, 10K 41:21, media 1:31:35, maratón 3:10:49)
const v50 = run(`vdotFrom(5, 19*60+57)`);
check(near(v50, 50, 0.4), `VDOT de 5K en 19:57 ≈ 50 (sale ${v50.toFixed(2)})`);
check(near(run(`predictTime(50, 10)`), 41 * 60 + 21, 30), "predicción 10K con VDOT 50");
check(near(run(`predictTime(50, 21.0975)`), 5495, 60), "predicción media con VDOT 50");
check(near(run(`predictTime(50, 42.195)`), 11449, 150), "predicción maratón con VDOT 50");
const pz = run(`pacesFromVdot(50, 21.0975)`);
check(pz.suave[0] < pz.suave[1] && pz.intervalos < pz.umbral && pz.umbral < pz.objetivo && pz.objetivo < pz.suave[0], "orden de ritmos: series < umbral < media < suave");

// Copia de seguridad
run(`S.config = null; S.plan = null; S.log = [];`);
const exp = run(`JSON.stringify(exportPayload())`);
check(run(`parseImport(${JSON.stringify(exp)}).ok`), "una copia exportada se puede importar");
check(!run(`parseImport('{"app":"taper","estado":{}}').ok`), "rechaza copias de otra app");
check(!run(`parseImport('no es json').ok`), "rechaza archivos que no son JSON");
check(!run(`parseImport('{"app":"zancada","estado":{"schema":99}}').ok`), "rechaza copias de una versión más nueva");
check(!exp.toLowerCase().includes("garmin"), "la copia no lleva nada de Garmin");

/* ---------- Plan: reglas en muchas configuraciones ---------- */
const DISTS = [5, 10, 21.0975, 42.195, 15];
const DAYSETS = [[1, 6], [0, 2, 5], [1, 3, 5, 6], [0, 1, 3, 4, 6], [0, 1, 2, 3, 4, 5], [0, 1, 2, 3, 4, 5, 6]];
const LEVELS = [{ weeklyKm: 0, longestKm: 0 }, { weeklyKm: 12, longestKm: 6 }, { weeklyKm: 35, longestKm: 14 }, { weeklyKm: 70, longestKm: 28 }];
const VOLS = [{ unit: "km", value: 20 }, { unit: "km", value: 45 }, { unit: "km", value: 90 }, { unit: "min", value: 180 }, { unit: "min", value: 420 }];
const DATES = [null, "2027-01-24", "2027-04-18", "2027-10-31"];
const LIMITS = [{ zones: [], noHills: false, noIntervals: false, notes: "" }, { zones: ["Rodilla"], noHills: true, noIntervals: true, notes: "" }];
const ORDER = ["base", "construccion", "pico", "taper", "carrera", "recuperacion"];
let cases = 0, caseN = 0;

for (const distKm of DISTS) for (const days of DAYSETS) for (const lv of LEVELS) for (const vol of VOLS) for (const date of DATES) for (const lim of LIMITS) {
  // Para no hacer 4.800 combinaciones: una muestra determinista
  const key = DISTS.indexOf(distKm) * 7 + DAYSETS.indexOf(days) * 5 + LEVELS.indexOf(lv) * 3 + VOLS.indexOf(vol) * 2 + DATES.indexOf(date) + LIMITS.indexOf(lim);
  if (key % 3 !== 0 || caseN++ % PARTS !== PART) continue;
  const mark = (key % 2) ? { distKm: 10, sec: 2400 + lv.weeklyKm * -10 + 900 } : null;
  const cfg = {
    goal: { distKm, date }, level: Object.assign({ mark, easyPace: mark ? null : (key % 4 ? 390 : null) }, lv),
    volume: vol, days, longDay: days[days.length - 1], limits: lim,
    equipment: { watch: !!(key % 2), hr: false, track: !!(key % 5 === 0), treadmill: false }, startDate: "2026-12-15"
  };
  const name = `${distKm} km · ${date || "sin fecha"} · días ${days.join("")} · ${lv.weeklyKm} km/sem · ${vol.value} ${vol.unit}${lim.noIntervals ? " · lesión" : ""}`;
  ctx.cfg = cfg;
  let p;
  try { p = run("generatePlan(cfg)"); }
  catch (e) { check(false, `${name}: ${e.message}`); continue; }
  cases++;
  const errs = run("auditPlan(generatePlan(cfg), cfg).errores").slice();
  const conv = p.paces ? (p.paces.suave[0] + p.paces.suave[1]) / 2 : (cfg.level.easyPace || 450);
  const vTarget = vol.unit === "km" ? vol.value : vol.value * 60 / conv;
  let prevMon = null, prevV = null, lastPhase = 0, peakV = 0;
  p.weeks.forEach((w, i) => {
    if (prevMon && daysBetween(prevMon, w.start) !== 7) errs.push(`S${w.n} no sigue a la anterior`);
    prevMon = w.start;
    if (dow(w.start) !== 0) errs.push(`S${w.n} no empieza en lunes`);
    if (w.sessions.length !== 7) errs.push(`S${w.n} no tiene 7 días`);
    if (!Number.isFinite(w.km) || w.km < 0 || w.sessions.some(s => !Number.isFinite(s.km) || s.km < 0 || (s.km > 0 && !(s.min > 0)))) errs.push(`S${w.n} con cantidades raras`);
    const runs = w.sessions.filter(s => s.km > 0);
    for (const s of runs) if (s.type !== "carrera" && !days.includes(s.dow)) errs.push(`S${w.n}: corre un día no elegido (${s.dow})`);
    const q = runs.filter(s => s.type === "calidad");
    if (q.length > 1) errs.push(`S${w.n}: más de un día de calidad`);
    if (days.length === 2 && q.length) errs.push(`S${w.n}: calidad con solo 2 días`);
    for (const s of q) if (s.dow !== p.qualityDay) errs.push(`S${w.n}: calidad fuera de su día`);
    if (lim.noIntervals && runs.some(s => /Series|Cuestas/.test(s.title))) errs.push(`S${w.n}: series con «evitar series»`);
    if (lim.noHills && runs.some(s => /Cuestas/.test(s.title))) errs.push(`S${w.n}: cuestas con «evitar cuestas»`);
    const L = runs.find(s => s.type === "larga");
    const easyMax = Math.max(0, ...runs.filter(s => s.type === "suave").map(s => s.km));
    if (L && L.km + 0.01 < easyMax) errs.push(`S${w.n}: la larga (${L.km}) es más corta que un rodaje (${easyMax})`);
    if (L && L.dow !== cfg.longDay) errs.push(`S${w.n}: larga fuera de su día`);
    if (L && L.km > 32.01) errs.push(`S${w.n}: larga de ${L.km} km`);
    const ph = ORDER.indexOf(w.phase);
    if (date) { if (ph < lastPhase) errs.push(`S${w.n}: fase ${w.phase} fuera de orden`); lastPhase = Math.max(lastPhase, ph); }
    // Progresión: nunca un salto grande respecto a la última semana normal
    const own = w.km - (w.sessions.find(s => s.type === "carrera") || { km: 0 }).km;
    // (la primera semana puede ser parcial si empiezas a mitad de semana: no cuenta como referencia)
    if (prevV != null && !w.cutback && w.phase !== "carrera" && w.phase !== "recuperacion" && own > prevV * 1.12 + 3) errs.push(`S${w.n}: salta de ${prevV} a ${own}`);
    if (!w.cutback) prevV = w.sessions.some(s => s.type === "antes") ? null : own;
    if (w.cutback && i > 0 && own > p.weeks[i - 1].km) errs.push(`S${w.n}: la descarga no baja`);
    if (w.phase !== "carrera") peakV = Math.max(peakV, own);
    if (own > Math.max(vTarget, cfg.days.length * 3) + 3) errs.push(`S${w.n}: ${own} km, por encima de lo pedido (${vTarget.toFixed(1)})`);
  });
  const goalW = p.weeks.findIndex(w => w.phase === "carrera"), rec = goalW < 0 ? [] : p.weeks.slice(goalW + 1);
  if (goalW >= 0 && (rec.length !== (distKm <= 12 ? 1 : distKm <= 25 ? 2 : 3) || rec.some(w => w.phase !== "recuperacion" || w.sessions.some(s => s.type === "calidad" || s.type === "carrera") || w.km > peakV * 0.75 + days.length * 0.5) || rec.flatMap(w => w.sessions).some(s => s.km && daysBetween(p.raceDate, s.date) <= run(`raceRules(${distKm}).rest`)))) errs.push("la recuperación tras la carrera no cuadra");
  if (date) {
    const last = p.weeks[goalW];
    const race = last.sessions.find(s => s.type === "carrera");
    if (last.phase !== "carrera" || !race || race.date !== date) errs.push("la última semana no tiene la carrera en su fecha");
    if (p.weeks.filter(w => w.sessions.some(s => s.type === "carrera")).length !== 1) errs.push("hay más de una carrera");
    const tapers = p.weeks.filter(w => w.phase === "taper" || w.phase === "carrera");
    if (tapers.some(w => w.km - (w.sessions.find(s => s.type === "carrera") || { km: 0 }).km > peakV + 0.01)) errs.push("el taper no baja");
  } else {
    const last = p.weeks[goalW < 0 ? p.weeks.length - 1 : goalW], race = last.sessions.find(s => s.type === "carrera"), before = Math.max(...p.weeks.slice(0, goalW < 0 ? undefined : goalW).flatMap(w => w.sessions.map(s => s.km)));
    if (p.raceDate) {
      if (!race || race.date !== p.raceDate || race.dow !== cfg.longDay || last.phase !== "carrera") errs.push("sin fecha y no acaba corriendo la distancia el día de la larga");
      if (before < distKm * 0.42) errs.push(`se corre la distancia con una larga de solo ${before} km`);
    } else {
      if (race) errs.push("carrera sin fecha de llegada");
      if (!p.warnings.length) errs.push("no se llega a la distancia y no se explica");
      if (p.summary.reachedWeek && last.phase !== "mantenimiento") errs.push("no acaba en mantenimiento");
    }
  }
  if (VERBOSE) console.log((errs.length ? "✗ " : "✓ ") + name + ` → ${p.weeks.length} sem, pico ${p.summary.peakKm} km, larga ${p.summary.longestKm} km`);
  check(!errs.length, `${name}: ${errs.slice(0, 3).join(" · ")}`);
}
check(cases > 200, `se prueban más de 200 planes (${cases})`);

// Validación: lo que no se puede configurar
const bad = [
  ["sin días", c => { c.days = [3]; }], ["larga fuera de los días", c => { c.longDay = 2; }],
  ["fecha pasada", c => { c.goal.date = "2026-12-01"; }], ["volumen imposible", c => { c.volume.value = 1; }],
  ["distancia 0", c => { c.goal.distKm = 0; }], ["nivel negativo", c => { c.level.weeklyKm = -1; }]
];
for (const [n, f] of bad) {
  const c = { goal: { distKm: 10, date: null }, level: { weeklyKm: 10, longestKm: 5, mark: null, easyPace: null }, volume: { unit: "km", value: 25 }, days: [1, 3, 6], longDay: 6, limits: {}, equipment: {}, startDate: "2026-12-15" };
  f(c); ctx.c = c;
  check(run("validateConfig(c).length") > 0, `la validación rechaza: ${n}`);
}

/* ---------- Registro ---------- */
function baseCfg(o) { return Object.assign({ goal: { distKm: 21.0975, date: "2027-05-30" }, level: { weeklyKm: 25, longestKm: 10, mark: null, easyPace: 390 }, volume: { unit: "km", value: 45 }, days: [1, 3, 5, 6], longDay: 6, limits: { zones: [], noHills: false, noIntervals: false, notes: "" }, equipment: { watch: true, hr: false, track: false, treadmill: false }, startDate: "2026-12-14" }, o); }
ctx.c1 = baseCfg(); run("p1 = generatePlan(c1)");
const entry = (iso, d) => { ctx.d1 = d; return run(`makeEntry(p1, "${iso}", d1)`); };
let en = entry("2026-12-15", { status: "done", feel: "plan" });
check(en.km === en.planned.km && !en.realKm && !en.realMin, "sin datos cuenta lo previsto");
en = entry("2026-12-15", { status: "done", feel: "plan", km: 6 });
check(en.km === 6 && near(en.min, 39, 0.01) && !en.realMin, "con distancia se estima el tiempo");
en = entry("2026-12-14", { status: "done", feel: "facil", sec: 1950 });
check(en.planned === null && near(en.km, 5, 0.01), "carrera por libre con solo tiempo");
en = entry("2026-12-15", { status: "skip", km: 6, feel: "duro" });
check(en.km === 0 && en.feel === null, "una sesión no hecha no suma");
const bads = [[{ status: "done" }, true], [{ status: "done", feel: "plan" }, false], [{ status: "done", feel: "plan", km: 10, sec: 600 }, true], [{ status: "done", feel: "plan", km: 0 }, true], [{ status: "done", feel: "plan", sec: 0 }, true]];
for (const [d, hp] of bads) { ctx.d1 = d; check(run(`validateEntry(d1, ${hp}).length`) > 0, "el registro rechaza " + JSON.stringify(d)); }
ctx.dirty = [{ date: "2026-12-16", status: "done", km: "<b>", feel: "x" }, { date: "nada", status: "done" }, null, { date: "2026-12-15", status: "skip", pain: true }, { date: "2026-12-16", status: "done", km: 5, feel: "facil" }];
const cl = run("cleanLog(dirty)");
check(cl.length === 2 && cl[0].date === "2026-12-15" && cl[1].km === 5, "cleanLog sanea, ordena y deja una por día");

/* ---------- Regulador: una semana de cada tipo ---------- */
// Hace la semana i del plan con una conducta por sesión y devuelve el plan ajustado. El «hoy» es el domingo de esa semana.
function live(plan, cfg, log, i, how) {
  const w = plan.weeks[i], sunday = addDaysISO(w.start, 6);
  w.sessions.filter(s => s.km > 0).forEach((s, k) => {
    const d = how(s, k); if (!d) return;
    log.push(makeEntry(plan, s.date, d));
  });
  return { plan: autoClose(plan, cfg, log, sunday), sunday };
}
const HOW = {
  facil: () => ({ status: "done", feel: "facil" }), plan: () => ({ status: "done", feel: "plan" }),
  duro: (s, k) => ({ status: "done", feel: k ? "plan" : "duro" }), falta: (s, k) => (k ? { status: "done", feel: "plan" } : { status: "skip" }),
  medias: (s, k) => ({ status: "done", feel: "plan", km: k ? s.km : s.km * 0.5 }), molestias: (s, k) => ({ status: "done", feel: "plan", pain: !k, zones: k ? [] : ["Rodilla"] })
};
const WANT = { facil: "sube", plan: "sigue", duro: "repite", falta: "repite", medias: "repite", molestias: "baja" };
const nextKm = {};
for (const [k, want] of Object.entries(WANT)) {
  const r = live(run("generatePlan(c1)"), ctx.c1, [], 0, HOW[k]);
  check(r.plan.closed.length === 1 && r.plan.closed[0].action === want, `semana «${k}» → ${want}`);
  nextKm[k] = r.plan.weeks[1].km;
}
const wk1 = run("generatePlan(c1)").weeks[0].km;
const after = {};                             // con tres semanas seguidas, porque en una sola el redondeo a medio km puede igualarlas
for (const k of ["facil", "plan", "falta"]) { let p = run("generatePlan(c1)"); const log = []; for (let i = 0; i < 2; i++) p = live(p, ctx.c1, log, i, HOW[k]).plan; after[k] = p.weeks[2].km; }
check(after.facil > after.plan && after.plan > after.falta, `tras dos semanas, fácil > en plan > falta (${JSON.stringify(after)})`);
check(nextKm.facil >= nextKm.plan && nextKm.plan > nextKm.falta, `fácil > en plan > falta (${JSON.stringify(nextKm)})`);
check(near(nextKm.falta, wk1, 1) && nextKm.molestias <= wk1 * 0.8 + 1, "repite no sube y molestias baja");
check(nextKm.plan === run("generatePlan(c1)").weeks[1].km, "en plan, la siguiente es la prevista");
{ // sin apuntar no se cierra sola; se puede cerrar o seguir sin ajustar; dos semanas vacías → vuelta suave
  ctx.P = run("generatePlan(c1)"); ctx.L = [];
  check(run('autoClose(P, c1, L, "2026-12-22")') === ctx.P, "sin apuntar, la semana no se cierra sola");
  check(run('weekToClose(P, "2026-12-20")') === null && run('weekToClose(P, "2026-12-21").n') === 1, "se pregunta al terminar la semana, no antes");
  const man = run('closeWeek(P, c1, L, 0, "2026-12-22", true)');
  check(man.weeks[1].km === ctx.P.weeks[1].km, "seguir sin ajustar no cambia nada");
  ctx.P2 = run('closeWeek(P, c1, L, 0, "2026-12-28")'); ctx.P3 = run('closeWeek(P2, c1, L, 1, "2026-12-28")');
  check(ctx.P3.closed[0].action === "repite" && ctx.P3.closed[1].action === "pausa", "dos semanas sin correr → vuelta suave");
  check(ctx.P3.weeks[2].km < ctx.P2.weeks[1].km && !ctx.P3.weeks[2].sessions.some(s => s.type === "calidad"), "la vuelta suave baja la carga");
}
{ // cerrar tarde: los días pasados de la semana en curso no cambian
  ctx.P = run("generatePlan(c1)"); ctx.L = [{ date: "2026-12-15", status: "skip", planned: null, km: 0, min: 0, feel: null, pain: true, zones: [] }];
  const late = run('closeWeek(P, c1, L, 0, "2026-12-24")');
  check(JSON.stringify(late.weeks[1].sessions.slice(0, 3)) === JSON.stringify(ctx.P.weeks[1].sessions.slice(0, 3)), "cerrar tarde no toca los días pasados");
  check(late.weeks[1].sessions[6].km < ctx.P.weeks[1].sessions[6].km, "cerrar tarde sí baja lo que queda");
}
{ // corregir un registro de una semana cerrada la vuelve a valorar
  const log = [], r = live(run("generatePlan(c1)"), ctx.c1, log, 0, HOW.falta);
  ctx.P = r.plan; ctx.d1 = { status: "done", feel: "plan" };
  ctx.L = log.map((e, i) => (i ? e : run(`makeEntry(P, "${e.date}", d1)`)));
  const f = run(`applyLogChange(P, c1, L, "${log[0].date}", "${r.sunday}")`);
  check(f.closed.length === 1 && f.closed[0].action === "sigue" && f.weeks[1].km === nextKm.plan, "corregir el registro rehace el ajuste");
}

/* ---------- Tirada larga y auditor ---------- */
check(run("longCap(0)") === Infinity && run("longCap(2)") === 3 && run("longCap(4)") === 4.5 && run("longCap(10)") === 11 && run("longCap(19)") === 20.5, "límite sobre la más larga del último mes");
{ // quien corre despacio no pasa del tope de minutos
  for (const [km, max] of [[10, 130], [21.0975, 150], [42.195, 195]]) {
    ctx.cs = baseCfg({ goal: { distKm: km, date: "2027-11-28" }, level: { weeklyKm: 40, longestKm: 16, mark: null, easyPace: 480 }, volume: { unit: "km", value: 60 } });
    const L = run("generatePlan(cs)").weeks.flatMap(w => w.sessions).filter(s => s.type === "larga");
    check(Math.max(...L.map(s => s.min)) <= max + 0.01, `a 8:00/km la larga de ${km} km no pasa de ${max} min`);
  }
}
{ // un plan estropeado a propósito se rechaza, con motivo
  const spoil = [
    ["sesión demasiado larga", p => { p.weeks[5].sessions[6].km = 25; }], ["cantidad imposible", p => { p.weeks[3].sessions[6].km = NaN; }],
    ["día no elegido", p => { Object.assign(p.weeks[2].sessions[0], { type: "suave", title: "Rodaje suave", km: 5, min: 30 }); }],
    ["dos días de calidad", p => { p.weeks[10].sessions.filter(s => s.km).forEach(s => { s.type = "calidad"; }); }],
    ["sin carrera", p => { p.weeks.find(w => w.phase === "carrera").sessions.forEach(s => { if (s.type === "carrera") s.type = "suave"; }); }],
    ["falta una semana", p => { p.weeks.splice(4, 1); }], ["semana sin días", p => { p.weeks[4].sessions.pop(); }], ["sin semanas", p => { p.weeks = []; }]
  ];
  for (const [n, f] of spoil) { ctx.P = JSON.parse(JSON.stringify(run("generatePlan(c1)"))); f(ctx.P); check(run("auditPlan(P, c1).errores.length") > 0, "el auditor rechaza: " + n); }
  ctx.P = run("generatePlan(c1)"); ctx.CL = [{ action: "baja", zones: [] }];
  const eased = run('easeNext(P.weeks, CL, [], "2026-12-20")')[1];
  check(eased.relief && eased.km < ctx.P.weeks[1].km * 0.85 && !eased.sessions.some(s => s.type === "calidad"), "si se rechaza el recálculo tras molestias, la semana siguiente baja igual");
}
{ // tras un mes sin largas, no se vuelve de golpe a la larga prevista
  let p = run("generatePlan(c1)"); const log = [];
  const noLong = s => (s.type === "larga" ? { status: "skip" } : { status: "done", feel: "plan" });
  for (let i = 0; i < 5; i++) p = live(p, ctx.c1, log, i, noLong).plan;
  const l = p.weeks[5].sessions[6].km, ran = Math.max(...log.map(e => e.km));
  check(l <= 10 && l <= Math.max(ran * 1.1, 7.5) + 0.5, `tras un mes sin tiradas largas la siguiente se acorta (${l} km; lo más largo, ${ran})`);
}

/* ---------- Regulador: planes enteros con conductas al azar (deterministas) ---------- */
let seed = 7, simN = 0; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
let sims = 0;
for (const distKm of [5, 10, 21.0975, 42.195]) for (const days of DAYSETS) for (const date of [null, "2027-02-07", "2027-05-30"]) for (const lv of LEVELS) for (const mode of ["azar", "azar", "facil", "falta", "molestias"]) {
  seed = 7 + 7919 * simN;                    // cada simulación, su propio azar: no depende del reparto
  if (simN++ % PARTS !== PART) continue;
  const cfg = baseCfg({ goal: { distKm, date }, days, longDay: days[days.length - 1], level: Object.assign({ mark: null, easyPace: null }, lv), volume: rnd() < 0.3 ? { unit: "min", value: 240 } : { unit: "km", value: 40 }, startDate: "2026-12-16" });
  ctx.cfg = cfg;
  let plan = run("generatePlan(cfg)"); const log = [], errs = [];
  const vTarget = cfg.volume.unit === "km" ? 40 : 240 / 7.5;
  let top = 0;
  for (let i = 0; i < plan.weeks.length - 1 && !errs.length; i++) {
    const keys = Object.keys(HOW), k = mode === "azar" ? keys[Math.floor(rnd() * keys.length)] : mode;
    const past = JSON.stringify(plan.weeks.slice(0, i + 1)), w = plan.weeks[i];
    if (!w.cutback) top = Math.max(top, w.km);
    plan = live(plan, cfg, log, i, HOW[k]).plan;
    if (plan.rejected) errs.push("el auditor rechaza el ajuste: " + plan.rejected[0]);
    const c = plan.closed[i], nx = plan.weeks[i + 1], at = `S${i + 1} ${k}→${c && c.action}: `;
    if (!c || plan.closed.length !== i + 1) { errs.push(at + "no se cierra"); break; }
    if (JSON.stringify(plan.weeks.slice(0, i + 1)) !== past) errs.push(at + "cambia el pasado");
    if (!nx) break;
    const race = nx.sessions.find(s => s.type === "carrera"), own = nx.km - (race ? race.km : 0), floor = days.length * 3 + 1;
    if (nx.sessions.some(s => !Number.isFinite(s.km) || s.km < 0 || (s.km > 0 && !(s.min > 0)))) errs.push(at + "cantidades raras");
    if (own > Math.max(vTarget, days.length * 3) + 3) errs.push(at + `${own} km, por encima de lo pedido`);
    if (nx.sessions.some(s => s.km && s.type !== "carrera" && !days.includes(s.dow))) errs.push(at + "corre un día no elegido");
    if (c.action === "baja" && nx.sessions.some(s => s.type === "calidad")) errs.push(at + "calidad con molestias");
    if (c.action === "baja" && i && own > Math.max(w.km * 0.8 + 1.5, floor)) errs.push(at + `no baja (${w.km} → ${own})`);
    if (c.action === "repite" && i && own > Math.max(top, floor) + 1 + days.length * 0.25) errs.push(at + `sube (${top} → ${own})`);
    if (nx.cutback && (nx.relief || w.relief || (i && plan.weeks[i - 1].relief))) errs.push(at + "descarga encima de una semana reducida");
    if (!w.cutback && i && !w.phase.match(/taper|carrera|recuperacion/) && own > w.km * 1.12 + 3) errs.push(at + `salta (${w.km} → ${own})`);
  }
  if (date && !plan.weeks.some(w => w.sessions.some(s => s.type === "carrera" && s.date === date))) errs.push("se pierde la carrera");
  sims++;
  check(!errs.length, `simulación ${distKm} km · ${date || "sin fecha"} · días ${days.join("")} · ${lv.weeklyKm} km/sem · ${mode}: ${errs.slice(0, 3).join(" · ")}`);
}
check(sims > 300, `se simulan más de 300 planes enteros (${sims})`);

/* ---------- Conexión con Plato ---------- */
if (!PART) {
  run(`var sP = generatePlan({ goal: { distKm: 10, date: null }, startDate: "2026-12-07", days: [1, 3, 6], longDay: 6, level: { weeklyKm: 20, longestKm: 8, mark: null }, volume: { unit: "km", value: 25 }, limits: { zones: [], noHills: false, noIntervals: false, notes: "" }, equipment: {} })`);
  const load = (log, acts, today = "2026-12-15") => JSON.parse(run(`JSON.stringify(suiteLoad({ log: cleanLog(${JSON.stringify(log)}), plan: sP }, ${JSON.stringify(acts)}, "${today}"))`));
  const at = (l, d) => l.find(x => x.fecha === d), id = "a-" + "0".repeat(24) + "-0";
  const done = (date, km, type, more) => Object.assign({ date, status: "done", km, min: km * 6, realKm: true, feel: "plan", planned: { title: "x", type, km, min: 50 }, notes: "rodilla", activityIds: [] }, more);
  const l = load([done("2026-12-13", 9, "larga"), done("2026-12-10", 6, "calidad", { activityIds: [id] }), { date: "2026-12-08", status: "skip" }, done("2026-11-01", 5, "suave")],
    [{ id, localDate: "2026-12-10", distanceM: 6000, caloriesKcal: 480 }, { id: "a-x", localDate: "2026-12-12", distanceM: 5000 }]);
  check(at(l, "2026-12-13").tipo === "tirada_larga" && at(l, "2026-12-13").km === 9 && at(l, "2026-12-13").estado === "realizada", "Plato: la tirada larga hecha");
  check(at(l, "2026-12-10").intensidad === "dura" && at(l, "2026-12-10").kcal === 480 && !at(l, "2026-12-13").kcal, "Plato: series con las kcal del reloj");
  check(at(l, "2026-12-08").tipo === "descanso" && !at(l, "2026-11-01"), "Plato: la no hecha es descanso y lo antiguo no va");
  check(at(l, "2026-12-12").km === 5 && at(l, "2026-12-12").estado === "realizada", "Plato: la importada sin valorar también va");
  const next = l.filter(x => x.estado === "planificada");
  check(next.length === 14 && next.filter(x => x.tipo !== "descanso").length === 6 && next.every(x => x.tipo === "descanso" || x.km > 0), "Plato: dos semanas previstas, con km y descansos");
  check(load([done("2026-12-15", 4, "suave")], []).filter(x => x.fecha === "2026-12-15").length === 1, "Plato: lo hecho hoy no se repite como previsto");
  check(!/rodilla|pain|notes|min"/.test(JSON.stringify(l)), "Plato: sin notas ni molestias");
  const adv = (d, week) => run(`suiteAdvice(sessionOn(sP, "${d}"), suiteReadWeek(${JSON.stringify(week)}), "${d}")`);
  const wk = d => ({ esquema: "plato.semana.v1", datos: [{ fecha: d, pierna_dura: true }, null] });
  check(adv("2026-12-20", wk("2026-12-19")).includes("más despacio"), "Plato: aviso tras pierna dura");
  check(adv("2026-12-20", wk("2026-12-18")) === "" && adv("2026-12-20", null) === "" && adv("2026-12-19", wk("2026-12-18")) === "", "Plato: sin motivo no avisa");
}

/* ---------- Calendario ---------- */
const ics = run('planToICS(p1, c1, "2026-12-20")');
check(ics.startsWith("BEGIN:VCALENDAR\r\n") && ics.endsWith("END:VCALENDAR\r\n"), "el .ics abre y cierra bien");
check(ics.split("\r\n").every(l => Buffer.byteLength(l) <= 75), "líneas del .ics de 75 bytes como mucho");
check(!ics.includes("DTSTART;VALUE=DATE:20261219") && ics.includes("DTSTART;VALUE=DATE:20270530"), "el .ics lleva desde hoy hasta la carrera");
check((ics.match(/BEGIN:VEVENT/g) || []).length === new Set(ics.match(/UID:.*/g)).size, "un UID por sesión");

/* ---------- Resultado ---------- */
function memoryStorage() { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; }
// La importación de archivos, en una sola de las partes
require("./metas.js")({ ctx, run, check, near, baseCfg, PART, PARTS });
(PART ? Promise.resolve() : require("./actividades.js")({ ctx, run, check, near, ROOT })).catch(e => check(false, "importación: " + (e && e.stack || e))).then(() => {
console.log(`Parte ${PART + 1}/${PARTS}: ✓ ${ok} comprobaciones · ✗ ${fails.length} fallos (${cases} planes, ${sims} simulaciones)`);
if (fails.length) { console.log((VERBOSE ? fails : fails.slice(0, 25)).map(f => "  ✗ " + f).join("\n")); process.exit(1); }
});
