/* Compila la app de Android y la deja en la página de descarga: node android/prepara.js
   Las apps instaladas miran landing/version.json y se actualizan solas. Necesita la clave de firma (firma.jks y firma.properties). */
"use strict";
const { execSync } = require("child_process"), fs = require("fs"), os = require("os"), path = require("path"), crypto = require("crypto");
const dir = path.join(os.homedir(), ".gradle/wrapper/dists/gradle-8.14.3-all"), win = process.platform === "win32";
const local = fs.existsSync(dir) && fs.readdirSync(dir).map(d => path.join(dir, d, "gradle-8.14.3/bin", win ? "gradle.bat" : "gradle")).find(f => fs.existsSync(f));
execSync(`"${local || "gradle"}" --no-daemon -q assembleRelease`, { cwd: __dirname, stdio: "inherit" });
const apk = fs.readFileSync(path.join(__dirname, "app/build/outputs/apk/release/app-release.apk"));
const meta = JSON.parse(fs.readFileSync(path.join(__dirname, "app/build/outputs/apk/release/output-metadata.json"), "utf8")).elements[0];
fs.writeFileSync(path.join(__dirname, "../landing/zancada.apk"), apk);
fs.writeFileSync(path.join(__dirname, "../landing/version.json"), JSON.stringify({ version: meta.versionCode, bytes: apk.length, sha256: crypto.createHash("sha256").update(apk).digest("hex") }) + "\n");
console.log(`Versión ${meta.versionCode}: ${(apk.length / 1024).toFixed(0)} KB`);
