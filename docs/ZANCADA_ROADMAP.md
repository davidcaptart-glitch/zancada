# Zancada · Hoja de ruta

Fecha: 23/12/2026. Sustituye el orden de las fases 3 y 4 de [propuesta.md](propuesta.md) cuando se apruebe.

**Tiempo:** el que tardaría Claude en programar y probar cada punto, tomando como referencia la fase 2 (unos 25 minutos). Es una estimación. **No incluye** tus pruebas corriendo, altas en servicios, respuestas de Garmin o Strava ni revisión legal, que serán lo más largo.
**Prioridad:** 1 (primero) a 3. **Refs.:** número en la [matriz](ZANCADA_OPEN_SOURCE_MATRIX.md).

**✅ Hecho en la versión 3, sin publicar.**

## Orden recomendado

1. **Seguridad del plan** (F1.1 a F1.3): poco trabajo y corrige un riesgo comprobado.
2. **Esfuerzo y carga** (F2.1, F2.2): necesitan semanas de datos, así que conviene empezar a recogerlos ya.
3. **Importar archivos** (F3.1, F3.2): abre la analítica sin depender de nadie.
4. **Garmin personal** (F3.3).
5. **Coach**, al final: sin buenos datos ni validador solo sabría hablar.

El orden real cruza las fases: las fases agrupan por tema, no por calendario.

## Fase 1 · Fundamentos

| Id | Función | Prior. | Impacto | Complejidad | Depende de | Tiempo | Refs. | Criterio de aceptación |
|---|---|---|---|---|---|---|---|---|
| F1.1 ✅ | Límite de la tirada larga frente a la mayor de 30 días | 1 | Alto | Baja | – | 15 min | 1 | Ninguna sesión sube más del 10 % (o de medio km; hasta 3 km, sin límite) en los 1.600 planes de prueba |
| F1.2 ✅ | Tope de la tirada larga en minutos | 1 | Alto | Baja | – | 10 min | 2 | Quien corre a 8:00/km no recibe largas por encima del tope de su distancia |
| F1.3 ✅ | Validador del plan | 1 | Alto | Media | – | 25 min | 4 | Ningún plan con errores se guarda; un plan roto a propósito se rechaza con motivo |
| F1.4 | Tests automáticos en GitHub antes de publicar | 1 | Medio | Baja | – | 10 min | – | Con un test en rojo no se publica |
| F1.5 | Sesiones por pasos | 2 | Alto | Media | – | 40 min | 3 | Cada sesión de calidad tiene pasos que suman su duración; crédito visible a Zoned si se usan las suyas |
| F1.6 | Cambio puntual de días | 2 | Alto | Media | F1.3 | 25 min | – | Mover una sesión no junta dos días duros ni acumula lo no hecho |
| F1.7 ✅ | Resultado de carrera y recuperación | 2 | Medio | Baja | – | 20 min | 5 | Al terminar se ofrece recuperación y se actualiza la marca, con confirmación |

## Fase 2 · Inteligencia deportiva

| Id | Función | Prior. | Impacto | Complejidad | Depende de | Tiempo | Refs. | Criterio de aceptación |
|---|---|---|---|---|---|---|---|---|
| F2.1 | Esfuerzo de 1 a 10, opcional | 1 | Alto | Baja | – | 10 min | 6 | Se guarda aparte de la sensación y el regulador no cambia |
| F2.2 | Carga, carga de fondo y frescura | 1 | Alto | Media | F2.1 | 30 min | 6 | Un solo modelo por serie; días sin correr cuentan como 0; aviso de poca fiabilidad las 6 primeras semanas |
| F2.3 | Predicción con rango y confianza | 2 | Alto | Media | – | 25 min | 11, 12 | Muestra métodos, rango y motivo de la confianza |
| F2.4 | Señales de fatiga | 2 | Alto | Media | F2.2 | 25 min | – | Hacen falta dos señales, o molestias; siempre explica cuáles |
| F2.5 | Analítica de actividades | 2 | Alto | Media | F3.2 | 40 min | 8 | Coincide con los casos resueltos a mano y con gpxpy; lo que falta sale como «no disponible» |
| F2.6 | Ajuste por calor | 3 | Medio | Baja | – | 15 min | 10 | No extrapola fuera de la tabla ni se aplica a series |
| F2.7 | Ritmo por pendiente y desacoplamiento | 3 | Medio | Media | F2.5 | 30 min | 9 | Solo aparecen cuando los datos lo permiten |
| F2.8 | Critical Speed | 3 | Bajo | Media | – | 20 min | 13 | Solo con 2 o 3 esfuerzos máximos declarados |

