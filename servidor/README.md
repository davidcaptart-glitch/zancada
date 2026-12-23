# Buzón entre la app y el reloj

Pequeño servidor privado, para un solo reloj y un solo móvil. Publicado en Cloudflare (`zancada-buzon`) el 23/12/2026. Para actualizarlo: `npx wrangler deploy -c servidor/wrangler.toml`.

- **Guarda** la última sesión enviada (14 días) y los resúmenes que la app aún no ha recogido (60 días): hora, tiempo, distancia, pulso medio y si se cumplió. Ni recorridos, ni notas, ni nombre. Al recogerlos, se borran.
- **Vincular:** el reloj enseña un código de 6 números que dura 10 minutos y sirve una vez. A los 10 fallos se corta 10 minutos. Después no admite otro reloj hasta desvincular.
- **Claves:** app y reloj tienen cada uno la suya y solo pueden hacer su parte. El servidor guarda su huella, no la clave, y no escribe nada en registros. Los datos no van cifrados aparte: los protege el cifrado de Cloudflare.
- **Desvincular** desde la app lo borra todo. Si se pierden las dos claves (por ejemplo, borrando los datos del navegador), se desvincula vaciando el buzón en Cloudflare.

`buzon.mjs` es la lógica, `worker.mjs` la adapta a Cloudflare y `local.mjs` la abre en este ordenador. Pruebas: `node tests/buzon.mjs`. El adaptador se ha probado con el motor local de Cloudflare (`wrangler dev`).
