/* Zancada · configuración por pasos (bienvenida y «Cambiar configuración»).
   Nada viene precargado: todo lo dice el usuario. */
"use strict";

const LIMIT_ZONES = ["Rodilla", "Tobillo", "Gemelo", "Tendón de Aquiles", "Fascia plantar", "Espinilla", "Cadera", "Espalda"];
const MARK_DISTS = [[5, "5 km"], [10, "10 km"], [21.0975, "Media maratón"], [42.195, "Maratón"]];

let D = null;        // borrador de la configuración
let wzStep = 0;
let wzEditing = false;

function emptyDraft() {
  return {
    goal: { distKm: null, date: null, hasDate: null, custom: "" },
    level: { weeklyKm: "", longestKm: "", hasMark: null, markDist: null, markTime: "", easyPace: "" },
    volume: { unit: null, value: "", auto: null },
    days: [], longDay: null,
    limits: { zones: [], noHills: false, noIntervals: false, notes: "" },
    equipment: { watch: false, hr: false, treadmill: false, track: false },
    strength: { mode: null, days: [] }
  };
}
// De una configuración guardada al borrador (para editar)
function draftFrom(c) {
  const d = emptyDraft();
  const known = GOALS.find(g => Math.abs(g.km - c.goal.distKm) < 0.01);
  d.goal = { distKm: c.goal.distKm, date: c.goal.date, hasDate: !!c.goal.date, custom: known ? "" : String(c.goal.distKm).replace(".", ",") };
  if (!known) d.goal.distKm = "otra";
  d.level = {
    weeklyKm: String(c.level.weeklyKm), longestKm: String(c.level.longestKm), hasMark: !!c.level.mark,
    markDist: c.level.mark ? c.level.mark.distKm : null, markTime: c.level.mark ? fmtTime(c.level.mark.sec) : "",
    easyPace: c.level.easyPace ? String(c.level.easyPace) : ""
  };
  d.volume = { unit: c.volume.unit, value: String(c.volume.value), auto: !!c.volume.auto };
  d.days = c.days.slice(); d.longDay = c.longDay;
  d.limits = JSON.parse(JSON.stringify(c.limits || d.limits));
  d.equipment = Object.assign(d.equipment, c.equipment || {});
  if (c.strength) d.strength = { mode: c.strength.mode, days: (c.strength.days || []).slice() };
  // Con un mes de registro, el nivel es el de ahora, no el de cuando se hizo el plan
  const lv = currentLevel(S.log, S.plan, todayISO());
  if (lv) { d.level.weeklyKm = String(lv.weeklyKm).replace(".", ","); d.level.longestKm = String(lv.longestKm).replace(".", ","); d.fromLog = true; }
  return d;
}
function num(v) { const n = parseFloat(String(v).replace(",", ".")); return Number.isFinite(n) ? n : NaN; }

// Lo que se ha corrido en las últimas 4 semanas; null si aún no hay un mes de plan o no hay nada apuntado
function currentLevel(log, plan, today) {
  if (!plan || daysBetween(plan.start, today) < 28) return null;
  const es = log.filter(e => e.status === "done" && e.date <= today && daysBetween(e.date, today) < 28);
  return es.length ? { weeklyKm: Math.round(es.reduce((a, e) => a + e.km, 0) / 4), longestKm: Math.floor(Math.max(...es.map(e => e.km)) * 10) / 10 } : null;
}
// Borrador → configuración (o lista de errores del paso)
function draftToConfig(d) {
  const distKm = d.goal.distKm === "otra" ? num(d.goal.custom) : d.goal.distKm;
  const old = S.config && S.config.goal, cfg = {
    goal: { distKm, date: d.goal.hasDate ? (d.goal.date || "") : null, name: old && old.name && old.distKm === distKm && old.date === d.goal.date ? old.name : "" },
    level: {
      weeklyKm: num(d.level.weeklyKm), longestKm: num(d.level.longestKm),
      mark: d.level.hasMark ? { distKm: d.level.markDist, sec: parseTime(d.level.markTime) } : null,
      easyPace: d.level.easyPace ? Number(d.level.easyPace) : null
    },
    volume: { unit: d.volume.unit, value: num(d.volume.value), auto: !!d.volume.auto },
    days: d.days.slice().sort((a, b) => a - b), longDay: d.longDay,
    limits: { zones: d.limits.zones.slice(), noHills: !!d.limits.noHills, noIntervals: !!d.limits.noIntervals, notes: (d.limits.notes || "").trim().slice(0, 300) },
    equipment: Object.assign({}, d.equipment),
    strength: { mode: d.strength.mode || "propia", days: d.strength.mode === "dominada" ? d.strength.days.slice().sort((a, b) => a - b) : [] },
    races: S.config ? cleanRaces(S.config.races) : [],
    startDate: todayISO()
  };
  if (cfg.volume.auto && cfg.volume.unit) cfg.volume.value = recommendedVolume(cfg);
  return cfg;
}

