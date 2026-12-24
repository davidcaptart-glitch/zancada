/* La voz: del motor del reloj (Motor.mc) a la frase que dice el móvil (Frases.java). Necesita Java. node tests/voz.js */
"use strict";
const { execFileSync } = require("child_process"), fs = require("fs"), os = require("os"), path = require("path");
const G = require("./motor.js"), raiz = path.join(__dirname, "..");
const ZONAS = [95, 114, 133, 152, 171, 190], T = 0, D = 1, PU = 1, RI = 2;
const P = (...a) => new G.Paso(...a), motor = (...p) => new G.Motor(p, ZONAS);
const casos = [], caso = (m, frase) => casos.push([m, frase]);

// Corre y recoge cada aviso con la frase que tocaría
const corre = (m, seg, v, h) => { const sale = []; for (let k = 0; k < seg; k++) { const antes = m.paso(), q = m.avanza(m.t + 1, m.d + v, typeof h === "function" ? h(m.t) : h); if (q) sale.push(G.mensaje(q, m, antes, m.d, 140)); } return sale; };
const z2 = () => P("a", T, 600, PU, 2, 2, 2), z4 = P("b", T, 480, PU, 4, 4, 4), serie = P("c", D, 1000, RI, 330, 350, 4), libre = P("d", T, 90, 0, 0, 0, 1);
{
  const s = corre(motor(z2()), 200, 2.5, t => t < 60 ? 145 : 125);
  caso(s[0], "Más lento. Has pasado a zona 3. 145 pulsaciones."); caso(s[1], "Bien. Estás en zona 2.");
}
caso(corre(motor(z2()), 200, 2.5, 100)[0], "Más rápido. Estás en zona 1. Toca zona 2.");
caso(corre(motor(z2()), 200, 2.5, 80)[0], "Más rápido. Toca zona 2.");
caso(corre(motor(z2()), 200, 2.5, 200)[0], "Más lento. Has pasado a zona 5. 200 pulsaciones.");
caso(corre(motor(serie), 60, 3.4, 150)[0], "Más lento. Vas a 4 54.");
caso(corre(motor(serie), 60, 2.5, 150)[0], "Más rápido. Vas a 6 40.");
caso(corre(motor(P("a", T, 900, PU, 3, 4, 4)), 200, 3, 120)[0], "Más rápido. Estás en zona 2. Toca zona 3 a 4.");
const cambio = (a, b) => { const m = motor(b); return G.mensaje(G.CAMBIO, m, a, 0, null); };
caso(cambio(null, z2()), "Ahora, zona 2. 10 minutos.");
caso(cambio(z2(), z4), "Sube a zona 4. 8 minutos.");
caso(cambio(z4, z2()), "Baja a zona 2. 10 minutos.");
caso(cambio(z2(), serie), "Sube a ritmo entre 5 30 y 5 50. 1 kilómetro.");
caso(cambio(serie, libre), "Ahora, a tu aire. 1 minuto y 30 segundos.");
caso(cambio(null, P("x", D, 13500, PU, 2, 3, 2)), "Ahora, zona 2 a 3. 13,5 kilómetros.");
caso(cambio(null, P("x", D, 400, RI, 300, 305, 2)), "Ahora, ritmo entre 5 justos y 5 cero 5. 400 metros.");
{ const m = motor(z2()); m.t = 1860; caso(G.mensaje(G.KILOMETRO, m, null, 5003, 141), "Kilómetro 5. Ritmo medio, 6 12. 141 pulsaciones."); }
{ const m = motor(z2()); m.t = 400; caso(G.mensaje(G.KILOMETRO, m, null, 1001, null), "Kilómetro 1. Ritmo medio, 6 40. "); }
caso(corre(motor(P("a", T, 30, PU, 2, 2, 2)), 40, 2.5, 125)[0], "¡Objetivo cumplido! Buen trabajo.");
{ const m = motor(z2()); caso(G.mensaje(m.salta(), m, null, 0, null), "Sesión acabada."); }
caso(G.mensaje(G.PAUSA, motor(z2()), null, 0, null), "En pausa."); caso(G.mensaje(G.SIGUE, motor(z2()), null, 0, null), "Seguimos.");
caso({ q: 99 }, "null"); caso({}, "null");

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "zv-")); let sale;
try {
  execFileSync("javac", ["-encoding", "UTF-8", "-d", dir, path.join(raiz, "android/app/src/main/java/app/zancada/Frases.java"), path.join(raiz, "android/app/src/main/java/app/zancada/Escucha.java"), path.join(__dirname, "DiFrases.java")]);
 // La puerta: qué acepta y qué no
  execFileSync("java", ["-cp", dir, "app.zancada.DiFrases", "puerta"], { stdio: ["ignore", "inherit", "inherit"] });
  sale = execFileSync("java", ["-cp", dir, "app.zancada.DiFrases"], { input: casos.map(([m]) => Object.entries(m).map(([k, v]) => k + "=" + v).join(";") || "vacio").join("\n") + "\n" }).toString("utf8").split(/\r?\n/);
} finally { fs.rmSync(dir, { recursive: true, force: true }); }
const mal = casos.map(([m, f], i) => sale[i] === f ? null : `${JSON.stringify(m)}\n     sale:   ${sale[i]}\n     espera: ${f}`).filter(Boolean);
if (casos.some(([m]) => Object.values(m).some(v => !Number.isInteger(v)))) mal.push("Hay valores que no son enteros");
// El reloj llama a la misma puerta en la que escucha el móvil
const url = fs.readFileSync(path.join(raiz, "reloj/source/Voz.mc"), "utf8").match(/MOVIL = "([^"]+)"/)[1], puerto = fs.readFileSync(path.join(raiz, "android/app/src/main/java/app/zancada/Escucha.java"), "utf8").match(/PUERTO = (\d+)/)[1];
if (url !== `http://127.0.0.1:${puerto}/aviso`) mal.push("El reloj y el móvil no usan la misma puerta");
console.log(`Voz: ✓ ${casos.length + 2 - mal.length} comprobaciones · ✗ ${mal.length} fallos`); mal.forEach(x => console.log(" ✗ " + x));
process.exit(mal.length ? 1 : 0);
