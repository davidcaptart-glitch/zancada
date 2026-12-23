# Zancada · Auditoría técnica

Fecha: 23/12/2026. Versión auditada: `APP_VERSION = 2`, commit `cb30d22`.
Base: lectura completa del código, ejecución de `node tests/run.js` y uso real en el navegador. Lo que no se ha comprobado se dice.

> **Actualización del mismo día:** la versión 3 (sin publicar) resuelve los riesgos 1, 2 y 4 y el 12, añade la importación de archivos y un validador del plan. El resto de este documento describe la versión 2.

## 1. Resumen

Zancada es una **web estática instalable (PWA), sin servidor, sin cuentas y sin dependencias**. Tiene un generador de planes sólido y un regulador semanal que funciona. **No tiene** backend, base de datos, autenticación, conectores, análisis de actividades, modelo de carga ni IA.

Tres hechos condicionan todo lo que venga después:

1. **No hay servidor.** Todo lo que exija un secreto (Strava) o reciba avisos (webhooks) necesita uno nuevo.
2. **Se registra el resumen de una sesión, no la actividad.** No hay parciales, pulso, altitud ni GPS. Sin esos datos no puede haber analítica real.
3. **Solo cabe una sesión por día.** Al importar actividades eso se queda corto.

## 2. Estructura y stack

| Elemento | Qué hay | Dónde |
|---|---|---|
| Frontend | HTML, CSS y JavaScript clásico, sin framework ni compilación. Funciones globales | `index.html`, `css/app.css`, `js/` |
| Utilidades y estado | Fechas, tiempos, estado `S`, saneado del registro, copia | `js/base.js` |
| Motor de plan | Funciones puras, sin pantalla | `js/plan.js` |
| Regulador y calendario | Funciones puras, sin pantalla | `js/regulador.js` |
| Pantallas | Asistente, registro e historial, Hoy, Plan y Ajustes | `js/config.js`, `js/registro.js`, `js/ui.js` |
| Sin conexión | Caché versionada | `sw.js`, `manifest.webmanifest` |
| Tests | Node, sin librerías | `tests/run.js` |
| Publicación | GitHub Pages desde `main`: **subir a `main` es desplegar** | README, «Publicar una versión nueva» |
| Backend, base de datos, API, tareas asíncronas | **No existen** | – |

La separación entre cálculo (`plan.js`, `regulador.js`) y pantalla ya es la que hace falta para trabajar por motores.

## 3. Modelo de datos actual

Todo vive en `localStorage["zancada-v1"]`, con una copia local en `zancada-copia` (`js/base.js:8-9`).

```text
S = { schema, createdAt, config, plan, log[], prefs }
config = { goal{distKm,date}, level{weeklyKm,longestKm,mark,easyPace}, volume{unit,value},
           days[], longDay, limits{zones,noHills,noIntervals,notes}, equipment{...}, startDate }
plan   = { generator, start, qualityDay, paces, weeks[{n,phase,cutback,relief,km,min,sessions[7]}],
           closed[{action,done,missing,hard,easy,pain,...}], warnings, summary }
log    = [{ date, status, planned, km, min, realKm, realMin, feel, pain, zones, notes }]
```

- **Usuario:** no existe como entidad. Es quien tenga el móvil.
- **Procedencia:** `realKm` y `realMin` distinguen lo medido de lo estimado. Es un buen precedente para los datos importados.
- **Migraciones:** hay mecanismo (`MIGRATIONS`, `js/base.js`), todavía sin ninguna migración.

## 4. Mapa de capacidades

Leyenda: ✅ funciona y está probado · 🟡 parcial · 📐 diseñado, sin programar · ❌ no existe.

