/* Etapas, hito semanal, carreras, fuerza y Dominada. Lo llama run.js. */
"use strict";
module.exports = ({ ctx, run, check, near, baseCfg, PART, PARTS }) => {
  const T0 = "2026-12-23";
  const cfgOf = o => baseCfg(Object.assign({ goal: { distKm: 21.0975, date: null }, days: [1, 3, 6], longDay: 6, level: { weeklyKm: 12, longestKm: 5, mark: null, easyPace: null }, volume: { unit: "km", value: 45 }, limits: { zones: [], noHills: false, noIntervals: false, notes: "" }, startDate: T0, races: [] }, o));
  const put = (name, v) => { ctx[name] = JSON.parse(JSON.stringify(v)); };
  const days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);

  /* ---------- Carreras dentro del plan: muchas combinaciones ---------- */
  let n = 0, i = 0;
  for (const goalKm of [5, 10, 21.0975, 42.195]) for (const date of [null, "2027-05-30", "2027-10-31"]) for (const ds of [[1, 6], [1, 3, 6], [0, 2, 4, 6], [0, 1, 2, 3, 4, 5, 6]]) for (const lv of [[0, 0], [12, 5], [35, 14]]) for (const races of [[["2027-02-14", 5]], [["2027-03-07", 10]], [["2027-03-06", 5], ["2027-04-11", 10]], [["2027-02-10", 3], ["2027-04-18", 21.0975]]]) {
    if (i++ % PARTS !== PART) continue;
    const rs = races.filter(r => r[1] < goalKm * 0.95).map(r => ({ date: r[0], km: r[1], name: "Popular" }));
    if (!rs.length) continue;
    n++;
    const c = cfgOf({ goal: { distKm: goalKm, date }, days: ds, longDay: 6, level: { weeklyKm: lv[0], longestKm: lv[1], mark: null, easyPace: null }, races: rs });
    put("mc", c);
    let p; try { p = run("makePlan(mc)"); } catch (e) { p = run("generatePlan(mc)"); p.rejected = [e.message + " " + p.weeks.map(w => w.n + (w.race ? "R" : "") + (w.cutback ? "c" : "") + ":" + w.km).join(" ")]; }
    const errs = [], all = p.weeks.flatMap(w => w.sessions);
    if (p.rejected) errs.push("rechazado: " + p.rejected[0]);
    for (const r of rs) {
      const gap = run(`raceGap(${r.km}, ${goalKm})`), rule = run(`raceRules(${r.km})`);
      if (p.raceDate && r.date > p.raceDate) { errs.push(`el reto (${p.raceDate}) llega antes que la carrera (${r.date})`); continue; }
      if (date && days(r.date, date) < gap) continue;
      const s = all.find(x => x.date === r.date);
      if (!s || s.type !== "carrera" || s.km !== r.km) { errs.push("falta la carrera del " + r.date); continue; }
      const eve = all.find(x => days(x.date, r.date) === 1), after = all.filter(x => days(r.date, x.date) > 0 && days(r.date, x.date) <= rule.rest), soft = all.filter(x => days(r.date, x.date) > 0 && days(r.date, x.date) <= rule.soft);
      if (eve && eve.km) errs.push("se corre la víspera");
      if (after.some(x => x.km)) errs.push("se corre justo después");
      if (soft.some(x => x.type === "calidad")) errs.push("calidad sin recuperar");
      if (all.some(x => days(x.date, r.date) > 0 && days(x.date, r.date) <= 5 && ["calidad", "larga"].includes(x.type))) errs.push("carga dura en los 5 días previos");
      const goal = p.raceDate || date;
      if (goal && days(r.date, goal) < gap) errs.push(`solo ${days(r.date, goal)} días hasta el objetivo`);
    }
    if (all.some(s => !Number.isFinite(s.km) || !Number.isFinite(s.min) || (s.km > 0 && !(s.min > 0)))) errs.push("cantidades raras");
    put("mp", p);
    const st = run(`stagesOf(mp, mc, [], "${T0}")`);
    if (st.some((s, k) => k && s.date < st[k - 1].date) || st.some(s => !s.week)) errs.push("etapas desordenadas o sin semana");
    if (p.weeks.some((w, k) => !run(`weekMilestone(mp, mc, ${k})`))) errs.push("semana sin hito");
    for (const mode of [{ mode: "propia", days: [] }, { mode: "dominada", days: [0, 2, 4] }]) {
      ctx.mc.strength = mode;
      for (const w of p.weeks) for (const s of run(`strengthWeek(mp, mc, mp.weeks[${w.n - 1}])`)) {
        if (rs.concat({ date: p.raceDate || date || "9999-12-31" }).some(r => { const d = days(s.date, r.date); return d >= 0 && d < 4; })) errs.push(`fuerza ${s.date} pegada a una carrera`);
        if (mode.mode === "dominada" && !mode.days.includes((new Date(s.date + "T12:00Z").getUTCDay() + 6) % 7)) errs.push("complemento fuera de los días de Dominada");
      }
    }
    check(!errs.length, `carreras ${goalKm} km · ${date || "sin fecha"} · días ${ds.join("")} · ${lv[0]} km/sem · ${rs.map(r => r.km).join("+")}: ${[...new Set(errs)].slice(0, 3).join(" · ")}`);
  }
  // Carreras en las primeras semanas: el plan sale siempre y sigue siendo seguro
  let early = 0;
  for (const ds of [[1, 6], [1, 3, 6], [0, 2, 4, 6], [0, 1, 2, 3, 4, 5, 6]]) for (const lv of [[0, 0], [8, 3], [15, 7], [40, 16]]) for (const goalKm of [10, 21.0975, 42.195]) for (let k = 0; k < 40; k += 3) {
    if (early++ % PARTS !== PART) continue;
    const d = run(`addDaysISO("${T0}", ${k})`), km = lv[1] >= 7 && k % 2 ? 9 : 5;
    put("mc", cfgOf({ goal: { distKm: goalKm, date: null }, days: ds, longDay: 6, level: { weeklyKm: lv[0], longestKm: lv[1], mark: null, easyPace: null }, races: [{ date: d, km, name: "" }] }));
    let e = ""; try { run("makePlan(mc)"); } catch (x) { e = x.message; }
    check(!e, `carrera temprana ${d} · ${km} km · objetivo ${goalKm} · días ${ds.join("")} · ${lv[0]} km/sem: ${e}`);
  }
  check(n > 60, `se prueban más de 60 planes con carreras (${n})`);
  if (PART) return;

  /* ---------- Etapas e hito de la semana ---------- */
  put("mc", cfgOf({})); run("mp = makePlan(mc)");
  let st = run(`stagesOf(mp, mc, [], "${T0}")`);
  check(st.length >= 3 && st[0].km === 10 && st[st.length - 1].goal && st[st.length - 1].date === run("mp.raceDate"), "de 5 km a la media: etapas de 10 y 15 km y la meta al final");
  const s10 = st[0];
  put("ml", [{ date: s10.date, status: "done", km: 10, min: 70, realKm: true, realMin: true, feel: "plan" }]);
  st = run(`stagesOf(mp, mc, ml, "2027-08-01")`);
  check(st[0].done && st[0].date === s10.date, "la etapa corrida queda conseguida en su fecha");
  const t = run("weekTarget(mp.weeks[1])");
  check(t.days === 3 && t.min > 0 && t.long.type === "larga", "la semana pide días, minutos y tirada larga");
  const pr = run("weekProgress(mp.weeks[1], [])");
  check(pr.days === 0 && !pr.complete, "sin registro, la semana está a cero");

  const easy = d => { put("mc2", cfgOf({ goal: { distKm: 21.0975, date: d } })); return run("comfortableDate(mc2)"); };
  check(easy("2027-02-28") > "2027-02-28" && easy("2027-11-28") === null, "con poca antelación dice una fecha más cómoda; con tiempo, no");

  /* ---------- Sugerencias y registro de carreras ---------- */
  const sug = run(`raceSuggestions(mp, mc, "${T0}")`), end = run("mp.raceDate");
  check(sug.some(s => s.km), "se sugiere al menos una carrera");
  check(sug.filter(s => s.km).every(s => s.km < 21 && days(s.date, end) >= run(`raceGap(${s.km}, 21.0975)`)), "las sugerencias respetan la distancia y el objetivo");
  check(sug.filter(s => s.km).every(s => !run(`checkRace({ date: "${s.date}", km: ${s.km} }, mp, mc, "${T0}")`).errors.length), "toda carrera sugerida se puede añadir");
  const err = r => { put("mr", r); return run(`checkRace(mr, mp, mc, "${T0}")`); };
  check(err({ date: "2026-12-01", km: 5 }).errors.length === 1, "no se apunta una carrera pasada");
  check(err({ date: "", km: 5 }).errors.length === 1 && err({ date: "2027-02-14", km: 0 }).errors.length === 1, "faltan fecha o distancia");
  check(err({ date: "2027-03-07", km: 21.0975 }).errors.length === 1, "la distancia del objetivo se marca como objetivo");
  check(err({ date: "2027-01-10", km: 10 }).warnings.some(w => /pronto/.test(w)), "avisa si es pronto para esa distancia");
  check(!err({ date: "2027-05-30", km: 21.0975, goal: true }).errors.length, "se puede convertir en objetivo");
  put("mr", { date: "2027-02-14", km: 5, name: "Popular" });
  const c2 = run("withRace(mc, mr)");
  check(c2.races.length === 1 && run("(mc.races || []).length") === 0, "añadir una carrera no toca la configuración anterior");
  check(run('cleanRaces([{date:"x",km:5},{date:"2027-01-01",km:"5"},{date:"2027-01-02",km:5,name:"<b>"},null]).length') === 1, "las carreras dañadas se descartan");

  /* ---------- Fuerza ---------- */
  const w1 = run("strengthWeek(mp, mc, mp.weeks[1])"), dw = w1.map(s => (new Date(s.date + "T12:00Z").getUTCDay() + 6) % 7);
  check(w1.length === 2 && !dw.includes(5) && !dw.includes(6), "dos sesiones de fuerza, nunca la víspera de la larga ni ese día");
  const ses = z => run(`strengthSession("a", ${JSON.stringify(z.done || [])}, "2027-06-01", ${JSON.stringify(z.zones || [])})`);
  check(ses({}).level === 1 && ses({}).items.length === 4 && near(ses({}).min, 20, 8), "sesión A: cuatro ejercicios, unos 20 min");
  const done = (k, feel) => Array.from({ length: k }, (_, j) => ({ date: `2027-0${1 + Math.floor(j / 28)}-${String(1 + j % 28).padStart(2, "0")}`, feel }));
  check(ses({ done: done(8, "plan") }).level === 2 && ses({ done: done(8, "duro") }).level === 1 && ses({ done: done(60, "facil") }).level === 3, "sube de nivel con lo hecho, no si costó demasiado");
  check(!ses({ zones: ["Gemelo"] }).items.some(x => x.id === "gemelo") && ses({ zones: ["Gemelo"] }).skipped.length === 1, "con molestias en el gemelo, ese ejercicio se quita");
  check(run('cleanStrength([{date:"2027-01-01",feel:"x"},{date:"mal"},null]).length') === 1, "el registro de fuerza se limpia");

  /* ---------- Plato y las carreras apuntadas ---------- */
  run('mc.races = [{ date: "2027-02-14", km: 5, name: "Popular" }]; mp = makePlan(mc)');
  const sent = run('suiteLoad({ log: [], plan: mp }, [], "2027-02-10")'), on = d => sent.find(x => x.fecha === d);
  check(on("2027-02-14").tipo === "competicion" && on("2027-02-14").km === 5 && on("2027-02-14").intensidad === "dura", "Plato recibe la carrera apuntada como competición, con sus km");
  check(on("2027-02-13").tipo === "descanso" && on("2027-02-15").tipo === "descanso", "Plato recibe el descanso de la víspera y del día después");
  check(!/Popular/.test(JSON.stringify(sent)), "el nombre de la carrera no sale de Zancada");
  run('mc.strength = { mode: "dominada", days: [0, 2, 5] }');
  check(run("strengthWeek(mp, mc, mp.weeks[1])").every(s => s.kind === "extra" && [0, 2, 5].includes((new Date(s.date + "T12:00Z").getUTCDay() + 6) % 7)), "con Dominada, solo el complemento y en sus días");
};
