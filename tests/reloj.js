/* Prueba la lógica del reloj sin el simulador: pasa Motor.mc y Sesiones.mc a JavaScript y corre sesiones simuladas.
   No sustituye a compilar con el SDK de Garmin: aquí no se prueban pantallas, botones ni sensores.
   node tests/reloj.js */
"use strict";
const G = require("./motor.js");

let ok = 0; const mal = [];
const es = (a, b, que) => { JSON.stringify(a) === JSON.stringify(b) ? ok++ : mal.push(`${que}: sale ${JSON.stringify(a)}, se esperaba ${JSON.stringify(b)}`); };
const N = { 1: "baja", 2: "sube", 3: "bien", 4: "cambio", 5: "fin" }, ZONAS = [95, 114, 133, 152, 171, 190];
const P = (...a) => new G.Paso(...a), T = G.POR_TIEMPO, D = G.POR_DISTANCIA, PU = G.POR_PULSO, RI = G.POR_RITMO;
// Corre «seg» segundos; vel en m/s y pulso son números o funciones del tiempo. GPS = false: sin distancia
function corre(m, seg, vel, pulso, gps) {
  const v = typeof vel === "function" ? vel : () => vel, p = typeof pulso === "function" ? pulso : () => pulso, sale = [];
  let t = m.t, d = m.d;
  for (let k = 0; k < seg; k++) { t++; d += v(t); const q = m.avanza(t, gps === false ? null : d, p(t)); if (q) sale.push([t, N[q]]); }
  return sale;
}
const motor = (...pasos) => new G.Motor(pasos, ZONAS), que = l => l.map(x => x[1]);

