/* Pasa Motor.mc y Sesiones.mc a JavaScript y los deja como globales. Lo usan reloj.js y circuito.mjs. */
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm");
const dir = path.join(__dirname, "..", "reloj", "source");

const js = ["Motor.mc", "Sesiones.mc"].map(f => {
  let clase = false;
  return fs.readFileSync(path.join(dir, f), "utf8").split(/\r?\n/).map(l => {
    if (/^import /.test(l)) return "";
    if (/^class /.test(l)) clase = true;
    else if (/^}/.test(l)) clase = false;
    if (clase) l = l.replace(/^ {4}var /, "    ").replace(/^ {4}function initialize/, "    constructor").replace(/^ {4}function /, "    ");
    return l.replace(/^class (\w+)/, "var $1 = class").replace(/\bme\./g, "this.").replace(/^const /, "var ").replace(/slice\(1, null\)/g, "slice(1)");
  }).join("\n");
}).join("\n");
const G = globalThis;
{
  const def = (P, n, f) => Object.defineProperty(P, n, { value: f });
  def(Array.prototype, "size", function () { return this.length; });
  def(Array.prototype, "add", function (x) { this.push(x); return this; });
  def(Object.prototype, "put", function (k, v) { this[k] = v; });
  def(Number.prototype, "toNumber", function () { return Math.trunc(this); });
  def(Number.prototype, "toFloat", function () { return +this; });
  def(Number.prototype, "format", function (f) { return f === "%02d" ? String(Math.trunc(this)).padStart(2, "0") : this.toFixed(2); });
}
vm.runInThisContext(js);
module.exports = G;
