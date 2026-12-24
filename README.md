# Zancada

App de running: le dices tu objetivo, cuánto quieres correr y qué días puedes, y te da un plan semana a semana.
Se instala en el móvil desde el navegador, funciona sin conexión y no necesita cuenta: tus datos se guardan solo en tu móvil
(usa **Ajustes > Copia de seguridad** de vez en cuando).

Forma parte de una futura suite (Objetivo, Zancada, Dominada, Plato, Táper), pero funciona sola.

## Estado

- **Fase 1 (hecha):** configuración, plan con fases (base, construcción, pico, afinar y carrera, o progresión abierta si no hay fecha), día de calidad, semanas de descarga, zonas por sensación y ritmos VDOT si hay una marca. Copia de seguridad, modo oscuro y uso sin conexión.
- **Fase 2 (hecha):** registro de sesiones (distancia, tiempo, sensación y molestias), ajuste semanal, historial con previsto y hecho, y calendario `.ics`.
- **Versión 4 (hecha):** fecha y etapas para llegar a la distancia, hito de cada semana, fuerza para correr (sola o con Dominada) y carreras, con su semana previa y su recuperación.
- **Fase 3 (en curso):** límite de la tirada larga, revisión automática del plan e importación de actividades desde archivos FIT, GPX y TCX (hecho). Falta la conexión directa con Garmin (Personal API).
- **Conexión con Plato (hecha):** ver abajo.
- **App para el reloj (falta probarla en el reloj real):** [docs/ZANCADA_RELOJ.md](docs/ZANCADA_RELOJ.md). Recibe la sesión de la app y devuelve el resumen por un buzón privado (`servidor/`).

El plan inicial está en [docs/propuesta.md](docs/propuesta.md) y el orden actual, en [docs/ZANCADA_ROADMAP.md](docs/ZANCADA_ROADMAP.md).

## Camino, hitos y carreras

- **Cuándo llegas.** Sin fecha, el plan calcula cuándo estarás listo y termina corriendo la distancia. Si faltas o tienes molestias, esa fecha se retrasa. Con fecha, avisa si vas justo.
- **Etapas.** 3, 5, 10, 15, 21 y 30 km, según de dónde partas, cada una con su semana.
- **Hito de la semana.** Días, tiempo, tirada larga y fuerza, con lo que llevas hecho.
- **Carreras.** En **Plan** se sugiere, mes a mes, qué distancia correr, cuántas veces y un buen fin de semana. Zancada no conoce el calendario real de carreras. Al apuntar una, el plan se adapta:

| Distancia | Días sin correr después | Días sin nada exigente | Separación mínima con tu objetivo |
|---|---|---|---|
| Hasta 6 km | 1 | 3 | 7 días |
| Hasta 12 km | 2 | 6 | 10 días |
| Hasta 25 km | 4 | 13 | 21 días |
| Más | 7 | 21 | 28 días |

  Los cinco días anteriores no hay calidad ni tirada larga, y la víspera se descansa. Tras tu objetivo hay de 1 a 3 semanas de recuperación. Son reglas prudentes propias, no un dato médico. El resultado de una carrera puede actualizar tus ritmos, si tú lo eliges.

## Fuerza

Una o dos sesiones por semana de unos 20 minutos, sin material: cuádriceps, glúteo, isquios, gemelo, sóleo, cadera y abdomen. Hay tres niveles y se sube cada 8 sesiones que no hayan costado demasiado. No caen en la víspera de la tirada larga ni cerca de una carrera, y se quitan los ejercicios de una zona con molestias.

**Con Dominada**, marcas tus días y Zancada añade solo gemelo, sóleo y cadera en ellos.

## Conexión con Plato

Plato coordina la suite: cada app habla solo con él. El formato está en `docs/contrato-suite.md` de Plato.

- **Zancada le manda** (`zancada.carga.v1`) las carreras hechas y previstas, con kilómetros y calorías del reloj si las hay. Ni notas, ni molestias, ni recorridos.
- **Zancada recibe** (`plato.semana.v1`) si ayer hubo pierna fuerte, y avisa si hoy tocan series o tirada larga. Su plan no cambia.
- Funciona sola si las apps están en el mismo navegador. En otro móvil, o en iPhone con las apps instaladas, se usa el archivo de **Ajustes > Plato**.

## Cómo se ajusta el plan

Una semana se cierra sola cuando has apuntado todas sus sesiones. Si termina y falta alguna, la app pregunta. Solo cambian los días que quedan.

| Cómo fue la semana | Qué hace la siguiente |
|---|---|
| Completa y más fácil de lo previsto en la mayoría de las sesiones | Sube algo más de lo previsto (hasta un 10 %), sin pasar del volumen que pediste |
| Completa y como tocaba | Sigue la progresión prevista (alrededor de un 8 %) |
| Faltó una sesión, se quedó a medias (menos del 70 %) o fue más dura | No sube. Lo no hecho no se recupera |
| Molestias | Baja un 25 % y va sin día de calidad. Si se repiten, recomienda consultar a un profesional |
| Dos semanas seguidas sin correr | Baja un 20 % y va sin día de calidad |

**Tirada larga.** Ninguna sesión pasa de un 10 % más que tu carrera más larga del último mes (medio kilómetro más si es de menos de 5 km; hasta 3 km no se limita). Cuenta lo que corriste de verdad: si llevas semanas sin tiradas largas, se vuelve poco a poco. Si se conoce tu ritmo suave, la larga tampoco pasa de 120 minutos (5 km), 130 (10 km), 150 (media) o 195 (maratón).

