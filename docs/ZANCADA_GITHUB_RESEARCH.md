# Zancada · Investigación de repositorios

Fecha: 23/12/2026. Documentos hermanos: [auditoría](ZANCADA_TECHNICAL_AUDIT.md), [matriz](ZANCADA_OPEN_SOURCE_MATRIX.md), [conectividad](ZANCADA_CONNECT.md).

## Cómo leer este documento

- **Método:** lectura del código en el commit indicado y consulta de la API de GitHub. **No se ha instalado, compilado ni ejecutado nada de terceros.** Los fallos señalados salen de leer el código; que los tests ajenos pasen no está comprobado.
- **Rutas:** `archivo:línea`, relativas a cada repositorio en el commit de la tabla.
- **(H)** es hipótesis o criterio propio. **(NV)** es no verificado. **(R)** es un dato visto solo en un resumen de búsqueda, sin abrir la fuente. Lo demás se ha leído en la fuente citada.
- Lo que se dice de licencias es una lectura técnica, no asesoría jurídica.

## 1. Estado de los repositorios pedidos

| Repositorio | Commit · última actividad | Colaboradores | ★ | Licencia real | Lenguaje | Veredicto |
|---|---|---|---|---|---|---|
| alarboulletmarin/zoned | `2002a9c` · 23/12/2026 | 6 | 9 | MIT (código) y CC BY 4.0 (contenido) | TypeScript | **Adaptar** |
| AustinOrphan/training-plan-generator | `89ae2fb` · 04/08/2025 | 1 | 2 | Dice MIT, **sin texto de licencia** | TypeScript | **Descartar** |
| dortaldt/vdot-runner | `2875ac0` · 01/06/2026 (un solo commit) | 1 | 1 | MIT | JavaScript | **Descartar** |
| jandroav/vtrain | `58177f3` · 03/05/2026 | 4 | 8 | Apache-2.0 | JavaScript | **Inspirarse** |
| keenanzucker/run-coach | `48f9fb3` · 06/08/2026 | 1 | 0 | MIT | Python | **Inspirarse** |
| avlisodraude/stride | `d92a6f9` · 02/11/2026 | 2 | 1 | MIT, pero depende del SDK de Garmin | TypeScript | **Adaptar** |
| NeilPant/pacelab | **No accesible (404)** | – | – | – | – | **Descartar** |
| trackerproject/trackeR | `f6ee0c0` · 29/08/2025 | 8 | 93 | GPL-3 (en `DESCRIPTION`) | R | **Inspirarse** |
| garmin/fit-python-sdk | `055f547` · 01/12/2026 | 6 | 177 | **Propietaria** (FIT Protocol License) | Python | Solo pruebas |
| polyvertex/fitdecode | `130028b` · 06/08/2025 | 4 | 224 | MIT | Python | Solo pruebas |
| jimmykane/fit-parser | `aad9655` · 19/12/2026 | 30 | 126 | MIT | TypeScript | **Integrar** |
| tkrajina/gpxpy | `120b039` · 27/11/2026 | 69 | 1.110 | Apache-2.0 | Python | Solo pruebas |
| stravalib/stravalib | `47fc767` · 12/12/2026 | 80 | 1.002 | Apache-2.0 | Python | Referencia |
| graphhopper/graphhopper | `772dded` · 17/12/2026 | más de 100 | 6.862 | Apache-2.0 | Java | **Inspirarse** |
| valhalla/valhalla | `478164b` · 22/12/2026 | más de 100 | 6.596 | MIT (`COPYING`) | C++ | Servicio opcional |

Ninguno está archivado. **Sin cambios desde agosto de 2025:** training-plan-generator, trackeR y fitdecode. Zoned, stride, run-coach y vdot-runner dependen casi por completo de una persona: es un riesgo si se usan como dependencia, no si se copia una función con su aviso.

## 2. Motor de entrenamiento

### zoned — la mejor referencia
Aplicación React + TypeScript sin servidor. Filosofía casi idéntica a Zancada, tecnología distinta. 163 archivos de test.

