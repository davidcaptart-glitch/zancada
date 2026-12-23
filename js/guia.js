/* Zancada · guía: pantallas del camino a la distancia, el hito de la semana y la fuerza. */
"use strict";

const STRENGTH_TITLE = { a: "Fuerza A", b: "Fuerza B", extra: "Gemelo, sóleo y cadera" };
function dayLabel(iso) { return DSHORT[dow(iso)].toLowerCase() + " " + shortDate(iso) + (iso.slice(0, 4) !== todayISO().slice(0, 4) ? " " + iso.slice(0, 4) : ""); }
function dowList(ds) { return ds.map(i => DAYS[i].toLowerCase()).join(", ").replace(/, ([^,]*)$/, " y $1"); }

/* ---------- Camino ---------- */
function stageList(stages) {
  const next = stages.findIndex(s => !s.done);
  return `<ol class="path">${stages.map((s, i) => `<li class="${s.done ? "done" : i === next ? "next" : ""}${s.goal ? " goal" : ""}"><span class="dot" aria-hidden="true">${s.done ? "✓" : ""}</span>
    <span><b>${esc(s.label)}</b><span class="x">${s.done ? "Conseguido el " : ""}${esc(dayLabel(s.date))}${s.week ? " · semana " + s.week : ""}</span></span></li>`).join("")}</ol>`;
}
// «3 días · 1 h 30 min · la más larga, 40 min»
function targetLine(w) {
  const t = weekTarget(w);
  if (!t.days) return "Sin carreras";
  const mins = useMinutes(), q = s => (mins ? fmtMin(s.min) : fmtKm(s.km));
  return plural(t.days, "día") + " · " + fmtMin(t.min) + (mins ? "" : " (" + fmtKm(t.km) + ")") + (t.days > 1 ? " · la más larga, " + q(t.long) : "");
}
function pathCard() {
  const stages = stagesOf(S.plan, S.config, S.log, todayISO()), end = goalDate(S.plan, S.config);
  if (!end) return "";
  const left = Math.ceil(daysBetween(todayISO(), end) / 7);
  return `<section class="card"><h2>Tu camino a ${esc(goalLabel(S.config.goal).replace(/^M/, "m"))}</h2>
    <p class="muted small">${left > 1 ? "Te quedan " + left + " semanas. " : ""}${S.config.goal.date ? "La fecha es fija; las etapas se mueven según lo que corras." : "Las fechas se mueven solas según lo que corras."}</p>${stageList(stages)}</section>`;
}

/* ---------- Hito de la semana ---------- */
function bar(label, have, want, txt) {
  return `<div class="goalbar"><span>${label}</span><span class="track" aria-hidden="true"><i style="width:${Math.round(clamp(have / want, 0, 1) * 100)}%"></i></span><b>${txt}</b></div>`;
}
function weekGoalCard(week) {
  const i = S.plan.weeks.indexOf(week), t = weekTarget(week), p = weekProgress(week, S.log), mins = useMinutes();
  const end = addDaysISO(week.start, 6), str = strengthWeek(S.plan, S.config, week).length, strDone = S.fuerza.filter(e => e.date >= week.start && e.date <= end).length;
  if (!t.days) return "";
  const next = stagesOf(S.plan, S.config, S.log, todayISO()).find(s => !s.done);
  return `<section class="card"><p class="eyebrow">Hito de la semana ${week.n}</p><h3>${p.complete ? "✓ " : ""}${esc(weekMilestone(S.plan, S.config, i))}</h3>
    ${bar("Días", p.days, t.days, p.days + " de " + t.days)}
    ${bar("Tiempo", p.min, t.min, fmtMin(p.min) + " de " + fmtMin(t.min))}
    ${t.days > 1 ? bar("Más larga", p.long, t.long.km, mins ? fmtMin(t.long.min) : fmtKm(t.long.km)) : ""}
    ${str ? bar("Fuerza", strDone, str, strDone + " de " + str) : ""}
    ${next ? `<p class="small muted" style="margin-top:12px">Siguiente etapa: <b>${esc(next.label)}</b>, el ${esc(dayLabel(next.date))}</p>` : ""}</section>`;
}

