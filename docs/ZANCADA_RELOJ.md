# Zancada en el reloj (Garmin Venu Sq)

Estado: **el camino completo (app → reloj → app) funciona con el simulador, y el buzón está publicado. Falta probarlo en el reloj real.** 23/12/2026.

## De la app al reloj y vuelta

1. En «Hoy», la app pregunta cómo hacer la sesión: **lineal** o **con cambios de ritmo**, propone una y dice por qué. También se elige qué vigila el reloj: pulso, ritmo (si hay marca) o lo mejor en cada parte.
2. «Enviar al reloj» la deja en el buzón. Al abrir Zancada en el reloj, sale la primera.
3. El reloj guía cada parte, avisa y, al terminar, dice «¡Objetivo!».
4. Al guardar, el resumen vuelve a la app como actividad y pregunta cómo te fue. Con eso se ajusta el plan, por las reglas de siempre.

Sin conexión, el resumen se queda en el reloj y sale la próxima vez que se abre la app con el móvil cerca.

Qué se propone:

- Día de calidad o con rectas: cambios de ritmo, los del plan.
- Rodaje suave: lineal. Se pueden elegir cambios suaves (de 3 a 5 ratos de 1 min en Z3, mismos kilómetros), salvo en descarga o afinado, con molestias o limitaciones, junto a un día exigente o si la semana ya tiene un día con cambios.
- Tirada larga y carrera: seguida.

Elegir una forma no cambia el plan. El reloj usa las zonas de pulso de su propio perfil.

## Qué hará

- Mostrar la sesión del día por pasos: qué toca, cuánto falta, ritmo y pulso.
- Deslizando arriba o abajo: tiempo, distancia, ritmo medio y pulso medio.
- Al completar la sesión: «¡Objetivo!» con el resumen. Si se saltó algún paso, «Sesión acabada».
- Botón de acción: empezar, pausar y reanudar la misma carrera. Al pausar: seguir, guardar o descartar (con confirmación).
- Botón Atrás: siguiente paso. En pausa, abre el menú.
- Corriendo, tocar la pantalla no hace nada, para que un roce no salte un paso.
- Si la app se cierra con una carrera a medias, la guarda.

## Avisos con vibración y pantalla

| Cuándo | Qué dice la pantalla | Vibración |
|---|---|---|
| Por encima del objetivo | «Baja» y el valor actual junto al objetivo | Dos toques cortos |
| Por debajo del objetivo | «Sube» y el valor actual junto al objetivo | Un toque largo |
| Has vuelto al objetivo | «Bien» | Un toque corto |
| El paso siguiente pide otra zona | «Ahora, sube a Z4» o «Ahora, baja a Z2» | Tres toques |

- Cada paso tiene **un solo objetivo**: zona de pulso o ritmo. Por defecto, pulso en rodajes y tirada larga, y ritmo en series y umbral. Así no llegan dos avisos que se contradigan.
- Sin marca reciente no hay ritmos: se usan solo las zonas de pulso.
- Un indicador fijo enseña si vas por debajo, dentro o por encima, con texto además de color.

Reglas para que no sea pesado (valores propios, se ajustarán corriendo):

- Al empezar un paso o volver de una pausa hay un margen sin avisos: 20 s, o 60 s si el pulso tiene que bajar.
- Avisa si llevas fuera unos 10 s seguidos por ritmo o 20 s por pulso, y no repite el mismo aviso antes de 45 s. Si pasas de ir por encima a ir por debajo, no espera.
- «Bien» sale tras 3 s seguidos dentro del objetivo.
- El ritmo se mide con la media de unos 15 s, porque el GPS da saltos.
- El pulso tarda en subir: no se avisa por debajo durante el primer minuto y medio de un paso, ni en series muy cortas.
- Nada de avisos en pausa.

## Límites del Venu Sq

- Connect IQ 3.3, pantalla de 240 × 240. Admite vibración; no figura entre los que emiten tonos desde una app.
- Garmin no deja que una app como esta maneje la música. Se hace con los controles del reloj: mantener pulsado el botón de acción 2 segundos y entrar en música. **Falta comprobar** en el reloj que la carrera sigue grabando con ese menú abierto.
- Si se sale de la app, la carrera no se puede continuar después.

## Archivos

| Archivo | Qué contiene |
|---|---|
| `reloj/source/Motor.mc` | Pasos, objetivos y reglas de los avisos |
| `reloj/source/Sesiones.mc` | Pasos que llegan de la app y cuatro sesiones de ejemplo |
| `reloj/source/Carrera.mc` | Grabación, GPS, pulso y vibración |
| `reloj/source/Pantallas.mc` | Pantallas, botones y menú de pausa |
| `reloj/source/Buzon.mc` | Vincular, recibir la sesión y devolver el resumen |
| `reloj/config/` | Dirección del buzón. `config-local/`, para el simulador |
| `js/reloj.js` | En la app: preparar, enviar y recoger |
| `servidor/` | El buzón. Ver [su README](../servidor/README.md) |
| `tests/circuito.mjs`, `tests/buzon.mjs` | El camino completo y el buzón, sin red |
| `tests/reloj.js` | Prueba del motor con carreras simuladas (`node tests/reloj.js`) |

## Qué falta

- Copiar la app por USB y probarla corriendo: vibración, GPS, envío por el móvil y menú de música.

## Preparar el ordenador (lo hace el usuario)

1. Descargar el [SDK Manager de Garmin](https://developer.garmin.com/connect-iq/sdk/) y aceptar sus condiciones.
2. Abrirlo e iniciar sesión con la cuenta de Garmin Connect.
3. En **SDK**, descargar la última versión y marcarla como la que se usa. En **Devices**, descargar **Venu Sq** y, si el reloj es la edición con música, **Venu Sq Music**.

Java 17 ya está instalado; hace falta la 11 o posterior.

## Compilar

Desde `reloj/`, con la carpeta `bin` del SDK en el PATH. La clave firma la app: no se sube a GitHub y hay que conservarla.

```
openssl genrsa -out developer_key.pem 4096
openssl pkcs8 -topk8 -inform PEM -outform DER -in developer_key.pem -out developer_key.der -nocrypt
monkeyc -d venusq -f monkey.jungle -o bin/zancada.prg -y developer_key.der
connectiq
monkeydo bin/zancada.prg venusq
```

Para probar el envío en el simulador: `node servidor/local.mjs`, compilar con `-f local.jungle`, quitar **Settings > Use Device HTTPS Requirements** y, en la app en `localhost:8790`, `localStorage.setItem("zancada-buzon", "http://localhost:8788")`.

Para el reloj, copiar `zancada.prg` por USB en `GARMIN/APPS`.
