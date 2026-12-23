# Zancada · Arquitectura objetivo

Fecha: 23/12/2026. Estado: **propuesta**. **(H)** marca criterio propio sin validar.

## 1. Principios

1. **Se mantiene la tecnología actual:** JavaScript sin compilar, sin framework y con uso sin conexión. Nada de lo investigado justifica reescribirla.
2. **Los motores son funciones puras:** reciben datos y devuelven resultados. No tocan la pantalla, el almacenamiento ni la red. `plan.js` y `regulador.js` ya funcionan así.
3. **Solo el Training Engine escribe planes.** Los demás informan.
4. **El servidor es opcional y pequeño:** solo para lo que exige un secreto. Sin él, la app sigue completa.
5. **Todo dato lleva su procedencia y su calidad.** Un dato estimado no se presenta como medido.

## 2. Vista general

```mermaid
flowchart TB
  UI["Pantallas: Hoy, Plan, Historial, Connect, Coach"] --> APP["Coordinador"]
  APP --> TE["Training Engine"]
  APP --> RA["Run Analytics"]
  APP --> FR["Fitness y Recovery"]
  APP --> RP["Race Prediction"]
  APP --> SC["Sports Connect"]
  APP --> RO["Route Engine"]
  APP --> CO["AI Coach"]
  RA --> FR
  RA --> RP
  FR -->|"señales"| TE
  RP -->|"ritmos"| TE
  CO -->|"propuestas"| VA["Validador"]
  VA --> TE
  SC --> ST[("Datos en el móvil")]
  TE --> ST
  RA --> ST
  SC <--> SV["Servidor propio opcional"]
  CO <--> SV
  SV <--> EX["Garmin y proveedor de IA"]
```

## 3. Estructura de archivos

Se añaden archivos sin mover los que hay. Cada uno se suma a `index.html`, `sw.js` y los tests.

| Archivo | Papel | Estado |
|---|---|---|
| `js/base.js`, `js/plan.js`, `js/regulador.js` | Estado y Training Engine | Existen |
| `js/auditor.js` | Validador del plan | Nuevo |
| `js/sesiones.js` y datos JSON | Biblioteca de sesiones por pasos | Nuevo |
| `js/carga.js` | Fitness y Recovery | Nuevo |
| `js/prediccion.js` | Race Prediction | Nuevo |
| `js/analitica.js` | Run Analytics | Nuevo |
| `js/almacen.js` | IndexedDB | Nuevo |
| `js/actividad.js`, `js/importar.js`, `js/sync.js` | Modelo, lectura y sincronización | Nuevo |
| `js/connect.js`, `js/coach.js` | Pantallas | Nuevo |
| `vendor/` | Lector FIT con su licencia | Nuevo |
| `servidor/` | Worker, desplegado aparte | Nuevo |

Los scripts comparten nombres globales y el test actual impide repetirlos. Con más archivos conviene un único objeto por motor (`Carga.calcular(…)`).

## 4. Motores

### 4.1 Training Engine (existe; se amplía)
- **Entrada:** configuración, cierres y señales. **Salida:** plan, avisos y motivos.
- **Falta:** límite de la tirada larga frente a la mayor de 30 días, tope en minutos, sesiones por pasos, disponibilidad puntual, recuperación tras la carrera y resultado de la carrera como nueva marca.
- **Experiencia e historial:** hoy se deducen de los km y la tirada larga; se afinan con las actividades importadas.
- **Validador:** comprueba cada plan **antes** de guardarlo, venga del generador, del corredor o de la IA. Dos niveles: *error* (se rechaza) y *aviso* (se explica).

### 4.2 Run Analytics (nuevo)
| Cálculo | Necesita |
|---|---|
| Distancia, tiempo, ritmo medio | Registro manual |
| Parciales, mejor kilómetro | GPS o distancia por punto |
| Pulso medio, máximo y por zonas | Pulso; FC máxima o umbral **del corredor** |
| Cadencia, potencia, zancada | Que el archivo las traiga |
| Desnivel y ritmo por pendiente | Altitud suavizada |
| Desacoplamiento | Pulso y ritmo por punto, en esfuerzo estable y sin calor |
| Previsto frente a real | Sesiones por pasos y vueltas |
| Comparar entrenamientos | Mismo tipo, duración, terreno y temperatura parecidos |

Sin el dato necesario el resultado es «no disponible», no una estimación silenciosa.

### 4.3 Fitness y Recovery (nuevo)

| Modelo | Qué mide | Necesita | Límites |
|---|---|---|---|
| **Esfuerzo × minutos** (Foster) | Carga interna percibida | Esfuerzo 1–10 de **toda** la sesión | Subjetivo |
| TRIMP de Banister | Carga por pulso medio | FC media, máxima, reposo y sexo | Falla en series |
| TRIMP de Edwards | Carga por tiempo en zonas | Pulso por punto | Pesos arbitrarios |
| Carga por ritmo umbral | Carga externa | Ritmo umbral y desnivel | Ignora calor y cansancio |
| Medias de 42 y 7 días | Carga de fondo y reciente | Cualquiera **una** de las anteriores | No es forma medida; poco fiable las primeras 6 semanas |
| Diferencia entre ambas | Frescura | Las dos medias | Orientativa |