| Capacidad | Estado | Qué se ha comprobado |
|---|---|---|
| Objetivo de 1 a 100 km, con o sin fecha | ✅ | `validateConfig` (`js/plan.js`). Un solo objetivo a la vez |
| Fases: base, construcción, pico, afinar y carrera | ✅ | `phasesWithDate`; probado en 1.600 planes |
| Volumen en km o minutos | ✅ | Sin ritmo conocido usa 7:30/km solo para convertir |
| Descargas cada 4 semanas y taper por distancia | ✅ | `cycleCutback`, `taperWeeksFor` |
| Calidad: umbral, series, cuestas, fartlek y ritmo de carrera | 🟡 | Un día por semana como máximo. El detalle es **texto**, no pasos estructurados |
| Ritmos por VDOT | ✅ | Contrastado en tests con las tablas para VDOT 50 |
| Predicción de carrera | 🟡 | Solo desde una marca y para la distancia objetivo; **sin nivel de confianza** |
| Registro manual | ✅ | Persiste, se corrige y se borra. Una entrada por día |
| Ajuste semanal | ✅ | `evaluateWeek` y `rebuildPlan`; 1.440 simulaciones completas |
| Explicación de cada ajuste | ✅ | `closureReason`, `closureEffect` |
| Historial previsto y hecho | ✅ | Últimas 12 semanas del plan actual |
| Limitaciones y lesiones | 🟡 | Frenan la subida, quitan cuestas o series y avisan. No hay seguimiento de la molestia |
| Zonas de pulso | 🟡 | Solo texto en % de FC máxima; no se pide ni se guarda la FC |
| Calendario `.ics` | 🟡 | Formato probado; sin importar en una app de calendario |
| Copia, importación y uso sin conexión | ✅ | Comprobado sin conexión en Edge con la web publicada |
| Cambio puntual de disponibilidad | ❌ | Hay que rehacer la configuración |
| Actualizar la forma con lo entrenado | ❌ | La marca se fija al configurar |
| Garmin | 📐 | Solo en [propuesta.md](propuesta.md) |
| Contrato con Plato, Dominada y Táper | 📐 | Solo en [propuesta.md](propuesta.md) |
| Strava y otros conectores | ❌ | – |
| Importar FIT, GPX o TCX | ❌ | Mencionado en la propuesta |
| Parciales, pulso, cadencia, desnivel y potencia | ❌ | – |
| Carga, fatiga y forma | ❌ | – |
| Mapas y rutas | ❌ | – |
| IA | ❌ | – |
| Cuentas, autenticación y sincronización | ❌ | Decisión de diseño: «sin cuenta» |

## 5. Lo que está bien y hay que conservar

- **Recálculo determinista.** Con la misma configuración y los mismos cierres sale el mismo plan. Eso es media trazabilidad hecha.
- **Lo pasado no cambia** y lo no hecho no se acumula (`rebuildPlan`, `js/regulador.js`).
- **Pruebas por reglas**, no por ejemplos sueltos.
- **Explicaciones por reglas**, sin IA. Sirven de base y de respaldo para el futuro entrenador.

## 6. Limitaciones y riesgos

| # | Hallazgo | Consecuencia | Prioridad |
|---|---|---|---|
| 1 | `localStorage` tiene poca capacidad (unos 5 MB por origen, según el navegador) | No caben actividades con datos por segundo: hace falta IndexedDB | Alta, antes de importar |
| 2 | `cleanLog` deja una entrada por fecha | Se perdería una segunda carrera del mismo día | Alta, antes de importar |
| 3 | Todas las apps publicadas en `davidcaptart-glitch.github.io` comparten origen | Cualquiera de ellas puede leer los datos de las demás. Un fallo en una expone a todas | Alta, antes de guardar credenciales |
| 4 | El registro guarda la fecha, no la hora ni la zona horaria | No basta para detectar duplicados | Alta, antes de importar |
| 5 | Las sesiones de calidad son texto | No se puede comparar una serie prevista con sus vueltas reales ni enviarla a un reloj | Media |
| 6 | El regulador no usa ritmo, pulso ni carga real | Se fía solo de lo que dice el corredor. Es prudente, pero limitado | Media |
| 7 | La semana de la carrera no se cierra y el resultado no actualiza la marca | Se pierde el mejor dato de forma disponible | Media |
| 8 | No se guarda con qué versión de las reglas se decidió cada ajuste (solo `plan.generator`) | Trazabilidad incompleta | Media |
| 9 | No hay política de seguridad de contenido (CSP) | Menos defensa ante un fallo de inyección. El texto del usuario sí se escapa con `esc()` | Media |
| 10 | Los tests no cubren las pantallas | Los fallos de interfaz solo se ven a mano | Media |
| 11 | No hay integración continua en GitHub | Se puede desplegar con tests en rojo | Media |
| 12 | La tirada larga subía 1 o 1,5 km fijos, sin mirar la más larga del último mes (`lStep`, `js/plan.js`) | 65 de 120 planes de prueba tenían subidas de más del 10 % | Alta: corregido en la versión 3 |

## 7. Decisiones de cálculo propias, sin validar

Son **reglas prudentes, no resultados científicos**, y conviene tratarlas así:

- subida del 8 % (10 % si fue fácil) y bajada del 25 % con molestias o del 20 % tras una pausa (`js/plan.js`);
- sesión «a medias» por debajo del 70 % (`SHORT_RATIO`, `js/regulador.js`);
- tirada larga máxima por distancia (`LONG_PEAK`) y su peso del 45–50 % en la semana;
- más de la mitad de las sesiones «fáciles» para subir.

Los tests comprueban que el código las cumple, no que sean las mejores para un corredor.

## 8. Qué se puede aprovechar de Táper

El servidor de avisos de Táper (`C:\Proyectos\Taper\avisos\worker.js`, 733 líneas, Cloudflare Workers) ya resuelve cosas que harán falta: orígenes permitidos, token por móvil guardado solo como hash, límite de peticiones, almacenamiento KV y tareas programadas cada 10 minutos. **Es un patrón para copiar, no un servicio para compartir**: mezclar credenciales deportivas con los avisos de Táper ampliaría el daño de cualquier fallo.