**Lo aprovechable**
- **257 sesiones en JSON** (`src/data/workouts/*.json`), 237 de carrera, con pasos, duración y zona, y textos en español (`src/data/i18n/es/`). Se pueden cargar sin compilar.
- Topes de la tirada larga **en minutos**: 120 (5K), 130 (10K), 150 (media) y 195 (maratón), en `src/lib/planGenerator/longRunProgression.ts:128-136`.
- Auditor del plan con mensajes en español: `src/lib/planGenerator/audit.ts:116-529`.
- Recuperación tras la carrera: `src/lib/planGenerator/raceRecovery.ts:31-78`.
- Subida calculada para llegar al pico a tiempo: `src/lib/planGenerator/volume.ts:157-174`.
- Exportación de entrenamientos a FIT en 86 líneas: `src/lib/export/fitEncoder.ts`. Compatibilidad con relojes (NV).

**Límites**
- `src/lib/planGenerator/adapt.ts:95-108`: una sesión a medias pesa menos arriba y abajo de la división, y sin sesiones saltadas el cumplimiento sale del 100 %. **El regulador de Zancada lo resuelve mejor**, y zoned no tiene regla de dolor en ese archivo.
- Usa zonas por velocidad aeróbica máxima, no VDOT: hay que traducirlas.
- Las 257 sesiones no llevan referencia científica propia.