// Zona de pulso
es(corre(motor(P("a", T, 600, PU, 2, 2, 2)), 599, 2.5, 125), [], "En zona no avisa");
es(corre(motor(P("a", T, 600, PU, 2, 2, 2)), 100, 2.5, 150), [[39, "baja"], [84, "baja"]], "Pulso alto: avisa y repite a los 45 s");
es(corre(motor(P("a", T, 600, PU, 4, 4, 4)), 120, 3.5, 140), [[109, "sube"]], "Pulso bajo: espera a que suba");
es(corre(motor(P("a", T, 600, PU, 2, 2, 2)), 200, 2.5, t => t < 60 ? 150 : 125), [[39, "baja"], [62, "bien"]], "Al volver a la zona dice «Bien» una vez");
es(corre(motor(P("a", T, 600, PU, 2, 2, 2)), 599, 2.5, t => t % 15 < 8 ? 136 : 130), [], "Entrar y salir pocos segundos no avisa");
es([114, 133].map(x => corre(motor(P("a", T, 600, PU, 2, 2, 2)), 300, 2.5, x).length), [0, 0], "Los límites de la zona cuentan como dentro");
es(corre(motor(P("a", T, 600, PU, 2, 2, 2)), 300, 2.5, null), [], "Sin pulso no avisa");
es(corre(new G.Motor([P("a", T, 600, PU, 2, 2, 2)], null), 300, 2.5, 180), [], "Sin zonas en el perfil no avisa");
es(que(corre(motor(P("a", T, 60, PU, 4, 4, 4), P("b", T, 300, PU, 2, 2, 2)), 130, 3, 160)), ["cambio"], "Tras un paso fuerte deja que el pulso baje");
es(que(corre(motor(P("a", T, 60, PU, 4, 4, 4), P("b", T, 300, PU, 2, 2, 2)), 145, 3, 160)), ["cambio", "baja"], "y si no baja, avisa");
es([140, 160].map(x => corre(motor(P("a", T, 900, PU, 3, 4, 4)), 300, 3, x).length), [0, 0], "Un objetivo puede abarcar dos zonas");
// Ritmo: 5:30-5:50 /km = 2,857-3,030 m/s
const serie = () => motor(P("s", D, 3000, RI, 330, 350, 4));
es(corre(serie(), 300, 2.95, 150), [], "A ritmo no avisa");
es(corre(serie(), 60, 3.4, 150)[0], [29, "baja"], "Demasiado rápido");
es(corre(serie(), 60, 2.5, 150)[0], [29, "sube"], "Demasiado lento");
es(corre(serie(), 300, t => 2.94 + (t % 2 ? 1.2 : -1.2), 150), [], "Los saltos del GPS no avisan");
es(corre(serie(), 200, 3.4, 150, false), [], "Sin GPS no avisa por ritmo");
es(corre(serie(), 120, 2.95, 190), [], "En un paso de ritmo el pulso no avisa");
{ // de rápido a lento: tiene que cambiar el sentido del aviso
  const a = corre(serie(), 200, t => t < 80 ? 3.4 : 2.5, 150).map(x => x[1]);
  es([a[0], a.includes("sube")], ["baja", true], "De rápido a lento cambia el aviso");
  const f = corre(serie(), 70, t => t < 35 ? 3.4 : 1, 150);
  es([que(f), f[1][0] < 60], [["baja", "sube"], true], "Al frenar en seco no dice «Bien» y avisa pronto de que suba");
}
// Pasos
{
  const m = motor(P("a", T, 60, 0, 0, 0, 2), P("b", D, 300, 0, 0, 0, 4), P("c", T, 30, 0, 0, 0, 2));
  es(corre(m, 300, 3, 140), [[60, "cambio"], [160, "cambio"], [190, "fin"]], "Pasos por tiempo y por distancia");
  es([m.paso(), m.falta(), G.faltaTexto(m), m.siguiente()], [null, 0, "", 0], "Sesión completa: nada más que avisar");
}
{
  const m = motor(P("a", T, 600, 0, 0, 0, 2), P("b", T, 60, 0, 0, 0, 2));
  corre(m, 100, 3, 140);
  es([m.salta(), m.i, m.falta(), G.faltaTexto(m)], [4, 1, 60, "1:00"], "Saltar un paso con el botón");
  corre(m, 10, 3, 140); es([m.falta(), m.salta(), m.acabada, m.saltado, m.salta()], [50, 5, true, true, 0], "y el último cierra la sesión, sin darla por cumplida");
}
{ // pausa: el margen vuelve a empezar
  const m = motor(P("a", T, 900, PU, 2, 2, 2)); corre(m, 300, 2.5, 125); m.olvida();
  es([m.i, m.falta(), corre(m, 90, 2.5, 100)], [0, 600, []], "Tras una pausa sigue donde estaba y da margen");
  es(que(corre(m, 30, 2.5, 100)), ["sube"], "y luego vuelve a vigilar");
}
// Textos
es([[null, 60], [5, 60], [500, 0], [3000, 1000]].map(x => G.media(...x)), [null, null, null, 3], "Ritmo medio");
es([G.km(0), G.km(5432)], ["0.00 km", "5.43 km"], "Distancia");
es([0, 59.9, 65, 3605].map(G.reloj), ["0:00", "0:59", "1:05", "1:00:05"], "Tiempos");
es([null, 0, 0.5, 1000 / 330, 1000 / 359.8].map(G.ritmo), ["--:--", "--:--", "--:--", "5:30", "6:00"], "Ritmos");
const z2 = P("a", T, 60, PU, 2, 2, 2), z4 = P("b", T, 60, PU, 4, 4, 4), r = P("c", D, 1000, RI, 330, 350, 4), li = P("d", T, 60, 0, 0, 0, 1);
es([[null, z2], [z2, z4], [z4, z2], [z4, r], [r, li]].map(x => G.cambioTexto(...x)), ["Ahora, Z2", "Sube a Z4", "Baja a Z2", "Ahora, 5:30-5:50", "Ahora, libre"], "Qué dice al cambiar");
es([G.faltaTexto(motor(r)), G.faltaTexto(motor(P("c", D, 400, 0, 0, 0, 4)))], ["1.00 km", "400 m"], "Lo que falta en distancia");
// Sesiones de ejemplo: completas y con las que se corre bien no hay avisos
es([G.RESUMEN.length, G.NOMBRES.length], [4, 4], "Nombres y resúmenes");
for (let n = 0; n < G.NOMBRES.length; n++) {
  const pasos = G.sesion(n), m = new G.Motor(pasos, ZONAS), sale = [];
  for (let k = 0; k < 7200 && !m.acabada; k++) {
    const p = m.paso(), v = p.objetivo === RI ? 1000 / ((p.a + p.b) / 2) : 2.6, h = p.objetivo === PU ? (ZONAS[p.a - 1] + ZONAS[p.a]) / 2 : 140;
    const q = m.avanza(m.t + 1, m.d + v, h); if (q) sale.push(N[q]);
  }
  es(m.saltado, false, "Objetivo cumplido en " + G.NOMBRES[n]);
  es(sale, [...Array(pasos.length - 1).fill("cambio"), "fin"], "Sesión de ejemplo " + G.NOMBRES[n]);
}

console.log(`Reloj: ✓ ${ok} comprobaciones · ✗ ${mal.length} fallos`);
mal.forEach(x => console.log(" ✗ " + x));
process.exit(mal.length ? 1 : 0);
