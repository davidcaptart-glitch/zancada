# Zancada

App de running: le dices tu objetivo, cuánto quieres correr y qué días puedes, y te da un plan semana a semana.
Se instala en el móvil desde el navegador, funciona sin conexión y no necesita cuenta: tus datos se guardan solo en tu móvil
(usa **Ajustes > Copia de seguridad** de vez en cuando).

Forma parte de una futura suite (Objetivo, Zancada, Dominada, Plato, Táper), pero funciona sola.

## Estado

- **Fase 1 (hecha):** configuración, plan con fases (base, construcción, pico, afinar y carrera, o progresión abierta si no hay fecha), día de calidad, semanas de descarga, zonas por sensación y ritmos VDOT si hay una marca. Copia de seguridad, modo oscuro y uso sin conexión.
- **Fase 2 (hecha):** registro de sesiones (distancia, tiempo, sensación y molestias), ajuste semanal, historial con previsto y hecho, y calendario `.ics`.
- **Fase 3 (en curso):** límite de la tirada larga, revisión automática del plan e importación de actividades desde archivos FIT, GPX y TCX (hecho). Falta la conexión directa con Garmin (Personal API).
- Fase 4: contrato de datos con Plato, Dominada y Objetivo.

El plan inicial está en [docs/propuesta.md](docs/propuesta.md) y el orden actual, en [docs/ZANCADA_ROADMAP.md](docs/ZANCADA_ROADMAP.md).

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
| `js/actividad.js` | Modelo de actividad, lectura de GPX, TCX y FIT, duplicados (sin pantalla: lo prueban los tests) |
| `js/almacen.js` | Actividades guardadas en IndexedDB |
| `js/importar.js` | Abre los archivos y comprimidos |
| `js/config.js` | Configuración por pasos |
| `js/registro.js` | Formulario de registro, cierre de semana e historial |
| `js/connect.js` | Pantallas de importación y de cada actividad |
| `js/ui.js` | Pantallas Hoy, Plan y Ajustes |
| `manifest.webmanifest`, `sw.js`, `icons/` | Para instalarla y usarla sin conexión |
| `vendor/` | Lector de FIT (`fit-file-parser` 7.1.0, MIT), sin modificar |
| `tests/` | Pruebas (`run.js`; la importación, en `actividades.js`) |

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
2. `node tests/run.js`
3. Sube los cambios a GitHub. GitHub Pages publica en `https://<usuario>.github.io/zancada/`.

## Licencias

Incluye utilidades e ideas adaptadas de RunTrack, Stride y Zoned, y el lector `fit-file-parser` (todos MIT): ver [LICENSE-THIRD-PARTY.md](LICENSE-THIRD-PARTY.md).