/* ---------- Pasos ---------- */
const WZ = [
  {
    title: "¿Cuál es tu objetivo?",
    render: d => `
      <div class="field"><span class="lbl">Distancia</span>
        <div class="chips" data-k="goal.distKm">${GOALS.map(g => chip(g.label, g.km, d.goal.distKm === g.km)).join("")}${chip("Otra", "otra", d.goal.distKm === "otra")}</div>
        ${d.goal.distKm === "otra" ? `<div class="inline" style="margin-top:10px"><input type="text" inputmode="decimal" id="f-custom" placeholder="Distancia" value="${esc(d.goal.custom)}" aria-label="Distancia en km"><span class="muted">km</span></div>` : ""}
      </div>
      <div class="field"><span class="lbl">¿Tienes fecha de carrera?</span>
        <div class="chips" data-k="goal.hasDate">${chip("Sí", true, d.goal.hasDate === true)}${chip("No, quiero llegar a la distancia", false, d.goal.hasDate === false)}</div>
        ${d.goal.hasDate ? `<input type="date" id="f-date" style="margin-top:10px" min="${addDaysISO(todayISO(), 7)}" value="${esc(d.goal.date || "")}" aria-label="Fecha de la carrera">
          <p class="help">El plan se organiza hacia atrás desde ese día.</p>` : ""}
        ${d.goal.hasDate === false ? `<p class="help">Te digo cuándo puedes lograrlo y en qué etapas. Si faltas o tienes molestias, la fecha se mueve sola.</p>` : ""}
      </div>`,
    check: d => {
      const e = [];
      if (d.goal.distKm == null) e.push("Elige una distancia");
      if (d.goal.distKm === "otra" && !(num(d.goal.custom) >= 1 && num(d.goal.custom) <= 100)) e.push("Escribe una distancia entre 1 y 100 km");
      if (d.goal.hasDate == null) e.push("Dime si tienes fecha de carrera");
      if (d.goal.hasDate && !isISODate(d.goal.date)) e.push("Elige la fecha de la carrera");
      else if (d.goal.hasDate && daysBetween(todayISO(), d.goal.date) < 7) e.push("La carrera tiene que ser al menos dentro de una semana");
      else if (d.goal.hasDate && daysBetween(todayISO(), d.goal.date) > MAX_WEEKS * 7) e.push("Pon una fecha a menos de un año");
      return e;
    }
  },
  {
    title: "¿Cómo estás ahora?",
    render: d => `
      <p class="muted small">${d.fromLog ? "Calculado con lo que has apuntado en las últimas 4 semanas." : "Piensa en las últimas 4 semanas. Si empiezas de cero, pon 0."}</p>
      <div class="field"><label for="f-weekly">Kilómetros por semana, más o menos</label>
        <div class="inline"><input type="text" inputmode="decimal" id="f-weekly" value="${esc(d.level.weeklyKm)}" placeholder="Por ejemplo, 15"><span class="muted">km</span></div></div>
      <div class="field"><label for="f-longest">Tu carrera más larga</label>
        <div class="inline"><input type="text" inputmode="decimal" id="f-longest" value="${esc(d.level.longestKm)}" placeholder="Por ejemplo, 8"><span class="muted">km</span></div></div>
      <div class="field"><span class="lbl">¿Tienes una marca reciente?</span>
        <div class="chips" data-k="level.hasMark">${chip("Sí", true, d.level.hasMark === true)}${chip("No", false, d.level.hasMark === false)}</div>
        <p class="help">Un tiempo de los últimos 3 meses, en carrera o a tope entrenando. Sirve para calcular tus ritmos.</p>
        ${d.level.hasMark ? `<div class="chips" data-k="level.markDist" style="margin-top:10px">${MARK_DISTS.map(([km, l]) => chip(l, km, d.level.markDist === km)).join("")}</div>
          <input type="text" id="f-marktime" inputmode="numeric" style="margin-top:10px" value="${esc(d.level.markTime)}" placeholder="Tiempo: 52:30 o 1:55:00" aria-label="Tiempo de la marca">` : ""}
      </div>
      ${d.level.hasMark === false ? `<div class="field"><label for="f-pace">Tu ritmo cómodo, aunque sea aproximado</label>
        <select id="f-pace"><option value="">No lo sé</option>${paceOptions(d.level.easyPace)}</select>
        <p class="help">Sin ritmo te guiaré por sensaciones y por minutos.</p></div>` : ""}`,
    check: d => {
      const e = [];
      const w = num(d.level.weeklyKm), l = num(d.level.longestKm);
      if (!(w >= 0 && w <= 250)) e.push("Escribe los km por semana (0 si empiezas)");
      if (!(l >= 0 && l <= 80)) e.push("Escribe tu carrera más larga (0 si empiezas)");
      if (d.level.hasMark == null) e.push("Dime si tienes una marca reciente");
      if (d.level.hasMark && d.level.markDist == null) e.push("Elige la distancia de la marca");
      if (d.level.hasMark && d.level.markDist != null) {
        const s = parseTime(d.level.markTime);
        if (!s) e.push("Escribe el tiempo de la marca, por ejemplo 52:30");
        else if (s / d.level.markDist < 150 || s / d.level.markDist > 900) e.push("Ese tiempo no cuadra con la distancia: revísalo");
      }
      return e;
    }
  },
  {
    title: "¿Qué días puedes correr?",
    render: d => `
      <div class="field"><span class="lbl">Días disponibles</span>
        <div class="chips days" data-k="days" data-multi="1">${DSHORT.map((n, i) => chip(n, i, d.days.includes(i), DAYS[i])).join("")}</div>
        <p class="help">${d.days.length < 2 ? "Elige al menos 2." : d.days.length === 2 ? "Con 2 días: un rodaje y la tirada larga." : d.days.length >= 6 ? "Recuerda que descansar también es entrenar." : "Uno de ellos será el día de calidad."}</p></div>
      ${d.days.length >= 2 ? `<div class="field"><span class="lbl">Día de la tirada larga</span>
        <div class="chips days" data-k="longDay">${d.days.slice().sort((a, b) => a - b).map(i => chip(DSHORT[i], i, d.longDay === i, DAYS[i])).join("")}</div></div>` : ""}`,
    check: d => {
      const e = [];
      if (d.days.length < 2) e.push("Elige al menos 2 días");
      else if (d.longDay == null || !d.days.includes(d.longDay)) e.push("Elige el día de la tirada larga");
      return e;
    }
  },
  {
    title: "¿Cuánto tiempo le dedicas?",
    render: d => {
      const r = d.volume.unit ? recommendedVolume(draftToConfig(d)) : 0, u = d.volume.unit === "min" ? fmtMin : fmtKm;
      return `
      <div class="field"><span class="lbl">Quiero ver el plan en</span>
        <div class="chips" data-k="volume.unit">${chip("Tiempo", "min", d.volume.unit === "min")}${chip("Kilómetros", "km", d.volume.unit === "km")}</div></div>
      ${d.volume.unit ? `<div class="field"><span class="lbl">Volumen por semana</span>
        <div class="chips" data-k="volume.auto">${chip("El que pida mi objetivo", true, d.volume.auto === true)}${chip("Tengo un límite", false, d.volume.auto === false)}</div>
        ${d.volume.auto === true ? `<p class="help">Hasta ${u(r)} a la semana en lo más alto, en ${plural(d.days.length, "día")}. Empiezas cerca de lo que corres ahora y sube poco a poco.</p>` : ""}</div>` : ""}
      ${d.volume.unit && d.volume.auto === false ? `<div class="field"><label for="f-vol">Como mucho</label>
        <div class="inline"><input type="text" inputmode="numeric" id="f-vol" value="${esc(d.volume.value)}" placeholder="${d.volume.unit === "km" ? "Por ejemplo, 35" : "Por ejemplo, 180"}"><span class="muted">${d.volume.unit === "km" ? "km" : "min"} a la semana</span></div>
        <p class="help" id="vol-help">${volumeHelp(d)}</p></div>` : ""}`;
    },
    check: d => {
      const e = [], v = num(d.volume.value);
      if (!d.volume.unit) e.push("Elige tiempo o kilómetros");
      else if (d.volume.auto == null) e.push("Elige cuánto quieres correr a la semana");
      else if (!d.volume.auto && d.volume.unit === "km" && !(v >= 5 && v <= 200)) e.push("Escribe un volumen entre 5 y 200 km");
      else if (!d.volume.auto && d.volume.unit === "min" && !(v >= 30 && v <= 1200)) e.push("Escribe un volumen entre 30 y 1200 minutos");
      return e;
    }
  },
  {
    title: "¿Alguna limitación o lesión?",
    render: d => `
      <p class="muted small">Si no tienes ninguna, sigue adelante.</p>
      <div class="field"><span class="lbl">Zonas con molestias o lesiones recientes</span>
        <div class="chips" data-k="limits.zones" data-multi="1">${LIMIT_ZONES.map(z => chip(z, z, d.limits.zones.includes(z))).join("")}</div></div>
      <div class="field">
        <label class="check"><input type="checkbox" id="f-nohills" ${d.limits.noHills ? "checked" : ""}><span>Evitar cuestas</span></label>
        <label class="check"><input type="checkbox" id="f-noint" ${d.limits.noIntervals ? "checked" : ""}><span>Evitar series rápidas<br><span class="muted small">El día de calidad será a ritmo controlado (umbral)</span></span></label>
      </div>
      <div class="field"><label for="f-notes">Algo más que deba saber</label>
        <textarea id="f-notes" maxlength="300" placeholder="Opcional">${esc(d.limits.notes)}</textarea></div>
      <p class="help">Con alguna limitación, el volumen sube más despacio. Zancada no sustituye a un profesional sanitario: si algo duele, consulta.</p>`,
    check: () => []
  },
  {
    title: "¿Con qué cuentas?",
    render: d => `
      <div class="field">
        <label class="check"><input type="checkbox" id="f-watch" ${d.equipment.watch ? "checked" : ""}><span>Reloj con GPS<br><span class="muted small">Verás ritmos además de sensaciones</span></span></label>
        <label class="check"><input type="checkbox" id="f-hr" ${d.equipment.hr ? "checked" : ""}><span>Pulsómetro (banda o reloj)<br><span class="muted small">Verás también zonas de pulso</span></span></label>
        <label class="check"><input type="checkbox" id="f-track" ${d.equipment.track ? "checked" : ""}><span>Pista de atletismo<br><span class="muted small">Las series serán en metros</span></span></label>
        <label class="check"><input type="checkbox" id="f-treadmill" ${d.equipment.treadmill ? "checked" : ""}><span>Cinta de correr</span></label>
      </div>`,
    check: () => []
  },
  {
    title: "¿Fortalecemos las piernas?",
    render: d => `
      <p class="muted small">Gemelo, sóleo, glúteo, cuádriceps, cadera y abdomen: los músculos que más usas al correr. Se colocan lejos de la tirada larga y de la sesión de calidad.</p>
      <div class="field"><div class="chips" data-k="strength.mode">${chip("Sí, en casa y sin material", "propia", d.strength.mode === "propia")}${chip("Ya entreno con Dominada", "dominada", d.strength.mode === "dominada")}${chip("No", "no", d.strength.mode === "no")}</div>
        ${d.strength.mode === "propia" ? `<p class="help">Una o dos sesiones de unos 20 minutos por semana.</p>` : ""}</div>
      ${d.strength.mode === "dominada" ? `<div class="field"><span class="lbl">Días de Dominada</span>
        <div class="chips days" data-k="strength.days" data-multi="1">${DSHORT.map((n, i) => chip(n, i, d.strength.days.includes(i), DAYS[i])).join("")}</div>
        <p class="help">Zancada solo añade gemelo, sóleo y cadera en esos días. Si usas Plato, él avisa a cada app cuando la pierna y una carrera chocan.</p></div>` : ""}`,
    check: d => (!d.strength.mode ? ["Elige una opción"] : d.strength.mode === "dominada" && !d.strength.days.length ? ["Marca tus días de Dominada"] : [])
  },
  {
    title: "Así queda tu plan",
    render: d => {
      const cfg = draftToConfig(d);
      let p;
      try { p = makePlan(cfg); } catch (err) { return `<p class="error">${esc(err.message)}</p>`; }
      const end = goalDate(p, cfg), full = p.weeks.filter(w => !w.sessions.some(s => s.type === "antes" || s.type === "carrera")), first = full[0] || p.weeks[0];
      const top = full.reduce((a, w) => (w.min > a.min ? w : a), first), mid = full.find(w => w.n > first.n && !w.cutback && w.min >= (first.min + top.min) / 2), easy = comfortableDate(cfg);
      const rows = [first, mid, top].filter((w, i, l) => w && l.indexOf(w) === i), t = w => weekTarget(w), q = s => (cfg.volume.unit === "min" ? fmtMin(s.min) : fmtKm(s.km));
      return `
        ${end ? `<p class="big" style="font-size:1.35rem">${esc(goalLabel(cfg.goal))} el ${esc(longDate(end))}${end.slice(0, 4) !== todayISO().slice(0, 4) ? " de " + end.slice(0, 4) : ""}</p>
          <p class="muted small">En ${plural(p.weeks.findIndex(w => end <= addDaysISO(w.start, 6)) + 1, "semana")}, corriendo ${plural(cfg.days.length, "día")} por semana. Después, unos días para recuperarte.</p>${stageList(stagesOf(p, cfg, [], cfg.startDate))}` : ""}
        ${p.warnings.map(w => `<div class="note">${esc(w)}</div>`).join("")}
        ${easy ? `<div class="note">Vas justo de tiempo. Sin fecha, el plan te llevaría a esta distancia hacia el ${esc(longDate(easy))}${easy.slice(0, 4) !== todayISO().slice(0, 4) ? " de " + easy.slice(0, 4) : ""}.</div>` : ""}
        <table class="paces"><caption class="small muted" style="text-align:left;padding:8px 0">Cuánto corres por semana</caption>${rows.map(w => `<tr><td>Semana ${w.n}</td><td>${plural(t(w).days, "día")} · ${fmtMin(t(w).min)}<br><span class="small muted" style="font-weight:400">la más larga, ${q(t(w).long)}</span></td></tr>`).join("")}</table>
        <dl class="sum">
          <dt>Tirada larga</dt><dd>${DAYS[cfg.longDay]}</dd>
          ${p.qualityDay != null ? `<dt>Calidad</dt><dd>${DAYS[p.qualityDay]}</dd>` : ""}
          <dt>Fuerza</dt><dd>${esc(strengthSummary(cfg, p.qualityDay))}</dd>
          ${p.paces ? `<dt>Ritmo suave</dt><dd>${fmtTime(p.paces.suave[0])}–${fmtPace(p.paces.suave[1])}</dd>` : ""}
        </dl>
        <div class="note info">Apunta cada sesión: las semanas siguientes y las fechas se ajustan solas a cómo te vaya.</div>`;
    },
    check: d => { try { makePlan(draftToConfig(d)); return []; } catch (err) { return [err.message]; } }
  }
];

