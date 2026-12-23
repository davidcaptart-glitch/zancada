# Zancada Connect · Diseño de conectividad

Fecha: 23/12/2026. Estado: **etapas C1 y C2 hechas (sin publicar); C3 a C5, sin empezar**.
Incluye los siete entregables previos: auditoría (§2), comparativa (§3), conectores (§5), modelo de datos (§6), sincronización (§8), condiciones de uso (§4) y plan (§12).

**(H)** hipótesis o criterio propio · **(NV)** no verificado · **(R)** visto en un resumen, no en la fuente.

## 1. Conclusiones

1. **Strava no puede alimentar el entrenador.** Sus condiciones, vigentes desde el 1/06/2026, prohíben usar sus datos para operar una IA, para análisis, combinarlos con otros datos y guardarlos más de 7 días. Choca con cuatro partes del encargo: motores deportivos, AI Coach, historial y unión de duplicados con Garmin.
2. **Garmin Personal API sí sirve para ti**, y solo para ti: uso personal y no comercial.
3. **Garmin necesita un servidor propio pequeño.** Probado hoy sin clave: responde 403 a la consulta previa del navegador (CORS) y no da permiso a otros orígenes, así que la app no puede llamarla directamente.
4. **Importar archivos FIT, GPX y TCX es lo primero.** No necesita servidor, claves ni permisos, vale para cualquier marca y es la única vía que también servirá si vendes la app.

## 2. Punto de partida

Detalle en [ZANCADA_TECHNICAL_AUDIT.md](ZANCADA_TECHNICAL_AUDIT.md). En resumen: no hay backend, base de datos, usuarios, autenticación, secretos, tareas asíncronas ni integraciones. Todo está en `localStorage`. El registro admite una sesión por día, sin hora. No se duplica nada, porque nada de esto existe.

## 3. Comparativa

| | Archivos | Garmin Personal API | Strava API v3 | Garmin empresa |
|---|---|---|---|---|
| Alta | Ninguna | Clave desde tu cuenta | Registrar app **y pagar suscripción** (R) | Solicitud y aprobación |
| Para quién | Cualquiera | Solo tu cuenta | 1 atleta; 10 ampliando | Usuarios de la app |
| Servidor | No | **Sí** (CORS) | **Sí** (secreto) | **Sí** |
| Autenticación | – | Clave → token de 24 h, sin renovación: se pide otro | OAuth 2.0; acceso de 6 h y renovación que rota | OAuth 2.0 con PKCE **y** secreto |
| Caducidad | – | La clave, de 30 días a 1 año | Mientras no se revoque | Renovación de unos 90 días |
| Aviso de actividad nueva | – | **No** hay webhooks | Sí | Sí |
| Archivo original | Sí | Sí, en ZIP | No visto en la referencia | Sí |
| Parciales y series | Sí | Dentro del archivo | Sí | Sí |
| VO2max, sueño y HRV | No | **Sí** | No | Según permisos |
| Guardar historial | Sí | Sí | **Máximo 7 días** | Según contrato |
| Usar con IA | Sin condiciones de API | Permitido en uso personal | **Prohibido** | Con consentimiento explícito |
| Vender | Sí | **No** | Con muchos límites | Con permiso escrito |

Otros: **Polar** permite alta libre, pero exige servidor y su contrato está sin leer (NV). **COROS** (R) y **Suunto** solo admiten empresas. **Apple Health** y **Health Connect** solo funcionan en apps nativas, no en una web. **intervals.icu** permite uso comercial e IA en sus nuevas condiciones (vigentes desde el 31/12/2026) y podría ser un buen agregador más adelante.

## 4. Condiciones de uso