**Regla:** sus unidades **no son intercambiables**. Se elige un modelo por corredor y se guarda cuál en cada valor. Por defecto, esfuerzo × minutos, porque funciona sin reloj.

La sensación actual («más fácil de lo previsto») **no es un esfuerzo de 1 a 10**. Se mantiene para el regulador y se añade el esfuerzo como dato aparte y opcional.

**Señales de fatiga** (H): se avisa solo si coinciden **al menos dos** de estas: esfuerzo mayor para el mismo ritmo, carga reciente muy por encima de la habitual, sesiones duras seguidas, molestias, o descanso malo si hay datos. Las molestias bastan por sí solas. Nunca se dice «vas a lesionarte» ni se diagnostica.

### 4.4 Race Prediction (amplía lo que hay)

| Método | Cuándo | Límite |
|---|---|---|
| VDOT (existe) | Una marca reciente | Optimista en maratón con marcas cortas |
| Riegel | Segunda opinión | Exponente medio; en aficionados suele quedarse corto en maratón |
| Critical Speed | 2 o 3 esfuerzos máximos de 3 a 12 minutos | No sale de entrenamientos normales |

Se muestra un **rango**, no un tiempo exacto, con confianza explicada (H):

| Confianza | Condiciones |
|---|---|
| Alta | Marca de menos de 6 semanas, a una distancia entre la mitad y el doble del objetivo, y métodos de acuerdo |
| Media | Marca de menos de 4 meses o distancia más alejada |
| Baja | Marca antigua, ritmo suave como única base, o maratón con tiradas largas insuficientes |

Los ritmos de entrenamiento salen de **un** método, el VDOT actual. Critical Speed se enseña aparte.

### 4.5 Sports Connect
Diseño completo en [ZANCADA_CONNECT.md](ZANCADA_CONNECT.md).

### 4.6 Route Engine (el último)
1. **Sin conexión:** importar un GPX, ver perfil y desnivel, detectar cuestas y guardar favoritos.
2. **Con conexión, opcional:** «una vuelta de 8 km desde aquí» con puntos en círculo sobre un servicio de rutas. La distancia es aproximada. Envía el punto de salida, a menudo tu casa: pide permiso y permite desplazarlo.
3. **Terreno:** solo si el servicio trae la superficie, avisando de que en OpenStreetMap suele faltar.

## 5. Datos

| Dato | Dónde | Motivo |
|---|---|---|
| Configuración, plan, registro, preferencias | `localStorage`, como hoy | Pequeño e inmediato |
| Actividades y fuentes | IndexedDB | Crece |
| Datos por segundo y archivos | IndexedDB, aparte | Pesados |
| Cargas y predicciones | Se recalculan; se guarda solo la caché | Evita datos incoherentes |
| Decisiones | IndexedDB, solo se añade | Trazabilidad |
| Claves | Servidor | Nunca en la app |

```mermaid
erDiagram
  OBJETIVO ||--o{ PLAN : genera
  PLAN ||--o{ SEMANA : contiene
  SEMANA ||--o{ SESION : contiene
  SESION |o--o| REGISTRO : "se apunta en"
  REGISTRO |o--o{ ACTIVIDAD : enlaza
  ACTIVIDAD ||--|{ FUENTE : "procede de"
  ACTIVIDAD ||--o{ VUELTA : tiene
  ACTIVIDAD ||--o{ CARGA : produce
  DECISION }o--|| PLAN : modifica
```

**Migración:** `schema` pasa de 1 a 2 con el mecanismo que ya existe, haciendo antes la copia de seguridad. Una copia antigua debe seguir importándose.

## 6. Eventos

Un emisor mínimo en memoria, sin librerías:

| Evento | Lo emite | Lo escucha |
|---|---|---|
| `actividad.importada` | Sports Connect | Run Analytics, registro |
| `sesion.registrada` | Registro | Carga, regulador |
| `carga.actualizada` | Fitness y Recovery | Pantallas, señales |
| `semana.cerrada` | Regulador | Training Engine |
| `plan.cambiado` | Training Engine | Pantallas, decisiones |
| `carrera.completada` | Registro | Predicción, recuperación |

Los eventos **avisan**; el estado guardado es la verdad. Si la app se cierra a medias, al abrirla se recalcula lo pendiente, como ya hace `autoClose`.

## 7. Flujos

