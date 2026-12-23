// El camino entero sin red ni reloj: node tests/circuito.mjs
// Sesiones de muchos planes → pasos → buzón → motor del reloj → resumen → buzón → actividad en la app.
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { atiende } from '../servidor/buzon.mjs';
import { memoria } from '../servidor/local.mjs';
const G = createRequire(import.meta.url)('./motor.js'), raiz = new URL('../', import.meta.url);

let ok = 0; const mal = new Map(), es = (a, b, q) => { JSON.stringify(a) === JSON.stringify(b) ? ok++ : mal.has(q) || mal.set(q, `sale ${JSON.stringify(a)}, se esperaba ${JSON.stringify(b)}`); };
const kv = new Map(), localStorage = { getItem: k => kv.get(k) ?? null, setItem: (k, v) => kv.set(k, String(v)), removeItem: k => kv.delete(k) };
const almacen = memoria(), W = 'https://web.test', red = (m, ruta, clave, cuerpo, o) => atiende(new Request('http://b.test' + ruta, { method: m, headers: { ...(clave ? { Authorization: 'Bearer ' + clave } : {}), ...(o ? { Origin: o } : {}) }, body: cuerpo ? JSON.stringify(cuerpo) : undefined }), almacen, { origenes: [W] });
const c = vm.createContext({ console, localStorage, crypto, TextEncoder, AbortSignal, ZANCADA_HOY: '2026-12-23', location: { hostname: 'localhost' }, fetch: (u, o) => red(o.method, new URL(u).pathname, o.headers.Authorization?.slice(7), o.body && JSON.parse(o.body), W) });
for (const [, f] of readFileSync(new URL('index.html', raiz), 'utf8').matchAll(/<script src="(js\/[^"?]+)/g)) vm.runInContext(readFileSync(new URL(f, raiz), 'utf8'), c, { filename: f });
const run = s => vm.runInContext(s, c);
kv.set('zancada-buzon', 'http://b.test');

/* ---------- Vincular ---------- */
const { codigo, clave: reloj } = await (await red('POST', '/vincular')).json();
const app = run(`watchCall('POST', '/vincular/${codigo}')`); run('setWatchLink')({ clave: (await app).clave });

/* ---------- Todas las sesiones de muchos planes ---------- */
const ZONAS = [95, 114, 133, 152, 171, 190], [opciones, crea, envia, sobre] = ['watchOptions', 'generatePlan', 'watchCall', 'watchPayload'].map(run);
// Corre como pide cada paso; devuelve los avisos de zona o de ritmo, que deberían ser cero
function corre(pasos) {
  const m = new G.Motor(G.pasosDe(JSON.parse(JSON.stringify(pasos))), ZONAS); let avisos = 0;
  while (!m.acabada && m.t < 40000) {
    const p = m.paso(), v = p.objetivo === G.POR_RITMO ? 2000 / (p.a + p.b) : 2.6, h = p.objetivo === G.POR_PULSO ? (ZONAS[p.a - 1] + ZONAS[p.b]) / 2 : 140;
    if ([G.PASADO, G.CORTO].includes(m.avanza(m.t + 1, m.d + v, h))) avisos++;
  }
  return { m, avisos };
}
const vistos = new Map(); let sesiones = 0, conCambios = 0, muestra;
for (const km of [5, 10, 21.0975, 42.195]) for (const date of [null, '2027-05-30']) for (const days of [[1, 6], [1, 3, 6], [0, 2, 4, 6]]) for (const mark of [null, { distKm: 10, sec: 3000 }]) for (const noHills of [false, true]) {
  const cfg = { goal: { distKm: km, date }, level: { weeklyKm: 25, longestKm: 10, mark, easyPace: null }, volume: { unit: 'km', value: 50 }, days, longDay: 6, limits: { zones: [], noHills, noIntervals: false, notes: '' }, equipment: { watch: true, hr: true, track: false, treadmill: false }, startDate: '2026-12-23', races: [] };
  const plan = crea(cfg);
  for (const w of plan.weeks) for (const s of w.sessions) if (s.km) for (const meta of ['auto', 'pulso', 'ritmo']) {
    const o = opciones(s, plan, cfg, [], meta), id = s.type + '|' + s.detail; sesiones++;
    es(!!o[o.best], true, 'hay propuesta: ' + id);
    if (s.type === 'calidad' || s.zone === 'rectas') es([o.best, !!o.cambios], ['cambios', true], 'se entiende: ' + id);
    if (s.type === 'larga') es(o.cambios, null, 'la larga va seguida');
    for (const k of ['lineal', 'cambios']) if (o[k]) {
      const clave = JSON.stringify(o[k]); if (vistos.has(clave)) continue; vistos.set(clave, 1); if (k === 'cambios') conCambios++;
      const { m, avisos } = corre(o[k]);
      es([m.acabada, m.saltado, avisos], [true, false, 0], 'el reloj la termina sin avisos falsos: ' + id);
      if (k === 'lineal' || s.type === 'suave') es(Math.abs(m.d - s.km * 1000) < s.km * 150, true, 'los mismos kilómetros: ' + id + ' ' + k + ' ' + s.km + ' → ' + Math.round(m.d));
      es((await red('PUT', '/sesion', run('watchLink()').clave, sobre(s, o[k], k), W)).status, 200, 'el buzón la acepta: ' + id);
      if (s.type === 'calidad' && k === 'cambios') muestra ??= { s, pasos: o[k] };
    }
  }
}

