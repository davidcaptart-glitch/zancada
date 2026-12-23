# Zancada · propuesta antes de programar

Fecha: 15/12/2026. Estado: **aprobada**. Fases 1 y 2 implementadas (ver README).

## 1. Lo que he analizado

### RunTrack (Bakar404/RunTrack, MIT, © 2026 Ahmed Abdelsalam)
- Web estática sin build: `index.html` (351 líneas), `styles.css` (2.211) y **un único `script.js` de 3.755 líneas**.
- Datos en `localStorage` (espacio `rt_guest_*`), con cuentas opcionales en Firebase.
- Genera el plan una sola vez, al crearlo (`generatePlanWeeks`): rodajes suaves + tirada larga, semana de descarga cada 4, taper de 1 a 3 semanas y semana de carrera.
- **No tiene día de calidad ni fases** (base, construcción, pico). Tampoco ajusta el plan con lo que registras: solo ofrece repartir los km de rodajes perdidos, que es justo la «deuda» que no queremos.
- Va en **millas** y en inglés. **No es PWA** (no tiene manifest ni service worker) y carga Chart.js y Firebase desde CDN, así que sin conexión no funciona entero.
- Tiene módulos opcionales bien resueltos: Fitbit (OAuth PKCE), Whoop (con un proxy que aloja el propio usuario) y planificador IA con clave propia. Las claves se quedan en el navegador y nunca se sincronizan.
- Tiene exportación e importación JSON con saneado de datos y exportación `.ics` al calendario.

### Táper (C:\Proyectos\Taper, v122)
- PWA en GitHub Pages: `manifest.webmanifest`, `sw.js` con caché versionada (VERSION = `?v=` = `APP_VERSION`) y ~25 scripts clásicos en `js/` (uno por pantalla o tema, con nombres globales).
- Todo el estado vive en un objeto `S` guardado en `localStorage["taper-v2"]`, con migración desde v1, una copia de seguridad en el propio móvil y exportación/importación JSON (`{app:"taper", estado}`).
- Pruebas con Node, sin navegador (`node tests/run.js`): cargan los mismos scripts que `index.html`, comprueban que no haya globales duplicados y simulan un mes de uso real.
- Hay un servidor propio en Cloudflare Worker (`avisos/`) para push y para compartir datos, con token por móvil y orígenes permitidos.
- Táper ya conoce el deporte del usuario (`SPORTS`, `ENDURANCE`, objetivo `musculo`). Eso es un punto natural para la futura interconexión.

### Garmin Personal API (lo que se sabe hoy)
> Corregido el 23/12/2026: no admite llamadas desde el navegador y hará falta un servidor propio, que guardará la clave. Lo vigente está en [ZANCADA_CONNECT.md](ZANCADA_CONNECT.md).

- La clave la crea el usuario en Garmin Connect web (Ajustes > Personal API), se muestra **una sola vez** y caduca a los 30, 90 o 180 días, o al año.
- La clave **se cambia por un token** que dura 24 h. Con ese token se leen actividades, sueño, HRV, Body Battery, peso y resúmenes diarios. Es solo lectura.
- El VO2max no está claro: una fuente dice que sí lo da y otra que no, y que habría que sacarlo de los archivos FIT. Lo comprobaremos con tu cuenta.
- Uso estrictamente personal: la clave no se puede ceder a terceros. Para clientes haría falta Garmin Business (ya lo indicas en las directrices).
- **Riesgo técnico:** ninguna fuente dice que se pueda llamar desde un navegador (CORS). Todos los clientes documentados son programas locales o de servidor. Hay que probarlo antes de decidir el diseño (ver fase 3).
- Las rutas exactas solo las he visto en guías de terceros. Antes de programar ese módulo hay que contrastarlas con la documentación oficial (developer.garmin.com/gc-developer-program/personal).

## 2. Qué se reutiliza y qué se reescribe

| Pieza | Decisión | Por qué |
|---|---|---|
| Arquitectura PWA de Táper (manifest, sw versionado, `S` + migraciones, copia y exportación, pruebas con Node, GitHub Pages) | **Se reutiliza el patrón** (se copia y se adapta) | Ya está probado en tu móvil y mantener la suite será más fácil si todas las apps se parecen. |
| Utilidades de RunTrack: fechas, ritmo y tiempo, `.ics`, saneado de importación | **Se reutilizan** pasando a km y español, con aviso MIT en `LICENSE-THIRD-PARTY` y en la cabecera de cada archivo | Son correctas y ahorran trabajo. |
| Generador de plan de RunTrack | **Se reescribe** tomando su idea (descarga cada 4 semanas, taper según la duración) | Le faltan el día de calidad, las fases, el modo sin fecha y el regulador. |
| Ajuste por sesión perdida de RunTrack | **Se descarta** | Acumula deuda, y las directrices dicen lo contrario. |
| Firebase, IA, Fitbit y Whoop de RunTrack | **Fuera** | Sin cuenta, la API de Fitbit cierra en octubre de 2026 y Whoop no se pide. Del módulo de dispositivos solo se toma el patrón: clave en el móvil, nunca en la copia. |
| Chart.js por CDN y Google Fonts | **Se sustituyen** por gráficos SVG propios y fuentes alojadas en la app | Así funciona sin conexión. |
| Interfaz de RunTrack | **Se rehace** con el estilo de Táper (pestañas abajo, «Hoy» primero) | Coherencia de la suite. |
| Ritmos | **Nuevo**: zonas por sensación (RPE / hablar), ritmos VDOT si hay una marca reciente y FC si hay datos | M42 usa VDOT. Las fórmulas de Daniels son públicas, así que no se copia código. |

