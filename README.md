# Zancada

App de running: le dices tu objetivo, cuánto quieres correr y qué días puedes, y te da un plan semana a semana.
Se instala en el móvil desde el navegador, funciona sin conexión y no necesita cuenta: tus datos se guardan solo en tu móvil
(usa **Ajustes > Copia de seguridad** de vez en cuando).

Forma parte de una futura suite (Objetivo, Zancada, Dominada, Plato, Táper), pero funciona sola.

## Estado

- **Fase 1 (hecha):** configuración, plan con fases (base, construcción, pico, afinar y carrera, o progresión abierta si no hay fecha), día de calidad, semanas de descarga, zonas por sensación y ritmos VDOT si hay una marca. Copia de seguridad, modo oscuro y uso sin conexión.
- **Fase 2 (hecha):** registro de sesiones (distancia, tiempo, sensación y molestias), ajuste semanal, historial con previsto y hecho, y calendario `.ics`.
- Fase 3: Garmin opcional (Personal API).
- Fase 4: contrato de datos con Plato, Dominada y Objetivo.

El plan completo está en [docs/propuesta.md](docs/propuesta.md).

## Cómo se ajusta el plan

Una semana se cierra sola cuando has apuntado todas sus sesiones. Si termina y falta alguna, la app pregunta. Solo cambian los días que quedan.

| Cómo fue la semana | Qué hace la siguiente |
|---|---|
| Completa y más fácil de lo previsto en la mayoría de las sesiones | Sube algo más de lo previsto (hasta un 10 %), sin pasar del volumen que pediste |
| Completa y como tocaba | Sigue la progresión prevista (alrededor de un 8 %) |
| Faltó una sesión, se quedó a medias (menos del 70 %) o fue más dura | No sube. Lo no hecho no se recupera |
| Molestias | Baja un 25 % y va sin día de calidad. Si se repiten, recomienda consultar a un profesional |
| Dos semanas seguidas sin correr | Baja un 20 % y va sin día de calidad |

Con volúmenes muy bajos, la subida mínima es de 1,2 a 1,5 km. Las semanas de descarga y de afinar no suben nunca. Si corriges un registro, su semana se vuelve a valorar.

## Qué hay en cada carpeta

| Archivo | Para qué sirve |
|---|---|
| `index.html`, `css/app.css` | La página y los estilos |
| `js/base.js` | Utilidades (fechas, ritmos), estado guardado en el móvil, migraciones y copia de seguridad |
| `js/plan.js` | Validación, ritmos VDOT y generador del plan (sin pantalla: lo prueban los tests) |
| `js/regulador.js` | Valora cada semana, recalcula lo que queda y genera el calendario (sin pantalla: lo prueban los tests) |
| `js/config.js` | Configuración por pasos |
| `js/registro.js` | Formulario de registro, cierre de semana e historial |
| `js/ui.js` | Pantallas Hoy, Plan y Ajustes |
| `manifest.webmanifest`, `sw.js`, `icons/` | Para instalarla y usarla sin conexión |
| `tests/run.js` | Pruebas |

## Probarla en el ordenador

```
python -m http.server 8790
```

y abre http://localhost:8790.

## Pruebas

```
node tests/run.js
```

Cargan los mismos scripts que `index.html`, sin navegador. Comprueban que no haya nombres repetidos entre scripts, que las versiones de `base.js`, `index.html` y `sw.js` coincidan, y las utilidades y el VDOT (contra las tablas de Daniels). Además generan más de 1.500 planes distintos y verifican las reglas de cada uno: días elegidos, una sola calidad, la larga en su día y nunca más corta que un rodaje, subidas graduales, descargas, taper y carrera en su fecha. También simulan más de 1.400 planes de principio a fin con semanas fáciles, duras, incompletas o con molestias. Se reparten en 4 procesos para tardar unos segundos. Con `-v` se ve cada plan.

## Publicar una versión nueva

1. Sube el número en tres sitios: `APP_VERSION` en `js/base.js`, todos los `?v=` de `index.html` y `VERSION` y los `?v=` de `sw.js`. Las pruebas avisan si no coinciden.
2. `node tests/run.js`
3. Sube los cambios a GitHub. GitHub Pages publica en `https://<usuario>.github.io/zancada/`.

## Licencias

Incluye utilidades e ideas adaptadas de RunTrack (MIT): ver [LICENSE-THIRD-PARTY.md](LICENSE-THIRD-PARTY.md).
