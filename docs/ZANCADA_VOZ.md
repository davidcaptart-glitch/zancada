# Zancada para Android, con voz

Estado: **prueba. Funciona con el simulador del reloj y un emulador de Android. Falta el reloj, el móvil y Spotify reales.** 24/12/2026.

Es una sola app: Zancada entera (los mismos `index.html`, `css/` y `js/`, copiados al compilar) más la voz. El reloj decide el aviso y lo manda al móvil; el móvil lo dice por los auriculares, baja la música mientras habla y la devuelve.

| Pieza | Qué hace |
|---|---|
| `reloj/source/Motor.mc`, `mensaje()` | Qué ha pasado y con qué datos (zona, pulso, ritmo, paso) |
| `reloj/source/Voz.mc` | Lo manda por Bluetooth. Uno cada vez; si se atasca, solo espera el último |
| `js/voz.js` | Tarjeta en Hoy, opciones en Ajustes y botón Atrás |
| `android/.../Principal.java` | Enseña la web de dentro y le da la voz, los archivos y el tema |
| `android/.../Frases.java` | Convierte el mensaje en frase |
| `android/.../Voz.java` | Pide a Android que baje la música, habla y la devuelve |
| `android/.../Servicio.java` | Sigue activo con la pantalla apagada y escucha al reloj |

- Un aviso con más de 15 segundos no se dice. En una llamada, tampoco.
- Sin móvil, el reloj funciona igual que antes.
- La voz se apaga sola tras 3 horas sin avisos.
- Internet solo se usa para el buzón del reloj. La app usa la dirección de la web publicada porque el buzón solo acepta esa, pero no la descarga: cada cambio en la web necesita compilar e instalar de nuevo.
- Los datos van aparte de los del navegador. Se pasan con **Guardar copia** y **Cargar mi copia**; el reloj hay que desvincularlo en la web y vincularlo aquí. Los recorridos no van en la copia.
- Con Plato, lo mismo: no se ven entre sí y se pasa el archivo desde Ajustes.
- **No publicar el APK ni subirlo al repositorio:** incluye la librería de Garmin, y su licencia no permite redistribuirla.
- La librería necesita `kotlin-stdlib` aunque no lo declara. Desde el simulador, los mensajes llegan sin identificador de app.

## Compilar y probar

```
cd android && gradle assembleRelease      # Gradle 8.14, Java 17 y Android SDK 36
node tests/voz.js                         # del motor del reloj a la frase
```

El reloj se compila con `monkeyc` (o `java -Dfile.encoding=UTF-8`): sin UTF-8 los acentos salen como «?».

Con el simulador: instalar la versión `debug`, `adb shell am start -n app.zancada/.Principal --ez simulador true`, `adb forward tcp:7381 tcp:7381` y, en el simulador, **adb Connection > Start**.
