# Zancada para Android, con voz

Estado: **prueba. Funciona con el simulador del reloj y un emulador de Android. Falta el reloj, el móvil y Spotify reales.** 24/12/2026.

Es una sola app: Zancada entera (los mismos `index.html`, `css/` y `js/`, copiados al compilar) más la voz. El reloj decide el aviso y se lo manda a `http://127.0.0.1:17381`, que Garmin Connect entrega dentro del mismo móvil; la app lo dice por los auriculares, baja la música mientras habla y la devuelve.

| Pieza | Qué hace |
|---|---|
| `reloj/source/Motor.mc`, `mensaje()` | Qué ha pasado y con qué datos (zona, pulso, ritmo, paso) |
| `reloj/source/Voz.mc` | Lo manda al móvil a través de Garmin Connect. Uno cada vez; si se atasca, solo espera el último |
| `js/voz.js` | Tarjeta en Hoy, opciones en Ajustes y botón Atrás |
| `android/.../Principal.java` | Enseña la web de dentro y le da la voz, los archivos y el tema |
| `android/.../Escucha.java` | Recibe los avisos. Solo atiende al propio móvil y rechaza lo que venga de una página web |
| `android/.../Actualiza.java` | Baja, comprueba e instala las versiones nuevas |
| `android/.../Frases.java` | Convierte el mensaje en frase |
| `android/.../Voz.java` | Pide a Android que baje la música, habla y la devuelve |
| `android/.../Servicio.java` | Sigue activo con la pantalla apagada y escucha al reloj |

- Un aviso con más de 15 segundos no se dice. En una llamada, tampoco.
- Sin móvil, el reloj funciona igual que antes.
- La voz se apaga sola tras 3 horas sin avisos.
- Internet solo se usa para el buzón del reloj y las versiones nuevas. La app usa la dirección de la web publicada porque el buzón solo acepta esa, pero no la descarga: cada cambio en la web necesita una versión nueva de la app.
- Los datos van aparte de los del navegador. Se pasan con **Guardar copia** y **Cargar mi copia**; el reloj hay que desvincularlo en la web y vincularlo aquí. Los recorridos no van en la copia.
- Con Plato, lo mismo: no se ven entre sí y se pasa el archivo desde Ajustes.
- No lleva la librería de Garmin, que no se puede redistribuir. Por eso la app se puede descargar desde la página.

## Versiones nuevas

Al abrirse, la app mira `landing/version.json` como mucho cada 3 horas. Si hay una versión mayor, baja `landing/zancada.apk`, comprueba su huella y la instala al salir de la app. No lo hace con la voz activa ni con un formulario abierto. Android pide permiso una vez («Instalar apps desconocidas»). Desde Android 12 no vuelve a preguntar; en Android 10 y 11 hay que confirmar cada versión.

**La clave de firma está en `android/firma.jks` y `android/firma.properties`, solo en este ordenador y fuera de GitHub. Hay que guardar una copia:** sin ella, las apps instaladas no aceptan más versiones y habría que desinstalar.

Para publicar: subir `APP_VERSION`, `?v=` y `VERSION` de `sw.js`, y después `node android/prepara.js`. `tests/run.js` avisa si se olvida.

## Compilar y probar

```
node android/prepara.js     # Gradle 8.14, Java 17 y Android SDK 36. Deja la app en landing/
node tests/voz.js           # del motor del reloj a la frase, y qué acepta la app
```

El reloj se compila con `monkeyc` (o `java -Dfile.encoding=UTF-8`): sin UTF-8 los acentos salen como «?».

Con el simulador del reloj basta con activar la voz en el emulador y `adb forward tcp:17381 tcp:17381`. Para probar una actualización: `gradle assembleDebug -PversionDePrueba=90`, servir ese APK con su `version.json` y abrir la versión `debug` con `--es sitio http://10.0.2.2:PUERTO/`.