**Revisión.** Antes de guardar un plan nuevo o un ajuste, `js/auditor.js` comprueba estas reglas. Si algo falla, no se guarda y se queda el anterior.

Con volúmenes muy bajos, la subida mínima es de 1,2 a 1,5 km. Las semanas de descarga y de afinar no suben nunca. Si corriges un registro, su semana se vuelve a valorar.

## Importar actividades

En **Ajustes > Zancada Connect** se importan archivos FIT, GPX y TCX, sueltos o en `.zip` y `.gz`. Se leen en el propio móvil y no se envían a ningún sitio.

- Antes de guardar se ve qué hay en cada archivo. La misma carrera en dos archivos se junta en una; si hay duda, la app pregunta.
- La distancia y el tiempo rellenan el registro del día. La sensación la pones tú, y lo que escribas a mano no se cambia.
- El recorrido (GPS) y el archivo original solo se guardan si lo activas. Nunca van en la copia de seguridad.
- Lo que un archivo no trae queda vacío: no se inventa.

## Qué hay en cada carpeta

| Archivo | Para qué sirve |
|---|---|
| `index.html`, `css/app.css` | La página y los estilos |
| `js/base.js` | Utilidades (fechas, ritmos), estado guardado en el móvil, migraciones y copia de seguridad |
| `js/plan.js` | Validación, ritmos VDOT y generador del plan (sin pantalla: lo prueban los tests) |
| `js/auditor.js` | Revisa un plan antes de guardarlo (sin pantalla: lo prueban los tests) |
| `js/regulador.js` | Valora cada semana, recalcula lo que queda y genera el calendario (sin pantalla: lo prueban los tests) |
| `js/metas.js` | Etapas e hito de la semana (sin pantalla: lo prueban los tests) |
| `js/fuerza.js` | Ejercicios y días de fuerza (sin pantalla: lo prueban los tests) |
| `js/actividad.js` | Modelo de actividad, lectura de GPX, TCX y FIT, duplicados (sin pantalla: lo prueban los tests) |
| `js/almacen.js` | Actividades guardadas en IndexedDB |
| `js/importar.js` | Abre los archivos y comprimidos |
| `js/config.js` | Configuración por pasos |
| `js/registro.js` | Formulario de registro, cierre de semana e historial |
| `js/connect.js` | Pantallas de importación y de cada actividad |
| `js/suite.js` | Conexión con Plato |
| `js/guia.js` | Tarjetas del camino, el hito y la fuerza |
| `js/carreras.js` | Sugerencias, registro y resultado de carreras |
| `js/ui.js` | Pantallas Hoy, Plan y Ajustes |
| `manifest.webmanifest`, `sw.js`, `icons/` | Para instalarla y usarla sin conexión |
| `vendor/` | Lector de FIT (`fit-file-parser` 7.1.0, MIT), sin modificar |
| `android/` | La app de Android: la misma web por dentro, más la voz por los auriculares. En pruebas, ver [docs/ZANCADA_VOZ.md](docs/ZANCADA_VOZ.md) |
| `js/voz.js` | Pantallas de la voz. Solo salen en la app de Android |
| `landing/` | Página de descarga: `https://davidcaptart-glitch.github.io/zancada/landing/` |
| `tests/` | Pruebas (`run.js`; la importación, en `actividades.js`; etapas, carreras y fuerza, en `metas.js`; el reloj, en `reloj.js`, `buzon.mjs` y `circuito.mjs`) |

## Probarla en el ordenador

```
python -m http.server 8790
```

y abre http://localhost:8790.

## Pruebas

```
node tests/run.js
```

Cargan los mismos scripts que `index.html`, sin navegador. Comprueban que no haya nombres repetidos entre scripts, que las versiones de `base.js`, `index.html` y `sw.js` coincidan, y las utilidades y el VDOT (contra las tablas de Daniels). Además generan más de 1.500 planes distintos y verifican las reglas de cada uno: días elegidos, una sola calidad, la larga en su día y nunca más corta que un rodaje, subidas graduales, descargas, taper y carrera en su fecha. También simulan más de 1.400 planes de principio a fin con semanas fáciles, duras, incompletas o con molestias. La importación se prueba con archivos inventados: lectura, archivos dañados, comprimidos, duplicados y copia. Se reparten en 4 procesos para tardar unos segundos. Con `-v` se ve cada plan.

## Publicar una versión nueva

1. Sube el número en tres sitios: `APP_VERSION` en `js/base.js`, todos los `?v=` de `index.html` y `VERSION` y los `?v=` de `sw.js`. Las pruebas avisan si no coinciden.
2. `node android/prepara.js`: compila la app de Android y la deja en `landing/`. Las instaladas se actualizan solas. Necesita la clave de firma, que no está en GitHub.
3. `node tests/run.js`, `node tests/reloj.js`, `node tests/voz.js`, `node tests/buzon.mjs` y `node tests/circuito.mjs`
4. Sube los cambios a GitHub. GitHub Pages publica en `https://<usuario>.github.io/zancada/`.

## Licencias

Incluye utilidades e ideas adaptadas de RunTrack, Stride y Zoned, y el lector `fit-file-parser` (todos MIT): ver [LICENSE-THIRD-PARTY.md](LICENSE-THIRD-PARTY.md).
