// Prueba el buzón privado sin red: node tests/buzon.mjs
import { atiende, LIMITES } from '../servidor/buzon.mjs';
import { memoria } from '../servidor/local.mjs';

let ok = 0; const mal = [], es = (a, b, q) => { JSON.stringify(a) === JSON.stringify(b) ? ok++ : mal.push(`${q}: sale ${JSON.stringify(a)}, se esperaba ${JSON.stringify(b)}`); };
const APP = 'https://davidcaptart-glitch.github.io';
let al = memoria(), t = 1.8e12;
const pide = async (m, ruta, clave, cuerpo, origen) => {
  const r = await atiende(new Request('https://x.test' + ruta, { method: m, headers: { ...(clave ? { Authorization: 'Bearer ' + clave } : {}), ...(origen ? { Origin: origen } : {}) }, body: cuerpo ? JSON.stringify(cuerpo) : undefined }), al, { origenes: [APP], ahora: t });
  return { n: r.status, c: r.headers.get('Access-Control-Allow-Origin'), d: r.status === 204 ? null : await r.json() };
};
const S = { v: 1, id: 's1', fecha: '2026-12-23', titulo: 'Umbral', resumen: '8 km', pasos: [['Calentar', 0, 900, 1, 2, 2, 2], ['Serie 1/2', 1, 1000, 2, 300, 320, 4]] };
const R = { id: 'r1', sesion: 's1', inicio: 1.8e9, tz: 60, seg: 1800, total: 1900, metros: 5000, pulso: 148, cumplido: true };

const v = (await pide('POST', '/vincular')).d;
es([v.codigo.length, v.clave.length], [6, 64], 'código y clave');
es((await pide('GET', '/vinculo', v.clave)).d, { listo: false }, 'aún sin vincular');
es((await pide('GET', '/sesion', v.clave)).n, 401, 'sin confirmar no se lee nada');
const otro = v.codigo === '000000' ? '000001' : '000000';
es((await pide('POST', '/vincular/' + otro, null, null, APP)).n, 404, 'código equivocado');
const a = (await pide('POST', '/vincular/' + v.codigo, null, null, APP)).d.clave;
es((await pide('GET', '/vinculo', v.clave)).d, { listo: true }, 'vinculado');
es([(await pide('POST', '/vincular/' + v.codigo)).n, (await pide('POST', '/vincular')).n], [404, 409], 'el código sirve una vez y no hay segundo vínculo');
es([...(await al.list({ prefix: '' })).keys()].some(k => k.includes(a) || k.includes(v.clave)), false, 'las claves no se guardan tal cual');
es((await pide('GET', '/sesion', v.clave)).d, { sesion: null }, 'sin sesión');
es((await pide('PUT', '/sesion', a, S, APP)).n, 200, 'la app envía');
es((await pide('GET', '/sesion', v.clave)).d.sesion, S, 'el reloj recibe lo mismo');
es([(await pide('PUT', '/sesion', v.clave, S)).n, (await pide('GET', '/sesion', a)).n, (await pide('GET', '/resultados', v.clave)).n, (await pide('GET', '/sesion', 'f'.repeat(64))).n, (await pide('GET', '/sesion')).n], [401, 401, 401, 401, 401], 'cada clave solo hace lo suyo');
for (const [q, x] of [['sin pasos', { pasos: [] }], ['zona 9', { pasos: [['a', 0, 60, 1, 9, 9, 2]] }], ['ritmo al revés', { pasos: [['a', 0, 60, 2, 400, 300, 2]] }], ['fecha', { fecha: 'hoy' }]]) es((await pide('PUT', '/sesion', a, { ...S, ...x })).n, 400, 'rechaza ' + q);
es((await pide('PUT', '/sesion', a, { ...S, titulo: 'x'.repeat(9000) })).n, 413, 'rechaza lo enorme');
es((await pide('POST', '/resultado', v.clave, R)).n, 200, 'el reloj envía el resultado');
await pide('POST', '/resultado', v.clave, R);
es((await pide('GET', '/resultados', a)).d.resultados, [R], 'repetir el envío no lo duplica');
es((await pide('POST', '/resultado', v.clave, { ...R, id: 'r2', metros: null, pulso: null, gps: [1, 2] })).n, 200, 'sin distancia ni pulso');
es((await pide('GET', '/resultados', a)).d.resultados[1], { ...R, id: 'r2', metros: null, pulso: null }, 'lo que no se espera no se guarda');
es((await pide('POST', '/resultado', v.clave, { ...R, id: '../x' })).n, 400, 'id raro');
await pide('POST', '/recibidos', a, { ids: ['r1'] });
es((await pide('GET', '/resultados', a)).d.resultados.map(r => r.id), ['r2'], 'lo recogido se borra');
t += LIMITES.resultado + 1;
es([(await pide('GET', '/resultados', a)).d.resultados, (await pide('GET', '/sesion', v.clave)).d.sesion], [[], null], 'lo viejo caduca');
es([(await pide('GET', '/resultados', a, null, APP)).c, (await pide('GET', '/resultados', a, null, 'https://otra.test')).n, (await pide('OPTIONS', '/sesion', null, null, APP)).n], [APP, 403, 204], 'solo la web de Zancada');
es([(await pide('DELETE', '/vinculo', a)).n, (await al.list({ prefix: '' })).size, (await pide('GET', '/sesion', v.clave)).n], [200, 0, 401], 'desvincular lo borra todo');
// Fuerza bruta y caducidad
const w = (await pide('POST', '/vincular')).d, falso = w.codigo === '111111' ? '222222' : '111111';
let ult; for (let i = 0; i <= LIMITES.intentos; i++) ult = (await pide('POST', '/vincular/' + falso)).n;
es([ult, (await pide('POST', '/vincular/' + w.codigo)).n], [429, 429], 'corta los intentos');
t += LIMITES.codigo + 1;
es([(await pide('POST', '/vincular/' + w.codigo)).n, (await pide('GET', '/vinculo', w.clave)).n], [404, 401], 'el código caduca');
for (let i = 0; i < LIMITES.pendientes; i++) await pide('POST', '/vincular');
es((await pide('POST', '/vincular')).n, 429, 'no se acumulan códigos');

console.log(`Buzón: ✓ ${ok} comprobaciones · ✗ ${mal.length} fallos`); mal.forEach(x => console.log(' ✗ ' + x)); process.exit(mal.length ? 1 : 0);
