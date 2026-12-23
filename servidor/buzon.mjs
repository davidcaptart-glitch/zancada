// Zancada · buzón privado entre la app y el reloj. Uso personal: admite un solo vínculo.
// Guarda la última sesión enviada y los resúmenes que la app aún no ha recogido. Ni recorridos ni notas.
// Lógica pura sobre un almacén { get, put, delete, list({prefix}) }: la usan worker.mjs, local.mjs y tests/buzon.mjs.

const MIN = 60e3, DIA = 864e5;
export const LIMITES = { codigo: 10 * MIN, intentos: 10, pendientes: 5, cuerpo: 8192, sesion: 14 * DIA, resultado: 60 * DIA, resultados: 40 };
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const huella = async t => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)));
const clave = () => hex(crypto.getRandomValues(new Uint8Array(32)));
const num = (v, a, b) => typeof v === 'number' && Number.isFinite(v) && v >= a && v <= b;
const txt = (v, n) => typeof v === 'string' && v.length > 0 && v.length <= n;
class Fallo extends Error { constructor(estado, texto) { super(texto); this.estado = estado; } }

function limpiaSesion(s) {
  const paso = p => Array.isArray(p) && p.length === 7 && txt(p[0], 24) && [0, 1].includes(p[1]) && num(p[2], 1, 2e5) && [0, 1, 2].includes(p[3]) && num(p[6], 1, 5) &&
    (p[3] === 0 || (p[3] === 1 ? num(p[4], 1, 5) && num(p[5], p[4], 5) : num(p[4], 120, 1200) && num(p[5], p[4], 1200)));
  if (!s || s.v !== 1 || !txt(s.id, 40) || !/^\d{4}-\d{2}-\d{2}$/.test(s.fecha) || !txt(s.titulo, 40) || !txt(s.resumen, 40) || !Array.isArray(s.pasos) || !s.pasos.length || s.pasos.length > 40 || !s.pasos.every(paso))
    throw new Fallo(400, 'La sesión no es válida');
  return { v: 1, id: s.id, fecha: s.fecha, titulo: s.titulo, resumen: s.resumen, pasos: s.pasos };
}
function limpiaResultado(r) {
  if (!r || !/^[\w-]{1,40}$/.test(r.id) || !num(r.inicio, 1.6e9, 4.2e9) || !num(r.seg, 1, 4e5)) throw new Fallo(400, 'El resultado no es válido');
  const o = (v, a, b) => (num(v, a, b) ? v : null);
  return { id: r.id, sesion: txt(r.sesion, 40) ? r.sesion : null, inicio: r.inicio, tz: o(r.tz, -840, 840), seg: r.seg, total: o(r.total, 1, 4e5), metros: o(r.metros, 0, 5e5), pulso: o(r.pulso, 30, 250), cumplido: r.cumplido === true };
}