/* ---------- Cuándo no se proponen cambios ---------- */
const base = { goal: { distKm: 10, date: null }, level: { weeklyKm: 25, longestKm: 10, mark: null, easyPace: null }, volume: { unit: 'km', value: 40 }, days: [1, 6], longDay: 6, limits: { zones: [], noHills: false, noIntervals: false, notes: '' }, equipment: {}, startDate: '2026-12-23', races: [] };
const pl = crea(base), facil = pl.weeks.filter(w => !w.cutback && !w.race).flatMap(w => w.sessions).find(s => s.type === 'suave' && s.zone !== 'rectas' && s.km >= 4 && opciones(s, pl, base, [], 'auto').cambios);
es(!!facil, true, 'algún rodaje admite cambios');
if (facil) {
  es(opciones(facil, pl, base, [], 'auto').best, 'lineal', 'y aun así se propone lineal');
  es(opciones(facil, pl, base, [{ date: facil.date, pain: true }], 'auto').cambios, null, 'con molestias no');
  es(opciones(facil, pl, { ...base, limits: { ...base.limits, noIntervals: true } }, [], 'auto').cambios, null, 'con limitaciones no');
}

/* ---------- Ida y vuelta ---------- */
await envia('PUT', '/sesion', sobre(muestra.s, muestra.pasos, 'cambios'));
const llega = (await (await red('GET', '/sesion', reloj)).json()).sesion, { m } = corre(llega.pasos);
es(llega.pasos, muestra.pasos, 'al reloj llega lo que se preparó');
const inicio = Date.parse('2026-12-23T18:00:00Z') / 1000;
es((await red('POST', '/resultado', reloj, { id: String(inicio), sesion: llega.id, inicio, tz: 60, seg: m.t, total: m.t + 30, metros: Math.round(m.d), pulso: 151, cumplido: true })).status, 200, 'el reloj devuelve el resumen');
const [r] = (await envia('GET', '/resultados')).resultados, a = await run('watchActivity')(r);
es([a.localDate, a.timerS, a.distanceM, a.avgHrBpm, a.sources[0].format], ['2026-12-23', m.t, Math.round(m.d), 151, 'reloj'], 'llega a la app como actividad');
es(run('cleanActivities')([a]).length, 1, 'y cabe en la copia de seguridad');
es((await run('watchActivity')(r)).id, a.id, 'si llega dos veces es la misma');
es(await run('watchActivity')({ ...r, seg: 20 }), null, 'demasiado corta, fuera');
es(await run('watchActivity')({ id: 'x' }), null, 'lo que no se entiende, fuera');
{ // si después se importa el archivo de Garmin, se juntan y manda el archivo
  c.fit = run('newActivity')(run('makeSource')({ format: 'fit', sha: 'f'.repeat(64), data: { ...a.sources[0].data, distanceM: a.distanceM + 12, startUtc: new Date(inicio * 1000 + 2000).toISOString() } }));
  c.rel = a; const d = run('findDuplicate(fit, [rel])');
  es([d.kind, run('mergeActivities(rel, fit)').distanceM], ['misma', a.distanceM + 12], 'el FIT de la misma carrera no la duplica');
}
es(run('exportPayload')([]).clave === undefined && !JSON.stringify(run('exportPayload')([])).includes(run('watchLink()').clave), true, 'la clave no va en la copia');

console.log(`Circuito: ✓ ${ok} comprobaciones · ✗ ${mal.size} fallos (${sesiones} sesiones, ${vistos.size} distintas, ${conCambios} con cambios)`);
[...mal].slice(0, 20).forEach(x => console.log(' ✗ ' + x.join(': '))); process.exit(mal.size ? 1 : 0);