## 3. Diseño en breve

**Configuración (nunca precargada):** objetivo (5K, 10K, 21K, 42K u otra distancia, con fecha opcional), nivel actual (km/semana recientes, tirada más larga, marca reciente opcional o «empiezo de cero»), km o minutos por semana que quieres correr, días disponibles, día de tirada larga, limitaciones o lesiones (zonas, y si evitar cuestas o series) y equipamiento (reloj, banda de FC, cinta).

**Semana tipo:** rodajes suaves + 1 día de calidad (desde la fase de construcción; en base son técnica y progresivos cortos) + tirada larga + descanso. Hay una descarga cada 3 o 4 semanas.

**Regulador.** Se aplica al cerrar cada semana y solo cambia **la semana siguiente y las posteriores**, nunca lo ya hecho:
- La semana se vio fácil y completa → sube la carga (como mucho, +8–10 % de volumen).
- La semana fue «en plan» → sigue la progresión prevista.
- Hubo una sesión dura o saltada → se repite la carga de esa semana. **Lo no hecho no se recupera.**
- Hay molestias → baja la carga (−20–30 %), se quita la calidad y aparece el aviso de la lesión anotada. Si se repiten, se recomienda consultar a un profesional.
- Con fecha, las fases se recolocan hacia atrás desde la carrera (base → construcción → pico → taper). Sin fecha, la progresión es abierta hasta cubrir la distancia objetivo y luego hay mantenimiento.
- Los datos de Garmin, si los hay (HRV bajo, mal sueño, Body Battery), **solo matizan** la sesión del día («hoy mejor suave»). No cambian el plan por sí solos.

**Datos:** `localStorage["zancada-v1"]`, con el mismo patrón que Táper. La clave de Garmin va **aparte**, en IndexedDB y cifrada con WebCrypto (clave no extraíble). **Nunca va en la copia, en la exportación, en URLs ni en el repositorio.** Si borras los datos del navegador hay que volver a pegarla.

## 4. Plan por fases (cada una se puede usar sola)

**Fase 1 · Plan semana a semana (offline, sin cuenta).** Esqueleto PWA instalable, bienvenida y configuración, generador de plan con fases y día de calidad, pantallas Hoy / Plan / Ajustes, copia y exportación JSON, pruebas con Node y publicación en GitHub Pages (`/zancada/`).
→ Criterios: «configuro objetivo, días y tirada larga, y veo mi plan»; «funciona sin conexión y sin cuenta».

**Fase 2 · Registro y regulador.** Registro de sesiones (distancia, tiempo, ritmo calculado, sensación fácil / en plan / duro, molestias), cierre semanal con recálculo y explicación de por qué cambia, zonas por sensación y ritmos VDOT, historial con gráfico de km planificados frente a reales, e `.ics`. Las pruebas simulan semanas con todas las sensaciones posibles.
→ Criterio: «registro una sesión con sensación y la semana siguiente se ajusta sola».

**Fase 3 · Garmin (opcional).**
1. *Prueba previa (medio día):* con tu clave, desde la app en `localhost`, comprobar si Garmin permite llamadas desde el navegador (CORS) y qué endpoints responden (también el VO2max).
2. Si lo permite: la app llama directamente desde el móvil y no hay servidor.
3. Si no lo permite: un **Worker propio de Cloudflare** (como el de avisos de Táper) que solo reenvía la petición. La clave va del móvil al Worker en cada llamada y **no se guarda** allí. Es tu servidor, no un tercero. Esto lo decidirías tú con el resultado de la prueba.
4. Las actividades de carrera importadas se casan con la sesión del día y alimentan el regulador. Además se puede importar un archivo FIT, GPX o TCX a mano, para quien no tenga clave.
→ Criterio: «conecto mi Garmin… sin Garmin la app sigue funcionando».

**Fase 4 · Contrato de la suite.** `docs/contrato-suite.md` con un esquema JSON versionado (`suite/v1`) que da km o minutos por día, el tipo de día (duro / suave / tirada larga / descanso) y la semana prevista y la real. Zancada lo publica en `localStorage["suite.v1.zancada"]`: todas tus apps cuelgan de `davidcaptart-glitch.github.io`, así que **comparten origen** y pueden leerlo sin servidor. Hay que ir con cuidado en iPhone, que guarda por separado los datos de cada app instalada. Por eso habrá también exportación «Compartir con Plato / Dominada» en archivo. Solo se documenta y se publica el resumen. No se construye ninguna otra app.
→ Criterio: «contrato de datos documentado».

## 5. Lo que necesito que decidas
1. **Aprobación del plan** (o cambios).
2. **Repo:** `davidcaptart-glitch/zancada` nuevo en GitHub Pages. Copiaría las piezas de RunTrack con su aviso MIT; no haría fork, porque se reescribe casi todo.
3. **Estilo:** de la familia de Táper (misma tipografía y estructura) con otro color propio, o una identidad distinta.

Fuentes Garmin: [Kelvinism](https://www.kelvinism.com/2026/11/garmin-personal-api.html), [WatchFaceKit](https://watchfacekit.com/guides/garmin-personal-api/), [garmin-papi-mcp](https://github.com/zigmund/garmin-papi-mcp), [AppsForStrava](https://appsforstrava.com/blog/garmin-connect-developer-program-personal-api-key).