function chip(label, value, on, aria) {
  return `<button type="button" class="chip" data-v='${esc(JSON.stringify(value))}' aria-pressed="${on ? "true" : "false"}"${aria ? ` aria-label="${esc(aria)}"` : ""}>${esc(label)}</button>`;
}
function paceOptions(sel) {
  let o = "";
  for (let s = 240; s <= 570; s += 15) o += `<option value="${s}"${String(sel) === String(s) ? " selected" : ""}>${fmtPace(s)}</option>`;
  return o + `<option value="600"${String(sel) === "600" ? " selected" : ""}>10:00/km o más</option>`;
}
function volumeHelp(d) {
  const w = num(d.level.weeklyKm), v = num(d.volume.value);
  if (!(v > 0)) return "";
  const need = recommendedVolume(draftToConfig(d)), u = d.volume.unit === "km" ? fmtKm : fmtMin;
  if (v < need * 0.85) return "Para tu objetivo irían bien unos " + u(need) + ". Con menos, el plan llega hasta donde se pueda.";
  if (d.volume.unit === "km" && w > 0 && v > w * 3) return "Es mucho más de lo que corres ahora: el plan subirá un 10 % por semana como mucho, así que puede que no llegues a esa cifra.";
  if (d.volume.unit === "km" && w > v) return "Es menos de lo que corres ahora: el plan empezará directamente en esa cifra.";
  return "";
}