**Licencia:** uso comercial permitido. El contenido exige crédito a «Zoned (https://zoned.run)», enlace a la licencia e indicar cambios (`src/data/LICENSE.md`).

### run-coach — buen patrón de IA, motor con un fallo
Complemento de Claude Code con motor en Python y 18 archivos de test.
- **Patrón:** la IA conversa y el motor calcula; las instrucciones le prohíben deducir objetivos de tiempo por su cuenta (`plugins/run-coach/skills/race-plan/SKILL.md:126-128`).
- **Ritmos sin marca:** deduce la forma del ritmo suave con margen de ±2–3 puntos (`plugins/run-coach/engine/garmin_plan/planner/vdot.py:107-120`).
- **Fallo:** sus semanas de descarga toman el 80 % del **último** valor de la subida, no del momento (`…/planner/periodize.py:263-265`). Reproducido con una reimplementación: una «descarga» pasa de 24,9 a 28,8 millas.
- **Riesgo de contenido:** `training_archetypes.json` deriva de planes de Hal Higdon. La licencia MIT del autor no da derechos sobre ellos. No copiar.
- Usa una API no oficial de Garmin. Descartada.

### vtrain — no copiar
JavaScript sin compilar, en español e inglés. No genera planes: usa una tabla fija de 12 semanas (`vtrain.js:79-224`).
- **Inseguro para principiantes:** el ritmo de series es 5:00/km para todo VDOT de 30 a 37 (`vtrain.js:51-53`); por fórmula, con VDOT 30 serían unos 5:54/km.
- Las tablas se declaran tomadas de Daniels: derechos dudosos. Zancada ya calcula con la fórmula.

### vdot-runner — ya lo tenemos
105 líneas con las mismas ecuaciones que `js/plan.js`. Solo añade Riegel, que es una línea.

### training-plan-generator — descartado
- Los 7.790 archivos se deben a que se subió `node_modules`.
- **`calculateVDOT` devuelve siempre 35 cuando hay una carrera** (`src/calculator.ts:13-48`): justo cuando mejor dato tiene.
- Contiene **«revisiones de expertos» simuladas** en el código (`research-validation-system.ts:667-856`). No sirven como validación.
- Es el único de los cinco con Critical Speed, y solo con dos puntos.

## 3. Analítica

### stride — la base para analizar actividades
Biblioteca pequeña y bien probada (unos 20 archivos de test) para FIT, GPX y TCX.
- **Aprovechable:** distancia y elección de fuente (`src/geo.ts:12-100`), parciales (`src/analyzer.ts:184-301`), zonas de pulso ponderadas por tiempo (`:91-115`), avisos de calidad del dato (`:454-484`), lectura de GPX y TCX (`src/parser.ts:77-247`) y ejemplos numéricos en `docs/metrics-spec.md`.
- **Fallos por corregir al adaptar:** infravalora la subida en terreno ondulado: con 100 → 93 → 107 m cuenta 0 m (`src/analyzer.ts:155-175`). El ritmo medio usa tiempo en movimiento y los parciales, tiempo total.
- **No tiene** TRIMP, carga, desacoplamiento, ritmo por pendiente ni VO2max, aunque el README diga «every running metric».
- Para FIT depende del SDK de Garmin: esa parte no se toma.

### trackeR — ideas, no código
Paquete de R con artículo revisado por pares (Frick y Kosmidis, 2017, doi:10.18637/jss.v082.i07). Interesantes sus perfiles de distribución. **GPL-3:** traducirlo a JavaScript cuenta como modificarlo y obligaría a publicar la obra conjunta bajo GPL-3. Su modelo W′ aplica a velocidad una constante pensada para vatios (`R/Wprime.R:100`).

### pacelab — no auditable
`NeilPant/pacelab` devuelve 404 y no figura entre los 14 repositorios públicos de ese usuario. No se sabe si se borró, se renombró o es privado. Hay otros «pacelab» (`Y1vesant0/Pacelab`, `zrcjessica/pacelab`): **son proyectos distintos y sin licencia**, no se puede copiar su código.

**Conclusión:** ninguno de los proyectos de analítica pedidos calcula TRIMP, carga aguda y crónica, desacoplamiento, ritmo por pendiente, VO2max ni estima la Critical Speed. Se construyen desde la literatura.

## 4. Conectividad

El análisis de condiciones de cada fabricante está en [ZANCADA_CONNECT.md](ZANCADA_CONNECT.md).

- **fit-parser (`fit-file-parser` 7.1.0): integrar.** MIT, muy activo, funciona en navegador. Se puede guardar como un único archivo de unos 68 KB comprimido. Su única dependencia (`buffer`) se usa en un punto (`src/binary.ts:176`). **Ojo:** por defecto no comprueba la integridad del archivo; hay que pasar `force: false`. Su propia guía reconoce que versiones antiguas heredaron tablas del SDK de Garmin (`AGENTS.md:11-22`): riesgo residual, usar la 7.1.0 o posterior.
- **SDK oficial de Garmin (Python y JavaScript): no distribuir.** No es código abierto. Permite usar FIT en software propio (§1), pero restringe distribuir el SDK (§2.c, `LICENSE.txt:49-52`). Servirlo desde una web pública es ambiguo: preguntar a Garmin antes.
- **fitdecode y gpxpy:** útiles en local para comprobar que nuestros resultados coinciden.
- **stravalib:** referencia de límites de peticiones (`src/stravalib/util/limiter.py:53-110`) y de rotación de tokens (`src/stravalib/protocol.py:549-551`). No como dependencia: es Python y su limitador detiene el proceso.

## 5. Mapas y recorridos

- **GraphHopper** tiene **rutas circulares nativas** (`core/src/main/java/com/graphhopper/routing/RoundTripRouting.java`): coloca puntos en un círculo y penaliza repetir calles. La distancia es aproximada y no se puede pedir un desnivel. La geometría son pocas líneas, reproducibles sobre otro motor. Alojar Europa pide unos 40 GB de memoria (`docs/core/deploy.md:56-63`).
- **Valhalla no tiene rutas circulares** (búsqueda en código y documentación). Su opción `use_hills` evita cuestas, no las busca, y sus tiempos son de caminante.
- **Ninguno busca cuestas para entrenar.** Lo realista es detectarlas en recorridos ya hechos.
- **Servicios alojados:** GraphHopper gratis es solo para uso no comercial (R). openrouteservice prohíbe expresamente usar la clave en el navegador. El Valhalla de FOSSGIS no pide clave y admite llamadas desde la web, con aviso previo; sus condiciones completas (NV).
- **Mapas:** la política de OpenStreetMap prohíbe descargar teselas para uso sin conexión (R).

## 6. Funciones adicionales investigadas

| Tema | Mejor candidato comprobado | Conclusión |
|---|---|---|
| Ritmo por pendiente | `ehilzinger/trailphysics-js` (Apache-2.0, 26/10/2026) | **Adaptar.** Módulos JS puros con el coste de Minetti |
| Calor | `johnjdavisiv/heat-adjusted-pace` (MIT, 18/11/2026) | **Adaptar.** Tabla de 1,8 KB; limitar a sus bordes. No vale para series |
| Tiempo | API de Open-Meteo | Gratis solo sin uso comercial (R). Empezar con temperatura escrita a mano |
| Técnica por vídeo | `zzzhushi/running-gait-analysis` (MIT, 0★) con MediaPipe (Apache-2.0) | Aplazar: el propio proyecto avisa de que el tiempo de contacto no está calibrado |
| Cadencia, oscilación y contacto | Leerlos del FIT | Informar, **no prescribir** «180 para todos» |
| Potencia de carrera | Nada adecuado | Mostrar la del reloj si viene |
| Zonas de pulso | Son fórmulas | Hacerlo propio, con FC máxima o umbral reales |
| VO2max | El dato de Garmin o VDOT | No mezclar los dos en una misma línea |
| Prevención de lesiones | Nada adecuado | **No predecir lesiones.** Sí limitar saltos por sesión |
| Fuerza y movilidad | `yuhonas/free-exercise-db` (Unlicense; imágenes sin aclarar) | Corresponde a **Dominada** |
| Nutrición e hidratación | `LetsLearntocodeforfun/Apollo-Running` (MIT) | Corresponde a **Plato y Táper**. Riesgo sanitario |
| Sesiones de recuperación | Nada adecuado | Contenido propio breve |
| Ritmo de carrera por tramos | `strpkg/paceplanner`, sin licencia | Solo la idea |

`hasaneyldrm/exercises-dataset` tiene muchas estrellas, pero sus imágenes son de un tercero y no se pueden usar.

## 7. Evidencia que cambia decisiones

- **El salto de una sola sesión importa más que el semanal.** En 5.205 corredores, superar en más de un 10 % la carrera más larga de los últimos 30 días se asoció a más lesiones; el cambio semana a semana, no (PMID 40623829; observacional, lesión declarada por el corredor).
  **Comprobado en Zancada:** en 120 planes de prueba, **65 tienen al menos una tirada larga que sube más del 10 %** (173 de 2.520 largas; por ejemplo, de 4 a 5 km). Muchas son de pocos kilómetros, donde un 10 % son metros. Es la mejora de seguridad más barata.
- **No usar la proporción aguda/crónica (ACWR) para predecir lesiones.** Sus críticos piden abandonarla (Impellizzeri 2020, R).
- **Riegel y VDOT son optimistas en maratón** para aficionados. Con Riegel, al menos 10 minutos de más en la mitad de los casos (R).
- **Los ejercicios preventivos no reducen lesiones en conjunto** (PMID 38261240): no prometerlo.

## 8. Marcas y patentes

- **TSS** tiene registros en EE. UU. y **VDOT** uno activo para impresos (R). CTL, ATL y TSB: (NV). España y UE: (NV).
- Strava tiene una patente en EE. UU. (US11623121) sobre crear un modelo de ritmo por pendiente a partir de pulso agregado. No replicar ese método.
- **Recomendación:** nombres propios en pantalla («carga», «carga de fondo», «frescura», «nivel de forma») y consulta a un profesional antes de vender.

## 9. Referencias de entrenadores con IA

| Repositorio | Licencia | Qué enseña |
|---|---|---|
| `philippe-ths/ai-running-coach` | MIT | Validador separado del modelo, un solo reintento, límites médicos en código y no en instrucciones |
| `willsu88/idaten` | MIT | Todo cambio es una propuesta que se acepta o se rechaza. Fallo a evitar: si la validación falla dos veces, sigue adelante |
| `revo2wheels/intervalsicugptcoach-public` | MIT (marca excluida) | El motor decide y el modelo explica |
| `Constantin-Hentgen/Bob` | MIT | Detecta cuando la IA dice haber hecho algo que no hizo |
| `SammyJ3000/ai-running-coach` | **Sin licencia** | Recorta el plan con motivo. Solo la idea |

## 10. Lo que no se ha podido verificar

- Que pasen los tests de los repositorios y que sus fallos se reproduzcan con su propio código.
- Los artículos originales de Banister, Edwards, Foster, Riegel, Minetti y Skiba (de pago o bloqueados).
- Vigencia de marcas en España y la UE.
- Condiciones de FOSSGIS, del servidor público de BRouter y de OpenFreeMap.
- Calidad deportiva de cada sesión de zoned.
