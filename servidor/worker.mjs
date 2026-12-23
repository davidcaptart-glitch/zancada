// Adaptador para Cloudflare: un solo objeto guarda el buzón, así app y reloj ven siempre lo mismo.
import { atiende } from './buzon.mjs';

export class Buzon {
  constructor(ctx, env) { this.almacen = ctx.storage; this.env = env; }
  fetch(req) { return atiende(req, this.almacen, { origenes: this.env.ORIGENES.split(',') }); }
}
export default { fetch: (req, env) => env.BUZON.get(env.BUZON.idFromName('unico')).fetch(req) };