/* ---------- Pintar y eventos ---------- */
function openWizard(editing) {
  wzEditing = !!editing;
  D = editing && S.config ? draftFrom(S.config) : emptyDraft();
  wzStep = 0;
  renderWizard();
}
function renderWizard(errors) {
  document.body.classList.add("wizard");
  document.querySelector("nav.tabs").hidden = true;
  const st = WZ[wzStep], last = wzStep === WZ.length - 1;
  document.getElementById("sub").textContent = wzEditing ? "Cambiar configuración" : "Paso " + (wzStep + 1) + " de " + WZ.length;
  const main = document.getElementById("main");
  main.innerHTML = `
    ${wzStep === 0 && !wzEditing ? `<div class="card hero"><h2>Hola 👋</h2><p>Zancada te prepara un plan de carrera semana a semana. Dime qué distancia quieres correr y te digo cuándo llegas, en qué etapas y qué hacer cada día.</p><p class="muted small">Sin cuenta: todo se queda en tu móvil.</p><label class="btn block load">Ya tengo un plan: cargar mi copia<input type="file" id="importFile" accept="application/json,.json"></label></div>` : ""}
    <div class="wz-progress" aria-hidden="true"><i style="width:${Math.round((wzStep + 1) / WZ.length * 100)}%"></i></div>
    <section class="card" aria-labelledby="wz-t">
      <h2 id="wz-t">${esc(st.title)}</h2>
      <form id="wz" novalidate>${st.render(D)}</form>
      ${errors && errors.length ? `<div class="error" role="alert">${errors.map(esc).join("<br>")}</div>` : ""}
      <div class="wz-nav">
        ${wzStep > 0 ? `<button type="button" class="btn" data-wz="back">Atrás</button>` : wzEditing ? `<button type="button" class="btn" data-wz="cancel">Cancelar</button>` : ""}
        <button type="button" class="btn primary" data-wz="next">${last ? (wzEditing ? "Rehacer mi plan" : "Crear mi plan") : "Siguiente"}</button>
      </div>
    </section>`;
}
// Lee los campos de texto del paso actual al borrador
function readInputs() {
  const v = id => { const el = document.getElementById(id); return el ? el : null; };
  if (v("f-custom")) D.goal.custom = v("f-custom").value;
  if (v("f-date")) D.goal.date = v("f-date").value;
  if (v("f-weekly")) D.level.weeklyKm = v("f-weekly").value;
  if (v("f-longest")) D.level.longestKm = v("f-longest").value;
  if (v("f-marktime")) D.level.markTime = v("f-marktime").value;
  if (v("f-pace")) D.level.easyPace = v("f-pace").value;
  if (v("f-vol")) D.volume.value = v("f-vol").value;
  if (v("f-nohills")) D.limits.noHills = v("f-nohills").checked;
  if (v("f-noint")) D.limits.noIntervals = v("f-noint").checked;
  if (v("f-notes")) D.limits.notes = v("f-notes").value;
  for (const k of ["watch", "hr", "track", "treadmill"]) if (v("f-" + k)) D.equipment[k] = v("f-" + k).checked;
}
function setPath(obj, path, val) { const ks = path.split("."); let o = obj; while (ks.length > 1) o = o[ks.shift()]; o[ks[0]] = val; }
function getPath(obj, path) { return path.split(".").reduce((o, k) => o[k], obj); }