/* ---------- Fuerza ---------- */
// La de ese día; si hoy no toca pero quedó una pendiente esta semana y mañana no hay nada exigente, esa
function strengthFor(iso) {
  const own = strengthOn(S.plan, S.config, iso);
  if (own || iso !== todayISO()) return own ? { s: own } : null;
  const w = weekOf(S.plan, iso), all = w ? strengthWeek(S.plan, S.config, w) : [], done = S.fuerza.filter(e => w && e.date >= w.start && e.date <= iso);
  const late = all.filter(s => s.date < iso), key = d => { const s = sessionOn(S.plan, d); return s && ["larga", "calidad", "carrera"].includes(s.type); };
  if (!late.length || done.length >= late.length || done.some(e => daysBetween(e.date, iso) < 2) || key(addDaysISO(iso, 1)) || key(iso) || cleanRaces(S.config.races).concat(goalDate(S.plan, S.config) ? { date: goalDate(S.plan, S.config), km: S.config.goal.distKm } : []).some(r => { const n = daysBetween(iso, r.date); return n >= 0 ? n < 4 : -n <= raceRules(r.km).rest + 1; })) return null;
  return { s: late[late.length - 1], late: true };
}
function strengthCard(iso) {
  const mode = strengthMode(S.config);
  if (mode === "no") return "";
  const f = strengthFor(iso), log = S.fuerza.find(e => e.date === iso);
  if (!f && !log) return "";
  const kind = f ? f.s.kind : mode === "dominada" ? "extra" : "a", x = strengthSession(kind, S.fuerza, iso, soreZones(S.config, S.log, iso));
  if (!x.items.length) return "";
  return `<section class="card"><p class="eyebrow">Fuerza para correr${f && f.late ? " · pendiente de esta semana" : ""}</p>
    <div class="row between"><h3>${STRENGTH_TITLE[kind]}</h3><span class="muted small">${x.min} min · nivel ${x.level} de 3</span></div>
    <details class="ex"><summary>Ver los ${x.items.length} ejercicios</summary>
      ${x.items.map(i => `<div class="exi"><div class="row between"><b>${esc(i.name)}</b><span class="q">${strengthQty(i)}</span></div><p class="small">${esc(i.how)}</p><p class="small muted">${esc(i.muscle)}: ${esc(i.why.toLowerCase())}.</p></div>`).join("")}
      <p class="help">Descansa 45 s entre series. Deja dos o tres repeticiones sin hacer: no hace falta llegar al límite.</p></details>
    ${x.skipped.length ? `<p class="help">Sin ${esc(x.skipped.join(" ni ").toLowerCase())}, por tus molestias.</p>` : ""}
    ${log ? `<div class="logged"><span>✓ Hecha · ${esc((FEELS.find(z => z[0] === log.feel) || FEELS[1])[1].toLowerCase())}</span><button type="button" class="btn" data-s="undo" data-d="${iso}">Quitar</button></div>`
      : iso <= todayISO() ? `<p class="small" style="margin:12px 0 6px"><b>¿Hecha? Di cómo fue</b></p><div class="chips">${[["facil", "Fácil"], ["plan", "Bien"], ["duro", "Demasiado dura"]].map(([v, l]) => `<button type="button" class="chip" data-s="done" data-d="${iso}" data-v="${v}">${l}</button>`).join("")}</div>` : ""}
  </section>`;
}
// Marca de fuerza en la lista de semanas
function strengthLine(iso, week) {
  const s = week.find(x => x.date === iso);
  return s ? `<div class="x">＋ ${STRENGTH_TITLE[s.kind]}${S.fuerza.some(e => e.date === iso) ? " ✓" : ""}</div>` : "";
}
function strengthSummary(cfg, qDay) {
  const m = strengthMode(cfg);
  if (m === "no") return "Sin fuerza";
  const ds = strengthDows(cfg, qDay, 2).slice().sort((a, b) => a - b);
  return m === "dominada" ? "Con Dominada (" + dowList(cfg.strength.days) + ") y un complemento corto" : "Dos sesiones cortas en casa: " + dowList(ds);
}
if (typeof document !== "undefined") document.addEventListener("click", e => {
  const b = e.target.closest("[data-s]");
  if (!b || document.body.classList.contains("wizard")) return;
  const d = b.dataset.d, rest = S.fuerza.filter(x => x.date !== d);
  S.fuerza = cleanStrength(b.dataset.s === "done" ? rest.concat({ date: d, feel: b.dataset.v }) : rest);
  save(); render(); toast(b.dataset.s === "done" ? "Fuerza apuntada" : "Quitada");
});