export async function atiende(req, almacen, { origenes, ahora = Date.now() }) {
  const origen = req.headers.get('Origin'), url = new URL(req.url), ruta = url.pathname, m = req.method;
  const cab = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', Vary: 'Origin' };
  if (origen) {
    if (!origenes.includes(origen)) return new Response('{"error":"Origen no permitido"}', { status: 403, headers: cab });
    Object.assign(cab, { 'Access-Control-Allow-Origin': origen, 'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE', 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Max-Age': '86400' });
  }
  if (m === 'OPTIONS') return new Response(null, { status: 204, headers: cab });
  const bien = d => new Response(JSON.stringify(d), { status: 200, headers: cab });
  const cuerpo = async () => {
    const t = await req.text();
    if (t.length > LIMITES.cuerpo) throw new Fallo(413, 'Demasiado grande');
    try { return JSON.parse(t); } catch { throw new Fallo(400, 'No se entiende'); }
  };
  // Quien llama tiene que traer la clave de su lado: la app no puede hacer de reloj ni al revés
  const exige = async (...roles) => {
    const k = (req.headers.get('Authorization') ?? '').match(/^Bearer ([0-9a-f]{64})$/), v = k && await almacen.get('clave:' + await huella(k[1]));
    if (!v || (v.hasta && v.hasta < ahora) || !roles.includes(v.rol)) throw new Fallo(401, 'Sin vincular');
    return v;
  };
  const borraTodo = async () => { for (const k of (await almacen.list({ prefix: '' })).keys()) await almacen.delete(k); };
  try {
    if (m === 'POST' && ruta === '/vincular') {
      if (await almacen.get('vinculo')) throw new Fallo(409, 'Este buzón ya tiene un reloj');
      const cod = await almacen.list({ prefix: 'codigo:' });
      for (const [k, v] of cod) if (v.hasta < ahora) { await almacen.delete(k); await almacen.delete('clave:' + v.reloj); cod.delete(k); }
      if (cod.size >= LIMITES.pendientes) throw new Fallo(429, 'Espera unos minutos');
      let codigo;
      do codigo = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1e6).padStart(6, '0'); while (cod.has('codigo:' + codigo));
      const k = clave(), h = await huella(k), hasta = ahora + LIMITES.codigo;
      await almacen.put('codigo:' + codigo, { reloj: h, hasta });
      await almacen.put('clave:' + h, { rol: 'espera', hasta });
      return bien({ codigo, clave: k });
    }
    const c = ruta.match(/^\/vincular\/(\d{6})$/);
    if (m === 'POST' && c) {
      let i = await almacen.get('intentos');
      if (!i || i.hasta < ahora) i = { n: 0, hasta: ahora + LIMITES.codigo };
      if (i.n >= LIMITES.intentos) throw new Fallo(429, 'Demasiados intentos. Espera 10 minutos');
      const v = await almacen.get('codigo:' + c[1]);
      if (!v || v.hasta < ahora || await almacen.get('vinculo')) {
        await almacen.put('intentos', { n: i.n + 1, hasta: i.hasta });
        throw new Fallo(404, 'Ese código no vale o ha caducado');
      }
      const k = clave();
      await borraTodo();
      await almacen.put('vinculo', { desde: ahora });
      await almacen.put('clave:' + v.reloj, { rol: 'reloj' });
      await almacen.put('clave:' + await huella(k), { rol: 'app' });
      return bien({ clave: k });
    }
    if (m === 'GET' && ruta === '/vinculo') return bien({ listo: (await exige('reloj', 'app', 'espera')).rol !== 'espera' });
    if (m === 'DELETE' && ruta === '/vinculo') { await exige('reloj', 'app'); await borraTodo(); return bien({}); }
    if (m === 'PUT' && ruta === '/sesion') { await exige('app'); await almacen.put('sesion', { hasta: ahora + LIMITES.sesion, datos: limpiaSesion(await cuerpo()) }); return bien({}); }
    if (m === 'GET' && ruta === '/sesion') {
      await exige('reloj');
      const s = await almacen.get('sesion');
      return bien({ sesion: s && s.hasta > ahora ? s.datos : null });
    }
    if (m === 'POST' && ruta === '/resultado') {
      await exige('reloj');
      const r = limpiaResultado(await cuerpo()), k = 'resultado:' + r.id;
      if (!await almacen.get(k) && (await almacen.list({ prefix: 'resultado:' })).size >= LIMITES.resultados) throw new Fallo(429, 'Abre la app para recoger las carreras');
      await almacen.put(k, { hasta: ahora + LIMITES.resultado, datos: r });
      return bien({});
    }
    if (m === 'GET' && ruta === '/resultados') {
      await exige('app');
      const out = [];
      for (const [k, v] of await almacen.list({ prefix: 'resultado:' })) if (v.hasta < ahora) await almacen.delete(k); else out.push(v.datos);
      return bien({ resultados: out });
    }
    if (m === 'POST' && ruta === '/recibidos') {
      await exige('app');
      const { ids } = await cuerpo();
      for (const id of Array.isArray(ids) ? ids.slice(0, 100) : []) await almacen.delete('resultado:' + id);
      return bien({});
    }
    throw new Fallo(404, 'No existe');
  } catch (e) {
    // Sin detalles internos y sin registrar claves ni datos
    return new Response(JSON.stringify({ error: e instanceof Fallo ? e.message : 'Error del buzón' }), { status: e instanceof Fallo ? e.estado : 500, headers: cab });
  }
}