### Importar una actividad
```mermaid
flowchart TD
  A["Archivo o proveedor"] --> B{"¿Se lee y está íntegro?"}
  B -->|No| X["Apartar y explicar el error"]
  B -->|Sí| C["Normalizar; lo que falta queda nulo"]
  C --> D{"¿Duplicada?"}
  D -->|Sí| E["Añadir como otra fuente"]
  D -->|Dudosa| F["Preguntar"]
  D -->|No| G["Crear actividad"]
  F --> E
  F --> G
  E --> H["Enlazar con la sesión del día"]
  G --> H
  H --> I["Preguntar esfuerzo y molestias"]
  I --> J["Recalcular análisis y carga"]
```

### Generar un plan
```mermaid
flowchart TD
  A["Objetivo, nivel, días y limitaciones"] --> B{"¿Configuración válida?"}
  B -->|No| A
  B -->|Sí| C["Ritmos y volumen inicial"]
  C --> D["Fases hacia atrás desde la carrera"]
  D --> E["Semanas y sesiones"]
  E --> F{"Validador"}
  F -->|Error| G["Corregir por reglas"]
  G --> F
  F -->|Avisos| H["Plan con explicaciones"]
  F -->|Correcto| H
  H --> I["Guardar plan, versión y motivo"]
```
Si tras un número fijo de correcciones sigue habiendo errores, no se guarda y se explica por qué.

### Adaptar el entrenamiento
```mermaid
flowchart TD
  A["Cierre de semana, cambio de días o propuesta"] --> B["Reunir hechos y señales"]
  B --> C{"¿Molestias?"}
  C -->|Sí| D["Bajar carga y quitar calidad"]
  C -->|No| E["Regulador: subir, seguir o mantener"]
  D --> F["Recalcular solo lo que queda"]
  E --> F
  F --> V{"Validador"}
  V -->|Error| R["Mantener el plan actual y explicar"]
  V -->|Correcto| P["Mostrar antes, después y motivo"]
  P --> T["Guardar la decisión"]
```

### Hablar con el AI Coach
```mermaid
sequenceDiagram
  actor C as Corredor
  participant A as AI Coach
  participant M as Motores
  participant V as Validador
  participant D as Decisiones
  C->>A: Esta semana no puedo el jueves
  A->>M: Leer semana y carga
  M-->>A: Datos calculados
  A->>M: Proponer cambio de día
  M->>V: Comprobar reglas
  alt No cumple
    V-->>A: Motivos
    A-->>C: Explica por qué no y ofrece otra opción
  else Cumple
    V-->>A: Antes y después
    A-->>C: Propuesta con motivo
    C->>M: Aceptar
    M->>D: Guardar decisión y traza
  end
```

## 8. API

**Interna:** funciones, no red. Por ejemplo `Carga.calcular(actividades, registro, perfil)`, `Prediccion.estimar(marcas, distancia)` y `Auditor.revisar(plan, contexto)`, que devuelve `{ errores, avisos }`.

**Del servidor propio:**

| Ruta | Uso |
|---|---|
| `POST /dispositivo` | Dar de alta el móvil con un código de un solo uso |
| `GET /garmin/actividades`, `GET /garmin/actividades/:id/archivo` | Pasarela con lista cerrada |
| `GET /garmin/estado`, `DELETE /garmin` | Estado y desconexión |
| `POST /coach` | Conversación, con cuota |

Contratos versionados, errores `{ error, mensaje, reintentarEn }` y token en la cabecera, nunca en la URL.

**Suite:** el contrato con Plato, Dominada y Táper de [propuesta.md](propuesta.md) se mantiene.

## 9. Errores

| Tipo | Comportamiento |
|---|---|
| Entrada no válida | Decir qué corregir y conservar lo escrito |
| Archivo ilegible | Apartar y continuar |
| Sin conexión | Todo lo local funciona; lo demás espera |
| Un motor falla | Se oculta su resultado; **el plan nunca se queda sin mostrar** |
| Sin espacio | Avisar y ofrecer borrar datos por segundo, nunca el registro |
| Plan no válido | Se mantiene el anterior |

## 10. Trazabilidad

```js
{ id, at, actor: "regulador" | "corredor" | "coach",
  entradas: { semana, registros: [...], senales: [...] },
  reglas: { version, aplicadas: ["molestias_baja_25"] },
  cambio: { antes, despues }, motivo, aceptadaPor, planBaseHash }
```

Permite responder «¿por qué me has bajado la semana?» meses después, y deshacer.

## 11. Decisiones que quedan abiertas

- **Dominio propio.** En GitHub Pages todas tus apps comparten origen. Conviene separarlas antes de guardar datos de salud de otras personas. Cambiar de dominio obliga a mover los datos con una copia: **cuanto antes, más fácil.**
- **Cuentas y sincronización entre móviles.** No hacen falta para uso personal. Para vender, probablemente sí, y cambian privacidad y costes.
- **App nativa.** Solo si Apple Health o Health Connect llegan a ser imprescindibles.
