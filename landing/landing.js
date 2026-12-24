/* Zancada · página de descarga: pestañas por dispositivo y botón de instalar. */
"use strict";
(() => {
  const $ = id => document.getElementById(id);

  // Pestañas: empieza por el dispositivo de quien la mira
  const tabs = [...document.querySelectorAll('[role="tab"]')];
  const pick = t => tabs.forEach(x => {
    x.setAttribute("aria-selected", x === t ? "true" : "false"); x.tabIndex = x === t ? 0 : -1;
    $(x.getAttribute("aria-controls")).hidden = x !== t;
  });
  tabs.forEach((t, i) => {
    t.addEventListener("click", () => pick(t));
    t.addEventListener("keydown", e => {
      const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (d) { const n = tabs[(i + d + tabs.length) % tabs.length]; pick(n); n.focus(); }
    });
  });
  const ua = navigator.userAgent, ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  pick($(ios ? "t-iphone" : /Android/.test(ua) ? "t-android" : "t-pc"));

  // Android descarga la app. En ordenador, el navegador deja instalar la web desde aquí. En iPhone se siguen los pasos
  const android = /Android/.test(ua), apk = $("apkBtn"), btn = $("installBtn"), open = $("openBtn");
  if (ios) { apk.hidden = $("apkInfo").hidden = true; open.classList.remove("ghost"); }
  fetch("version.json", { cache: "no-store" }).then(r => r.json()).then(v => { $("apkInfo").textContent = `Versión ${Number(v.version)} · ${(v.bytes / 1e6).toFixed(1).replace(".", ",")} MB · Android 10 o posterior`; }).catch(() => { /* se descarga igual */ });
  let offer = null;
  const ready = () => { btn.hidden = true; };
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("../sw.js", { scope: "../" }).catch(() => { /* se puede abrir igual */ });
  addEventListener("beforeinstallprompt", e => { e.preventDefault(); if (android) return; offer = e; btn.hidden = false; apk.classList.add("ghost"); });
  btn.addEventListener("click", async () => {
    if (!offer) return;
    offer.prompt();
    await offer.userChoice.catch(() => null);
    offer = null; ready();
  });
  addEventListener("appinstalled", () => { ready(); $("installed").hidden = false; });
})();
