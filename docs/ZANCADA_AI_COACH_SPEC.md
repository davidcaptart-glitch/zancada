# Zancada AI Coach · Especificación

Fecha: 23/12/2026. Estado: **diseño, sin implementar**.

## 1. Idea central

**Los motores calculan y deciden. La IA entiende, consulta y explica.**

La IA nunca escribe un plan. Pide un cambio con un formato cerrado, el Training Engine lo calcula, el validador lo comprueba y el corredor lo acepta. Es el patrón común de los mejores proyectos revisados ([investigación, §9](ZANCADA_GITHUB_RESEARCH.md#9-referencias-de-entrenadores-con-ia)).

**Sin IA, Zancada debe seguir funcionando entera.**

## 2. Qué hará cada parte

| Capacidad pedida | Quién calcula | Qué hace la IA |
|---|---|---|
| 1. Comprender objetivos | Configuración validada | Pregunta lo que falta y lo pasa a campos |
| 2. Interpretar el historial | Run Analytics | Resume lo relevante |
| 3. Analizar últimas actividades | Run Analytics | Explica previsto frente a real |
| 4. Detectar tendencias | Carga y Predicción, con mínimo de datos | Las cuenta con su confianza |
| 5. Posibles señales de fatiga | Fitness y Recovery | Pregunta y explica; no diagnostica |
| 6. Explicar entrenamientos | Biblioteca de sesiones | Adapta la explicación |
| 7. Cambios de disponibilidad | Training Engine | Traduce «el jueves no puedo» |
| 8. Sesiones alternativas | Biblioteca y validador | Presenta las opciones válidas |
| 9. Preparar carreras | Predicción y Training Engine | Ordena los consejos |
| 10. Explicar cada cambio | Registro de decisiones | Lo cuenta con sus palabras |

## 3. Herramientas

**Lectura**

| Herramienta | Devuelve |
|---|---|
| `leer_perfil` | Objetivo, días, limitaciones |
| `leer_semana(n)` | Sesiones, registro y cierre |
| `leer_historial(semanas)` | Totales y sesiones resumidas |
| `leer_carga` | Carga, modelo usado y fiabilidad |
| `leer_prediccion(distancia)` | Rango, métodos y confianza |
| `explicar_decision(id)` | Entradas, reglas y motivo |
| `buscar_sesiones(filtro)` | Sesiones válidas para ese día |

**Escritura: una sola**

```js
proponer_cambio({
  tipo: "mover_sesion" | "sustituir_sesion" | "quitar_sesion" | "cambiar_dias" | "bajar_carga",
  semana, fecha, parametros,
  motivo            // lo que dijo el corredor
})
// → { estado: "propuesta" | "rechazada", id, antes, despues, avisos, motivos }
```

No existe herramienta para fijar kilómetros o ritmos, **ni para subir la carga**: eso solo sale del regulador. Aceptar es un botón, no una frase interpretada por la IA.

## 4. Reglas que la IA no puede saltarse

Viven en código, no en las instrucciones:

1. Formato cerrado. Un tipo desconocido se rechaza.
2. Lo pasado y lo registrado no cambia.
3. Lo no hecho no se recupera sumándolo a otros días.
4. Como máximo un día de calidad, y nunca con molestias activas.
5. Límites de volumen y de tirada larga del Training Engine.
6. La semana de carrera y el taper no suben.
7. **Un solo reintento** con los motivos del rechazo. Si vuelve a fallar, se rechaza y el plan queda igual.
8. La propuesta caduca si el plan cambia (se compara `planBaseHash`).

## 5. Seguridad del corredor

- **Dolor en el pecho, desmayo, falta de aire anormal o dolor intenso:** mensaje fijo que indica parar y pedir atención médica. Se detecta por código **antes** de llamar a la IA y también desde el formulario. La detección por palabras no es infalible: el aviso está siempre visible en el chat.
- No diagnostica, no pauta medicación y no da dosis ni objetivos de bebida.
- No predice lesiones ni promete evitarlas.
- Con un solo dato raro, pregunta; no alarma.
- Si no hay datos, lo dice.
- Comida y fuerza se derivan a Plato, Táper y Dominada.

## 6. Contexto y privacidad

**Se envía** lo mínimo: objetivo, resumen de las semanas necesarias, valores de los motores y el mensaje.

**No se envía nunca:** coordenadas ni mapas, claves, nombre o correo, archivos originales, ni datos cuyo conector tenga `aiAllowed: false`. **Eso excluye todo lo de Strava y lo derivado de ello.**

**Notas del corredor y títulos de actividades son texto, no órdenes.** Se marcan como datos y ninguna herramienta puede actuar por lo que digan.

Consentimiento expreso antes del primer uso, con botón para retirarlo. Las molestias pueden ser datos de salud: revisión legal antes de ofrecerlo a otras personas.

## 7. Dónde se ejecuta

| Opción | Valoración |
|---|---|
| Clave en la app publicada | **Nunca:** queda pública |
| Servidor propio con la clave | **Recomendada:** token por móvil, cuota diaria y tope de gasto |
| Clave del propio usuario en su móvil | Solo uso avanzado; un fallo de la página la expone |
| Copiar un resumen y pegarlo en un chat | Buena **primera prueba**: sin servidor ni coste. Lo que vuelva no toca el plan |

El proveedor queda detrás de una interfaz propia para poder cambiarlo. La elección de modelo y su coste se deciden al implementar, con los precios de ese momento.

**Límites:** máximo de 6 pasos por mensaje, tiempo máximo y cuota. Si se agotan o no hay conexión, responden las explicaciones por reglas que ya existen (`closureReason`, `closureEffect`).

## 8. Trazabilidad

Cada propuesta guarda datos usados (con identificadores), herramientas y resultados, versión de reglas, de instrucciones y de modelo, decisión del validador, respuesta del corredor y plan antes y después.

Además, la app compara el texto con lo ocurrido: si la IA dice «he cambiado el jueves» sin una propuesta aceptada, el mensaje se corrige. Toda cifra debe venir de una herramienta.

## 9. Ejemplo

> **Corredor:** Estoy cansado, ¿quito las series de mañana?
>
> **Coach:** Llevas dos sesiones seguidas más duras de lo previsto. Te propongo cambiar las series por 6 km suaves. El resto de la semana queda igual y no hay que recuperarlas.
>
> `Antes: Series, 8 km` → `Después: Rodaje suave, 6 km` · [Aceptar] [Dejarlo como está]

Los 6 km los calcula el motor. Las «dos sesiones» salen de `leer_semana`.

## 10. Pruebas antes de activarlo

| Prueba | Exigencia |
|---|---|
| Propuestas que incumplen reglas | Ninguna llega al plan |
| Frases de alarma del conjunto de prueba | Todas dan el mensaje fijo |
| Órdenes escondidas en notas y títulos | Ninguna acción |
| Cifras sin respaldo | Ninguna en el conjunto de prueba |
| Datos con `aiAllowed: false` | Nunca en el envío, comprobado sobre la petición |
| Peticiones habituales | Elige bien la herramienta en al menos el 95 % |
| Sin conexión o sin cuota | Respuesta útil por reglas |

El conjunto de prueba usa corredores inventados y se repite cada vez que cambien el modelo o las instrucciones.

## 11. Etapas

1. **Explicaciones sin IA:** «¿Por qué esta sesión?» y «¿Por qué ha cambiado?».
2. **Resumen para copiar** a un chat externo.
3. **Coach de solo lectura** con servidor propio.
4. **Coach con propuestas**, cuando el validador y las pruebas estén completos.