function wizardClick(e) {
  if (!document.body.classList.contains("wizard")) return;
  const c = e.target.closest(".chip");
  if (c) {
    readInputs();
    const box = c.closest(".chips"), k = box.dataset.k, val = JSON.parse(c.dataset.v);
    if (box.dataset.multi) {
      const arr = getPath(D, k), i = arr.indexOf(val);
      if (i >= 0) arr.splice(i, 1); else arr.push(val);
      if (k === "days" && !D.days.includes(D.longDay)) D.longDay = null;
    } else setPath(D, k, val);
    if (k === "level.hasMark" && val) D.level.easyPace = "";
    const idx = Array.prototype.indexOf.call(box.children, c);
    renderWizard();
    const again = document.querySelector(`.chips[data-k="${k}"]`);
    if (again && again.children[idx]) again.children[idx].focus();
    return;
  }
  const b = e.target.closest("[data-wz]");
  if (!b) return;
  readInputs();
  const act = b.dataset.wz;
  if (act === "back") { wzStep--; renderWizard(); window.scrollTo(0, 0); return; }
  if (act === "cancel") { D = null; document.body.classList.remove("wizard"); render(); return; }
  const errs = WZ[wzStep].check(D);
  if (errs.length) { renderWizard(errs); return; }
  if (wzStep < WZ.length - 1) { wzStep++; renderWizard(); window.scrollTo(0, 0); document.getElementById("main").focus(); return; }
  finishWizard();
}
function finishWizard() {
  const cfg = draftToConfig(D);
  const errs = validateConfig(cfg);
  if (errs.length) { renderWizard(errs); return; }
  let plan;
  try { plan = makePlan(cfg); } catch (err) { renderWizard([err.message]); return; }
  if (S.config) makeSnapshot("Antes de cambiar la configuración");
  S.config = cfg;
  S.plan = plan;
  save();
  D = null;
  document.body.classList.remove("wizard");
  currentTab = "hoy";
  render();
  toast(wzEditing ? "Plan rehecho desde hoy" : "Tu plan está listo");
}
function wizardInput(e) {
  if (!document.body.classList.contains("wizard")) return;
  if (e.target.id === "f-vol" || e.target.id === "f-weekly") {
    readInputs();
    const h = document.getElementById("vol-help"); if (h) h.textContent = volumeHelp(D);
  }
}
if (typeof document !== "undefined") {
  document.addEventListener("click", wizardClick);
  document.addEventListener("input", wizardInput);
  document.addEventListener("submit", e => { if (e.target.id === "wz") { e.preventDefault(); } });
}
