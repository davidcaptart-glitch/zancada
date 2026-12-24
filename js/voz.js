/* Zancada · voz: solo en la app de Android. El reloj avisa, el móvil lo dice y baja la música (android/, docs/ZANCADA_VOZ.md).
   En el navegador no se enseña: con la pantalla apagada no puede hablar. */
"use strict";

function voiceState() { try { return NATIVE ? JSON.parse(NATIVE.estado()) : null; } catch (e) { return null; } }
function voiceCard(s) {
  const v = voiceState();
  if (!v || !(v.activa || (s && s.km && s.date === todayISO() && !logOn(S.log, s.date)))) return "";
  return `<section class="card" id="v-card"><p class="eyebrow">Por los auriculares</p><h3>${v.activa ? "La voz está activa" : "¿Te guío con la voz?"}</h3>
    ${v.activa ? `<dl class="sum"><dt>Reloj</dt><dd>${esc(v.reloj)}</dd><dt>Voz</dt><dd>${esc(v.voz)}</dd><dt>Último aviso</dt><dd>${esc(v.ultimo)}</dd></dl>${v.reloj.startsWith("Conectado") ? `<p class="help">Ya puedes apagar la pantalla y empezar en el reloj.</p>` : ""}`
    : `<p class="small muted">Te digo si vas rápido o lento, y si te sales de la zona. La música baja mientras hablo y luego vuelve. Lleva el móvil encima.</p>`}
    <button type="button" class="btn ${v.activa ? "" : "primary "}block" data-voz="${v.activa ? "off" : "on"}">${v.activa ? "Parar la voz" : "Activar la voz"}</button></section>`;
}
function voiceSettings() {
  const v = voiceState();
  if (!v) return "";
  return `<section class="card"><h3>Voz en los auriculares</h3><p class="small muted">Los avisos salen de Zancada en el reloj, con Garmin Connect instalado en este móvil. Se activa en Hoy.</p>
    <label class="check"><input type="checkbox" id="v-km"${v.km ? " checked" : ""}><span>Decir cada kilómetro<br><span class="muted small">Ritmo medio y pulso</span></span></label>
    <div class="stack"><button type="button" class="btn block" data-voz="test">Oír un aviso</button><button type="button" class="btn block" data-voz="minute">Prueba de un minuto</button></div>
    <p class="help">Pon música, pulsa la prueba y apaga la pantalla: oirás un aviso cada 15 segundos.</p></section>`;
}
/* ---------- Versiones nuevas: la app las baja y las instala sola (android/.../Actualiza.java) ---------- */
function updateBody(v) {
  const give = `<button type="button" class="btn ${v.nueva ? "primary " : ""}block" data-voz="update">${!v.permiso ? "Dar permiso para actualizarse" : v.nueva ? "Actualizar ahora" : "Buscar versión nueva"}</button>`;
  return `${v.nueva ? `<p>La versión ${esc(String(v.nueva))} está lista.${v.permiso ? " Se pone sola al salir de la app. Si la pones ahora, Zancada se cierra: ábrela otra vez." : ""}</p>` : ""}
    ${v.permiso ? "" : `<p class="small muted">Android te pide permitirlo una vez. Después Zancada se actualiza sola y tus datos se quedan.</p>`}
    ${v.estado ? `<p class="small muted" role="status">${esc(v.estado)}</p>` : ""}${give}`;
}
function updateCard() {        // en Hoy, solo si hay algo que hacer
  const v = voiceState();
  return v && v.nueva ? `<section class="card adj"><p class="eyebrow">Versión nueva</p>${updateBody(v)}</section>` : "";
}
function updateSettings() {
  const v = voiceState();
  return v ? `<section class="card"><h3>Actualizaciones</h3><div id="u-body">${updateBody(v)}</div></section>` : "";
}
// ¿Se puede cerrar la app sin perder nada a medio escribir?
function nativeIdle() { return !R && !K && !C && !document.body.classList.contains("wizard"); }
// La llama la app cuando cambia algo. Solo toca la tarjeta: no borra lo que estés escribiendo
function voiceChanged() {
  const up = document.getElementById("u-body"), hoy = document.getElementById("u-hoy");
  if (up) up.innerHTML = updateBody(voiceState());
  if (hoy) hoy.innerHTML = updateCard();
  const el = document.getElementById("v-card");
  if (!el || !S.plan) return;
  const focus = el.contains(document.activeElement);
  el.outerHTML = voiceCard(sessionOn(S.plan, selectedDay || todayISO())) || `<section id="v-card" hidden></section>`;
  const b = focus && document.querySelector("#v-card button");
  if (b) b.focus();
}
// Botón Atrás del móvil: true si había algo que cerrar
function nativeBack() {
  if (document.body.classList.contains("wizard")) {
    const b = document.querySelector('[data-wz="back"], [data-wz="cancel"]');
    if (b) b.click();
    return !!b;
  }
  if (R || K || C) { R = null; K = null; C = null; }
  else if (currentTab !== "hoy") currentTab = "hoy";
  else return false;
  render(); window.scrollTo(0, 0);
  return true;
}
if (typeof document !== "undefined" && NATIVE) {
  document.addEventListener("click", e => {
    const b = e.target.closest("[data-voz]"), k = b && b.dataset.voz;
    if (k === "on" || k === "off") NATIVE.voz(k === "on");
    else if (k === "update") NATIVE.actualiza();
    else if (k) NATIVE.prueba(k === "minute");
  });
  document.addEventListener("change", e => { if (e.target.id === "v-km") NATIVE.cadaKm(e.target.checked); });
}