## Fase 3 · Ecosistema deportivo

| Id | Función | Prior. | Impacto | Complejidad | Depende de | Tiempo | Refs. | Criterio de aceptación |
|---|---|---|---|---|---|---|---|---|
| F3.1 ✅ | IndexedDB, modelo y duplicados (C1) | 1 | Alto | Media | – | 40 min | 8 | Migra sin pérdidas; dos carreras en un día no se pisan |
| F3.2 ✅ | Importar FIT, GPX y TCX (C2) | 1 | Alto | Media | F3.1 | 45 min | 7, 8 | Importar dos veces no duplica; un archivo roto se aparta; funciona sin conexión |
| F3.3 | Garmin personal (C3) | 2 | Alto | Alta | F3.1, F3.2 y **tu clave** | 60 min | – | Tests con un Garmin simulado; después, prueba real |
| F3.4 | Exportar entrenamientos a FIT | 3 | Medio | Media | F1.5 | 30 min | 14 | Un reloj real lo abre bien |
| F3.5 | GPX: perfil, cuestas y favoritos | 3 | Medio | Media | F3.2 | 35 min | 9 | Funciona sin conexión |
| F3.6 | Rutas circulares | 3 | Medio | Media | Condiciones del servicio | 40 min | 16, 17 | Pide permiso antes de enviar el punto de salida |
| F3.7 | Strava (C4) | – | – | Alta | **Respuesta escrita de Strava** | – | – | Bloqueada: ver [condiciones](ZANCADA_CONNECT.md#4-condiciones-de-uso) |
| F3.8 ✅ | Contrato con Plato, que coordina Dominada y Táper | 2 | Medio | Baja | – | 20 min | – | Esquema versionado y documentado |

COROS, Polar, Suunto y Garmin empresa: cuando haya producto que lo justifique. Apple Health y Health Connect: solo con app nativa. Mientras tanto, importar archivos cubre las marcas que permitan exportarlos.

## Fase 4 · Entrenador inteligente

| Id | Función | Prior. | Impacto | Complejidad | Depende de | Tiempo | Refs. | Criterio de aceptación |
|---|---|---|---|---|---|---|---|---|
| F4.1 | Registro de decisiones | 1 | Alto | Baja | F1.3 | 20 min | 15 | Todo cambio del plan guarda datos, reglas y motivo |
| F4.2 | «¿Por qué?» sin IA | 1 | Alto | Baja | F4.1 | 20 min | – | Cada sesión y cada ajuste se explican sin conexión |
| F4.3 | Resumen para copiar | 2 | Medio | Baja | – | 10 min | – | Sin GPS ni datos personales |
| F4.4 | Coach de solo lectura | 2 | Alto | Alta | F2.2, F4.1 y servidor | 60 min | 15 | Ninguna cifra sin respaldo en el conjunto de prueba |
| F4.5 | Coach con propuestas | 3 | Alto | Alta | F4.4, F1.3, F1.6 | 60 min | 15 | Ninguna propuesta que incumpla reglas llega al plan |

## Qué no se hará

Predicción de lesiones, ACWR como semáforo, potencia de carrera calculada, cadencia «ideal», objetivos de bebida, y planes escritos por la IA.

## Cuándo parar y revisar

- Tras F1.3: comparar los planes nuevos con los actuales antes de publicar.
- Tras 6 semanas de F2.2: ver si la carga cuenta algo que no se notara ya.
- Antes de F3.3: leer las condiciones de Garmin.
- Antes de vender: dominio propio, licencias, marcas, protección de datos y Garmin empresa.
