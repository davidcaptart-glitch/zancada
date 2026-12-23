# Zancada en el reloj (Garmin Venu Sq)

Estado: **diseño, sin programar.** 23/12/2026.

## Qué hará

- Mostrar la sesión del día por pasos: qué toca, cuánto falta, ritmo y pulso.
- Botón de acción: empezar, pausar y reanudar la misma carrera. Al pausar: seguir, guardar o descartar (con confirmación).
- Botón Atrás: siguiente paso.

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

- Avisa si llevas fuera unos 10 s seguidos por ritmo o 20 s por pulso, y no repite antes de 45 s.
- El ritmo se mide con la media de unos 15 s, porque el GPS da saltos.
- El pulso tarda en subir: no se avisa por debajo durante el primer minuto y medio de un paso, ni en series muy cortas.
- Nada de avisos en pausa.

## Límites del Venu Sq

- Connect IQ 3.3, pantalla de 240 × 240. Admite vibración; no figura entre los que emiten tonos desde una app.
- La música se maneja con los controles del reloj, no desde la app.
- Si se sale de la app, la carrera no se puede continuar después.

## Orden

1. Sesiones de ejemplo en el simulador: pantallas, pausa y avisos, con pulso y ritmo simulados.
2. Copia por USB y prueba corriendo.
3. Recibir la sesión del día (servidor privado).

Hace falta instalar el programa de desarrollo de Garmin en el ordenador. La descarga, las condiciones y la cuenta son cosa del usuario.
