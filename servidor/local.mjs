// Buzón en este ordenador, para probar: node servidor/local.mjs [puerto]. Todo se guarda en memoria y se pierde al cerrar.
import { createServer } from 'node:http';
import { atiende } from './buzon.mjs';

export function memoria() {
  const m = new Map();
  return { get: async k => structuredClone(m.get(k)), put: async (k, v) => { m.set(k, structuredClone(v)); }, delete: async k => m.delete(k), list: async ({ prefix }) => new Map([...m].filter(([k]) => k.startsWith(prefix))) };
}
export function servidor(puerto, origenes) {
  const almacen = memoria();
  return createServer(async (q, s) => {
    let t = '';
    for await (const c of q) t += c;
    const r = await atiende(new Request('http://localhost:' + puerto + q.url, { method: q.method, headers: q.headers, body: ['GET', 'HEAD'].includes(q.method) ? undefined : t }), almacen, { origenes });
    s.writeHead(r.status, Object.fromEntries(r.headers)).end(await r.text());
    if (process.env.VER) console.log(q.method, q.url, r.status);
  }).listen(puerto, '127.0.0.1');
}
if (process.argv[1]?.endsWith('local.mjs')) { const p = Number(process.argv[2] ?? 8788); servidor(p, ['http://localhost:8790']); console.log('Buzón en http://localhost:' + p); }
