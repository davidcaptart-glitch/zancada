# Zancada · Matriz de oportunidades

Fecha: 23/12/2026. El detalle y las rutas de código están en [ZANCADA_GITHUB_RESEARCH.md](ZANCADA_GITHUB_RESEARCH.md).

**Clases:** **A** integrar tal cual · **B** adaptar a nuestra arquitectura · **C** inspirarse y hacer lo propio · **D** descartar.
**Complejidad:** baja (una función), media (un módulo), alta (varios módulos o un servidor).

## 1. Oportunidades recomendadas

| # | Origen | Qué aporta y qué problema resuelve | Parte que mejora | Clase | Complejidad | Dependencias | Riesgo principal | Licencia | Beneficio |
|---|---|---|---|---|---|---|---|---|---|
| 1 | Estudio PMID 40623829 | Límite de subida de la tirada larga frente a la mayor de 30 días. Hoy 65 de 120 planes de prueba lo superan | `plan.js` | C | Baja | Ninguna | Con distancias cortas hace falta un mínimo en km | Literatura | Alto |
| 2 | zoned | Tope de la tirada larga en minutos. Protege a quien corre despacio | `plan.js` | B | Baja | Ninguna | Los valores son criterio de su autor | MIT | Alto |
| 3 | zoned | Sesiones como pasos con duración y zona, en vez de texto. Permite comparar con lo real y enviarlas a un reloj | `plan.js`, `ui.js` | B | Media | Ninguna | Traducir sus zonas a las nuestras | CC BY 4.0: crédito visible | Alto |
| 4 | zoned | Auditor del plan: segunda barrera y base para validar a la IA | Nuevo | B | Media | #3 ayuda | Avisos de más | MIT | Alto |
| 5 | zoned | Recuperación tras la carrera. Hoy el plan acaba ahí | `plan.js` | B | Baja | Ninguna | Bajo | MIT | Medio |
| 6 | Literatura (Foster) | Esfuerzo de 1 a 10 y carga por sesión sin sensores | `registro.js`, nuevo motor | C | Baja | Ninguna | Subjetivo | Método publicado | Alto |
| 7 | fit-file-parser | Leer archivos FIT en el propio móvil | Nuevo | A | Media | Un archivo guardado en la app | Origen de tablas antiguas; comprobar integridad | MIT | Alto |
| 8 | stride | Leer GPX y TCX, parciales, zonas y calidad del dato | Nuevo | B | Media | `DOMParser` del navegador | Corregir el cálculo de desnivel | MIT | Alto |
| 9 | trailphysics-js | Ritmo ajustado a la pendiente y ascenso filtrado | Nuevo | B | Media | #7 u #8 | Altitud de GPS ruidosa | Apache-2.0: conservar avisos | Medio |
| 10 | heat-adjusted-pace | Ajuste de ritmo por calor, con temperatura escrita a mano | Hoy | B | Baja | Ninguna | No extrapolar; no usar en series | MIT | Medio |
| 11 | run-coach | Forma estimada desde el ritmo suave, con margen | `plan.js` | C | Baja | Ninguna | Error de ±2–3 puntos: enseñarlo siempre | Fórmula pública | Medio |
| 12 | vdot-runner | Riegel como segunda opinión y horquilla de tiempos | Predicción | C | Baja | Ninguna | Optimista en maratón | Fórmula pública | Medio |
| 13 | training-plan-generator | Critical Speed, con 2 o 3 esfuerzos máximos | Predicción | C | Media | Pruebas del corredor | No mezclar con VDOT | Fórmula pública | Bajo por ahora |
| 14 | zoned | Exportar entrenamientos a FIT | Calendario | B | Media | #3 | Probar en un reloj real | MIT | Medio |
| 15 | idaten, philippe-ths, Bob | Propuesta, validación, aceptación y traza | AI Coach | C | Alta | #4 y servidor | Coste y privacidad | MIT | Alto, más adelante |
| 16 | GraphHopper | Geometría de rutas circulares | Rutas | C | Media | Servicio de rutas | Envía el punto de salida | Apache-2.0 | Medio |
| 17 | Valhalla (FOSSGIS) | Motor de rutas sin clave | Rutas | A, como servicio | Media | Conexión y aviso previo | Sin garantías; condiciones por leer | MIT y datos ODbL | Medio |
| 18 | gpxpy, fitdecode, SDK de Garmin en Python | Comprobar nuestros cálculos | Tests, solo en local | C | Baja | Python en local | No subir el SDK al repositorio | Varias | Medio |

## 2. Descartado

| Origen | Motivo |
|---|---|
| training-plan-generator (código) | Sin texto de licencia, fallos graves y validaciones inventadas |
| vdot-runner (código) | Ya está hecho en Zancada |
| vtrain (tablas y plan) | Ritmos inseguros para principiantes y derechos dudosos |
| run-coach (datos de planes) | Derivan de planes de un tercero |
| trackeR (código) | GPL-3 obligaría a publicar así la obra conjunta |
| NeilPant/pacelab | No accesible |
| Otros «pacelab» | Sin licencia |
| SDK de Garmin dentro de la app | Distribución restringida |
| stravalib como dependencia | Python; la superficie necesaria es pequeña |
| Motores de rutas propios | Desproporcionados en memoria y mantenimiento |
| ACWR como aviso de lesión, balance W′ | Base discutida |
| Potencia de carrera propia, predicción de lesiones | Nada maduro |

## 3. Licencias: qué se puede hacer

| Licencia | ¿Vender? | Obligaciones | Aquí |
|---|---|---|---|
| MIT | Sí | Conservar el aviso | zoned (código), stride, fit-parser, run-coach, Valhalla |
| Apache-2.0 | Sí | Conservar licencia y avisos, indicar cambios | vtrain, gpxpy, stravalib, GraphHopper, trailphysics-js |
| CC BY 4.0 | Sí | Crédito, enlace e indicar cambios | Sesiones de zoned |
| GPL-3 | Sí, pero la obra conjunta debe ser GPL-3 | Publicar el código | trackeR, openrouteservice |
| ODbL (datos de OpenStreetMap) | Sí | Atribución; compartir igual las bases derivadas | Rutas y mapas |
| FIT Protocol License | Uso en software propio, sí | Restringe distribuir el SDK | Garmin |
| Sin licencia | **No** | Pedir permiso | Otros «pacelab», paceplanner |

Al copiar o adaptar algo hay que añadirlo a [LICENSE-THIRD-PARTY.md](../LICENSE-THIRD-PARTY.md), como ya se hizo con RunTrack.

**Las licencias no lo son todo.** Un código MIT puede contener datos de un tercero (Daniels, Higdon) y una API puede prohibir usos que el código permite (Strava).