### Strava
Texto oficial: [API Policy](https://www.strava.com/legal/api_policy), leído el 23/12/2026.

| Lo que pide el encargo | Lo que dicen las condiciones | Cláusula |
|---|---|---|
| Alimentar al AI Coach | Prohibido desarrollar, evaluar u **operar** una IA con sus datos o derivados, incluido pasarlos por la ventana de contexto | §5.3 |
| Alimentar análisis, carga y predicción | Prohibido tratarlos para análisis o para obtener conclusiones | §5.4 |
| Unir una actividad de Garmin y otra de Strava | No se pueden combinar con otros datos de clientes | §5.4 |
| Conservar el historial | Caché de 7 días como máximo | §6.2 |
| Mostrarlos al propio usuario | **Permitido**, solo a él | §2.3 |

Está por aclarar si un cálculo sin IA mostrado solo a su dueño entra en §5.4. **Hay que preguntarlo a Strava por escrito**; mientras tanto se aplica la lectura estricta.

**Alternativa:** la persona puede descargar su historial desde su cuenta de Strava e importar los archivos. Que eso quede fuera de estas condiciones es una lectura razonable, no confirmada (H).

### Garmin
- **Personal API:** uso propio, personal y no comercial. Las [preguntas frecuentes](https://developer.garmin.com/gc-developer-program/personal/personal-faq/) admiten recomendaciones de entrenamiento para uno mismo. Hay condiciones adicionales que se aceptan al crear la clave y **no se han podido leer (NV): léelas antes de aceptarlas.**
- **Pedir a cada cliente su clave personal no es una vía para vender.**
- **Programa de empresa:** revisión de la app, atribución, permiso escrito para obtener ingresos y consentimiento para IA. La copia del contrato consultada nombra a Garmin China: confirmar la de la UE.
- **SDK FIT:** no se incluye en la app; se usa `fit-file-parser` (MIT).

Corrige a [propuesta.md](propuesta.md): las rutas de la Personal API **sí** son públicas en su [documentación](https://developer.garmin.com/gc-developer-program/personal/swagger-docs/) y **sí** hay consulta de VO2max.

## 5. Arquitectura de conectores

```mermaid
flowchart LR
  subgraph Movil["Zancada en el móvil"]
    UI["Pantalla Connect"] --> SE["Motor de sincronización"]
    AR["Conector de archivos"] --> NO["Normalizar"]
    SE --> CG["Conector Garmin"]
    CG --> NO
    NO --> DU["Detectar duplicados"]
    DU --> DB[("IndexedDB")]
    DB --> MO["Motores deportivos"]
  end
  subgraph Worker["Servidor propio (Cloudflare)"]
    GW["Pasarela Garmin"]
    KV[("Clave cifrada")]
    GW --- KV
  end
  F["FIT, GPX y TCX"] --> AR
  CG <-->|"token del dispositivo"| GW
  GW <--> G["Garmin Personal API"]
```

Todos los conectores cumplen la misma interfaz, así que los motores nunca saben de qué marca viene un dato:

```js
{
  id: "garmin-personal",
  capabilities: { list, detail, file, webhook, backfillDays },
  policy: { retentionDays, analyticsAllowed, aiAllowed, mergeAllowed, commercialAllowed },
  connect(), disconnect({ deleteData }), status(),
  list({ since, cursor }),        // → { items, nextCursor }
  fetch(externalId)               // → { bytes | json, format }
}
```

**`policy` se aplica en código**, no solo en la documentación: si `aiAllowed` es falso, el AI Coach no recibe esos datos.

| Conector | analytics | IA | unir | guardar | vender |
|---|---|---|---|---|---|
| Archivo | sí | sí | sí | sin límite | sí |
| Garmin Personal | sí | sí, con aviso | sí | sin límite | **no** |
| Strava | **no** | **no** | **no** | 7 días | limitado |
| Garmin empresa | según contrato | con consentimiento | según contrato | según contrato | con permiso |

El conector de empresa cumplirá la misma interfaz y sustituirá al personal sin tocar los motores.

### Garmin Personal API: lo que usa el conector
Base `https://personal.connectapi.garmin.com`.

| Paso | Llamada |
|---|---|
| Canjear la clave | `POST /personalapitoken-service/personal-api/personal-api-key/token` con `Authorization: ApiKey …` |
| Listar | `GET /activitylist-service/activities/search/activities` con `start`, `limit`, `startDate` y `endDate` |
| Detalle | `GET /activity-service/activity/{id}` |
| Archivo original | `GET /download-service/files/activity/{id}` (ZIP) |
| VO2max | `GET /metrics-service/metrics/maxmet/daily/{inicio}/{fin}` |

El formato exacto de la respuesta del canje solo consta en una fuente de terceros. Los límites de peticiones existen, sin cifras publicadas. No hay renovación: al caducar se vuelve a canjear la clave.

### Strava: si se decide hacer
Cliente propio con `fetch` en el servidor; **stravalib no conviene** (Python, dependencias pesadas y un limitador que detiene el proceso). Permiso mínimo `activity:read`. Guardar siempre el último token de renovación, porque el anterior deja de valer. Los límites se leen de las cabeceras. El aviso de actividad se responde en menos de 2 segundos y se vuelve a consultar la actividad, porque la documentación no menciona firma. Usar `/oauth/revoke` e `id_str`.

## 6. Modelo universal de actividad

Unidades del Sistema Internacional. **`null` significa desconocido; nunca 0 ni un valor inventado.**

```js
{
  schema: 1,
  id: "uuid", userId: "local",
  sport: "run",                       // run | trail | treadmill | walk | other
  startUtc, tzOffsetMin, localDate,   // tzOffsetMin es null si no se sabe
  elapsedS, timerS, movingS,          // tres duraciones distintas
  distanceM, ascentM, descentM,
  avgSpeedMps, maxSpeedMps,           // el ritmo se calcula al mostrar
  avgHrBpm, maxHrBpm,
  avgCadenceSpm, maxCadenceSpm,       // siempre pasos por minuto, los dos pies
  avgPowerW, caloriesKcal,
  dynamics: { stepLengthM, verticalOscillationMm, groundContactMs },
  vendor: { vo2max, trainingEffect }, // cálculos del fabricante, sin mezclar
  laps: [{ i, kind, startOffsetS, elapsedS, timerS, distanceM, avgHrBpm, avgCadenceSpm, ascentM }],
  streamsRef: null,                   // tiempo, GPS, altitud, pulso…, guardados aparte
  sources: [{ provider, externalId, format, fileSha256, fileRef, importedAt, parser, policy }],
  fieldSource: { distanceM: 0 },      // de qué fuente sale cada campo
  quality: { crcOk, gaps, gpsMissing, distanceDerived, ascentDerived, warnings: [] },
  user: { rpe, feel, pain, zones, notes, sessionDate }
}
```

`laps` cubre vueltas y series (`kind`: `auto`, `manual` o `work`); los parciales por kilómetro se calculan desde los datos por segundo.

**Conversiones que suelen fallar**
- Cadencia: FIT y TCX la dan **por pierna** (×2); el JSON de Garmin ya viene en pasos por minuto. En GPX varía: comprobar por rango.
- Longitud de zancada: milímetros en FIT, centímetros en el JSON de Garmin.
- `startTimeGMT` de Garmin llega sin la «Z»: añadirla.

**Dónde se guarda:** actividades, series y archivos en IndexedDB. El registro actual (`S.log`) se mantiene como está y enlaza con `activityIds`, sin sustituirlo.

## 7. Duplicados

| Orden | Comprobación | Resultado |
|---|---|---|
| 1 | Mismo proveedor e identificador externo | Actualizar |
| 2 | Mismo archivo (SHA-256) | Ignorar |
| 3 | Misma huella FIT: fabricante, producto, número de serie y hora de creación | Misma actividad |
| 4 | Mismo deporte, inicio a ≤ 120 s, duración a ±3 % (mínimo 30 s) y distancia a ±3 % (mínimo 100 m) | Misma actividad |
| 5 | Coinciden duración y distancia, y la hora difiere en múltiplos de 15 minutos | Preguntar (zona horaria) |
| 6 | Coincide solo en parte | Preguntar |

Los umbrales son una propuesta sin calibrar (H).

- **Fusionar no borra:** se conservan todas las fuentes y `fieldSource` dice cuál se usa. Prioridad: FIT original, API del fabricante, TCX, GPX, manual. Se puede deshacer.
- **Lo que escribe el corredor manda:** esfuerzo, molestias y notas no se sobrescriben.
- **Primero se busca el registro manual de ese día**, para no contar dos veces la misma carrera.
- **Solo se fusionan fuentes con `mergeAllowed`.** Una actividad de la API de Strava no se une a otra de Garmin. El diseño admite varias fuentes por actividad, así que se activaría si Strava lo autorizase.

## 8. Sincronización

```mermaid
sequenceDiagram
  actor C as Corredor
  participant S as Motor de sincronización
  participant W as Servidor propio
  participant G as Garmin
  participant D as IndexedDB
  C->>S: Sincronizar (o abrir la app)
  S->>D: Leer cursor y estado
  S->>W: Lista desde el cursor menos 7 días
  W->>W: ¿Token vigente? Si no, canjear la clave
  W->>G: Lista de actividades (paginada)
  G-->>W: Resultados o error
  W-->>S: Página y siguiente cursor
  loop Cada actividad nueva o cambiada
    S->>W: Pedir archivo original
    W->>G: Descargar ZIP
    G-->>W: ZIP
    W-->>S: Archivo
    S->>S: Leer, normalizar y buscar duplicados
    S->>D: Guardar actividad y fuente
  end
  S->>D: Avanzar el cursor
  S-->>C: Resumen de la sincronización
```

- **Primera vez:** últimas 12 semanas, y más historial si se pide.
- **Automática:** al abrir la app si han pasado más de 6 horas. Una web instalada no puede sincronizar cerrada de forma fiable, y Garmin Personal no avisa. Una tarea programada en el servidor lo permitiría, a cambio de guardar allí tus actividades: no se recomienda al principio.
- **El cursor avanza solo cuando la página queda guardada.** Si se corta, se repite sin duplicar.

| Problema | Respuesta |
|---|---|
| Token caducado (401) | Canjear una vez y repetir. Si falla, «Clave caducada» |
| Demasiadas peticiones (429) | Respetar el tiempo indicado, o esperar cada vez más |
| Fallo del proveedor (5xx) o de red | Hasta 3 intentos con espera creciente |
| Archivo ilegible | Apartarlo, seguir con los demás y enseñarlo |
| Clave a punto de caducar | Avisar 7 días antes |

Estados: `desconectado`, `conectado`, `sincronizando`, `limitado`, `requiere_atención`. Se guardan las 50 últimas sincronizaciones, sin tokens ni datos de salud.

## 9. Pantalla Zancada Connect

En **Ajustes > Zancada Connect**, con las tarjetas y botones actuales:

- **Archivos:** botón «Importar actividad» (FIT, GPX, TCX), con varios a la vez y vista previa antes de guardar.
- **Garmin Connect:** estado, última sincronización, actividades importadas, caducidad de la clave, «Sincronizar», «Ver errores» y «Desconectar».
- **Strava:** «No disponible para el entrenador», con el motivo y cómo importar los archivos.
- **Permisos:** qué se lee de cada servicio, y si se usan el GPS y los datos de salud. Ambos apagados al principio.
- **Al desconectar:** elegir entre conservar o borrar lo importado.

## 10. Uso por los motores

Los motores leen actividades normalizadas; nunca al proveedor. Ver [ZANCADA_TARGET_ARCHITECTURE.md](ZANCADA_TARGET_ARCHITECTURE.md).

Una actividad importada **completa** el registro del día (distancia, tiempo), pero **no inventa la sensación**: la app la pregunta. El plan solo cambia por el camino que ya existe: cierre de semana, `evaluateWeek` y `rebuildPlan`.

## 11. Seguridad y privacidad

- **La clave de Garmin vive en el servidor, no en la app.** Es más seguro que la idea inicial de IndexedDB: todas tus apps de GitHub Pages comparten origen y podrían leerla. Recomendado: guardarla tú como secreto con `wrangler secret put`, de modo que nunca pase por la app ni por el chat.
- El móvil se identifica con un token aleatorio; el servidor guarda solo su hash, como en Táper.
- Servidor **separado del de Táper**, con orígenes permitidos, límite de peticiones y lista cerrada de rutas de Garmin.
- Los registros nunca incluyen cabeceras, tokens, coordenadas ni datos de salud.
- GPS fuera de las copias salvo que se pida, y **nunca** hacia la IA.
- Los archivos importados se tratan como no fiables: tamaño máximo, comprobación de integridad y textos escapados.
- Hoy hay un solo usuario por móvil. Si algún día hay cuentas, cada dato se aísla por `userId` y hace falta revisión legal: son datos de salud (RGPD).

## 12. Plan de implementación

| Etapa | Contenido | Necesita de ti | Criterio de aceptación |
|---|---|---|---|
| **C1. Base** | IndexedDB, modelo, normalización, duplicados y varias carreras por día | Nada | Tests con datos de ejemplo; el registro y el plan actuales no cambian |
| **C2. Archivos** | Importar FIT, GPX y TCX, y pantalla Connect | Dos o tres archivos tuyos para probar | Importar dos veces no duplica; un archivo roto no rompe nada; funciona sin conexión |
| **C3. Garmin personal** | Servidor propio, conector y sincronización | Crear la clave y autorizar el despliegue | Con un Garmin simulado pasan caducidad, límites, cortes y paginación. Luego, prueba real |
| **C4. Strava** | Solo si Strava confirma por escrito el uso previsto | Consultar a Strava y pagar su suscripción | – |
| **C5. Garmin empresa** | Cuando haya producto y empresa | Solicitud | Sustituye al personal sin tocar motores |

**Tests:** archivos sintéticos o de licencia libre, nunca tus recorridos reales en un repositorio público. Los proveedores se simulan. Casos: cambio de hora, medianoche, dos carreras en un día, cinta sin GPS, pausa larga, vueltas manuales, campos ausentes y archivo cortado.

### Lo que cambió al implementar C1 y C2

- El identificador sale del contenido del archivo, no al azar: importar dos veces da el mismo.
- Cada fuente guarda sus propios datos, y así se puede separar una unión equivocada.
- Los permisos (`policy`) aún no están en código: hoy solo existe el conector de archivos, que lo permite todo. **Hay que añadirlos antes de cualquier otro conector.**
- El recorrido y el archivo original no se guardan salvo que se active.
- El registro sigue teniendo una entrada por día, que suma las actividades de ese día.
- Se leen también `.zip` y `.gz`.
- No hay historial de sincronizaciones: llegará con Garmin.

## 13. Pendiente de verificar

- Condiciones adicionales de Garmin Personal y la respuesta real del canje.
- Si el archivo de Garmin viene completo; un medio lo pone en duda.
- Alcance de §5.4 de Strava para cálculos sin IA.
- Contrato de Polar y versión europea del de Garmin.
- Los umbrales de duplicados, con datos reales.
