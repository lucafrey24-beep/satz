// Laufen und Ausdauerziele (ab 0.15.0). Reine Rechenlogik ohne Anzeige: Läufe, Prognose, Tempo-Stufen, Plan.
// Quellen (Details im Projekt-Dokument „SATZ – Ausdauer & Marathon“):
// - Frandsen et al. 2025, BJSM 59:1203: Ein Lauf, der mehr als 10 % länger ist als der längste Lauf der letzten 30 Tage,
//   erhöht das Verletzungsrisiko. Die Steigerung von Woche zu Woche zeigte keinen Zusammenhang. → Regel für den langen Lauf.
// - Vickers & Vertosick 2016, BMC Sports Sci Med Rehabil: Die Riegel-Formel passt bis zum Halbmarathon, schätzt den Marathon
//   für Freizeitläufer aber zu schnell (bei der Hälfte mindestens 10 min). → Aufschlag auf die Marathonprognose.
// - Bosquet et al. 2007, MSSE 39:1358: 2 Wochen Taper, Umfang um 41–60 % senken, Intensität halten.
// - Haugen et al. 2022, Sports Med Open: mindestens 80 % locker, Renntempo-Anteil steigt vor dem Rennen.
// Läufe liegen in S.runs, das Ziel in S.runGoal. Krafttrainings (S.sessions) werden nie angefasst.
import {S, uid, weekStart, keyAdd, dateKey, isPaused} from "./store.js";

export const DISTS = [42.195, 21.0975, 10];
export const RUN_TYPES = ["easy", "long", "tempo", "mrt", "int", "test", "race"];
const CAP = {42.195: 32, 21.0975: 20, 10: 14};          // längster Trainingslauf je Zielstrecke
const today = () => dateKey(new Date());
const r05 = x => Math.round(x * 2) / 2;                   // auf 0,5 km
const f05 = x => Math.floor(x * 2) / 2;                   // abrunden, damit 10 % nie überschritten werden
const dayDiff = (a, b) => Math.round((new Date(b + "T12:00:00") - new Date(a + "T12:00:00")) / 864e5);

export const runs = () => S.runs || [];
export const sortedRuns = () => [...runs()].sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : 0);
export const runsOn = key => runs().filter(r => r.date === key);

// Zeit-Eingabe: "3:59:00", "59:30" oder "45" (Minuten). Rückgabe in Sekunden, 0 wenn ungültig.
export function parseTime(s) {
  const p = String(s || "").trim().replace(/[.,]/g, ":").split(":").filter(x => x !== "");
  if (!p.length || p.length > 3 || p.some(x => !/^\d+$/.test(x))) return 0;
  const n = p.map(Number);
  if (n.length === 1) return n[0] * 60;
  if (n.length === 2) return n[1] < 60 ? n[0] * 60 + n[1] : 0;
  return n[1] < 60 && n[2] < 60 ? n[0] * 3600 + n[1] * 60 + n[2] : 0;
}
export function fmtTime(sec) {
  sec = Math.round(sec);
  const h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s = sec % 60, p = n => String(n).padStart(2, "0");
  return h ? `${h}:${p(m)}:${p(s)}` : `${m}:${p(s)}`;
}
export const fmtPace = secPerKm => { const s = Math.round(secPerKm); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };

// Längster Lauf in den 30 Tagen vor einem Tag (der Tag selbst zählt nicht)
export function longest30(key, extra = []) {
  let m = 0;
  for (const r of runs().concat(extra)) { const d = dayDiff(r.date, key); if (d >= 1 && d <= 30) m = Math.max(m, r.km); }
  return m;
}
// Prüft einen Lauf gegen die 10-%-Regel. Rückgabe null oder {ref, pct}. Ohne Lauf in den letzten 30 Tagen keine Warnung,
// dafür ein eigener Hinweis nach Pausen (siehe breakDays).
export function spike(km, key, ignoreId) {
  const ref = Math.max(0, ...runs().filter(r => r.id !== ignoreId && dayDiff(r.date, key) >= 1 && dayDiff(r.date, key) <= 30).map(r => r.km));
  if (!ref || km <= ref * 1.1) return null;
  return {ref, pct: Math.round((km / ref - 1) * 100)};
}
export const lastRun = () => sortedRuns().find(r => r.date <= today()) || null;
export const breakDays = () => { const l = lastRun(); return l ? dayDiff(l.date, today()) : null; };

export function addRun(r) { S.runs = runs(); const x = {id: uid(), ...r}; S.runs.push(x); return x; }
export function updateRun(id, r) { const x = runs().find(y => y.id === id); if (x) Object.assign(x, r); return x; }
export function deleteRun(id) { S.runs = runs().filter(r => r.id !== id); }

// Wochenkilometer (Montag bis Sonntag) der letzten n Wochen, älteste zuerst
export function weeklyKm(n = 8) {
  const ws = weekStart();
  return Array.from({length: n}, (_, i) => {
    const w = keyAdd(ws, -7 * (n - 1 - i)), end = keyAdd(w, 7);
    return {ws: w, km: runs().filter(r => r.date >= w && r.date < end).reduce((a, r) => a + r.km, 0)};
  });
}
export function monthKm(y, m) {
  const p = `${y}-${String(m + 1).padStart(2, "0")}`;
  const l = runs().filter(r => r.date.startsWith(p));
  return {n: l.length, km: l.reduce((a, r) => a + r.km, 0)};
}

/* ---------- Prognose und Tempo-Stufen ---------- */
export const riegel = (sec, d1, d2) => sec * Math.pow(d2 / d1, 1.06);
// Prognose für die Zielstrecke aus dem Test. Für den Marathon mit Aufschlag (Vickers & Vertosick 2016):
// 5 % aus 5/10 km, 3 % aus dem Halbmarathon. Der Aufschlag ist eine vorsichtige Näherung, keine Formel aus der Studie.
export function predict(g = S.runGoal) {
  if (!g || !g.test || !g.test.sec || !g.test.dist) return null;
  const raw = riegel(g.test.sec, g.test.dist, g.dist);
  const add = g.dist > 40 ? (g.test.dist >= 21 ? 0.03 : 0.05) : 0;
  return {riegel: raw, real: raw * (1 + add), add};
}
// Tempo in s/km. Renntempo aus Zielzeit (sonst Prognose), Schwelle = Tempo, das man etwa 1 Stunde halten kann
// (Riegel auf 60 min), locker = 22–38 % langsamer als Schwelle.
export function paces(g = S.runGoal) {
  if (!g) return null;
  const pr = predict(g), race = g.target || (pr && pr.real);
  if (!race) return null;
  const [d1, t1] = g.test && g.test.sec ? [g.test.dist, g.test.sec] : [g.dist, race];
  const d60 = d1 * Math.pow(3600 / t1, 1 / 1.06), thr = 3600 / d60;
  return {race: race / g.dist, thr, easy: [thr * 1.22, thr * 1.38]};
}
// Passt das Ziel? ok | hart | zu_schnell | test (Test fehlt) | frei (nur ankommen)
export function realism(g = S.runGoal) {
  if (!g) return null;
  if (!g.target) return "frei";
  const pr = predict(g);
  if (!pr) return "test";
  const q = g.target / pr.real, weeks = Math.max(0, dayDiff(today(), g.date) / 7);
  if (q >= 1) return "ok";
  if (q >= 0.97 && weeks >= 12) return "hart";
  return "zu_schnell";
}

/* ---------- Plan ----------
   Wird bei jedem Anzeigen neu gerechnet (nichts davon wird gespeichert). So passt er sich von selbst an:
   Verpasste Läufe werden nicht nachgeholt, der nächste lange Lauf richtet sich nach dem, was du wirklich gelaufen bist. */
export const weeksLeft = (g = S.runGoal) => g ? Math.round((new Date(weekStart(new Date(g.date + "T12:00:00")) + "T12:00:00") - new Date(weekStart() + "T12:00:00")) / (7 * 864e5)) + 1 : 0;
const THR = [[2, 8], [2, 10], [3, 8], [3, 10], [2, 15], [1, 20], [3, 12], [2, 20]];
const SPEC = {42.195: [6, 8, 10, 12, 14], 21.0975: [[2, 3], [3, 3], [2, 5], [1, 8]], 10: [[5, 1], [6, 1], [4, 1.5], [3, 2]]};
const LONG_MRT = [5, 8, 10];

export function phaseOf(w, N) {
  if (w === N - 1) return "race";
  if (w >= N - 2) return "taper";
  const specStart = Math.max(0, N - 2 - 5);
  if (w >= specStart) return "spec";
  return w < Math.floor(specStart / 2) ? "base" : "build";
}

export function buildPlan(g = S.runGoal) {
  if (!g) return null;
  const N = weeksLeft(g);
  if (N < 1) return null;
  const now = today(), ws0 = weekStart(), cap = CAP[g.dist] || 32;
  const days = [...new Set(g.days)].sort(), long = days.includes(g.long) ? g.long : days[days.length - 1];
  const quality = days.includes(g.quality) && g.quality !== long ? g.quality : days.find(d => d !== long);
  // Echte Läufe bis heute zählen, dazu die geplanten langen Läufe ab heute
  const planned = [];
  const past = runs().filter(r => r.date <= now);
  const ref30 = key => { let m = 0; for (const r of past.concat(planned)) { const d = dayDiff(r.date, key); if (d >= 1 && d <= 30) m = Math.max(m, r.km); } return m; };
  // Ohne Lauf in den letzten 30 Tagen: Startwert aus der Ausgangslage; nach langer Pause vorsichtig (höchstens 8 km)
  const start = () => { const b = (g.base && g.base.longKm) || 5; return past.length && !ref30(now) ? Math.min(8, b) : b; };
  const weeks = []; let peak = 0, bi = 0, si = 0, lm = 0;
  for (let w = 0; w < N; w++) {
    const ws = keyAdd(ws0, 7 * w), phase = phaseOf(w, N), paused = isPaused(ws);
    const cut = !paused && w % 4 === 3 && (phase === "base" || phase === "build" || phase === "spec") && w < N - 3;
    const longDate = keyAdd(ws, long), ref = ref30(longDate) || start();
    let lkm, lmrt = 0, q = null;
    if (phase === "race") lkm = 0;
    else if (phase === "taper") lkm = r05(Math.max(peak, ref) * 0.55);
    else if (w === N - 3 && N >= 6) { lkm = r05(Math.max(peak, ref) * 0.8); lmrt = g.dist > 40 ? 10 : 0; }
    else if (cut) lkm = Math.max(3, r05(ref * 0.75));
    else lkm = Math.max(3, Math.min(cap, f05(ref * 1.1)));
    if (phase === "spec" && !cut && w !== N - 3 && g.dist > 40) lmrt = Math.min(LONG_MRT[lm++ % LONG_MRT.length], Math.floor(lkm / 3));
    if (phase !== "race" && phase !== "taper" && !paused) peak = Math.max(peak, lkm);
    // Lockere Läufe wachsen mit dem langen Lauf. Mehr Lauftage = kürzere lockere Läufe, damit der Umfang nicht davonläuft.
    const ef = days.length <= 3 ? 0.45 : days.length === 4 ? 0.35 : 0.28;
    const easy = Math.min(14, Math.max(4, r05((phase === "taper" ? peak * 0.55 : lkm) * ef)));
    // Harter Lauf je Phase
    if (phase === "base") q = {kind: "strides", n: 6};
    else if (phase === "build") { q = {kind: "thr", rep: THR[cut ? Math.max(0, bi - 2) : Math.min(bi, THR.length - 1)]}; if (!cut) bi++; }
    else if (phase === "spec") {
      const L = SPEC[g.dist] || SPEC[42.195], k = Math.min(si, L.length - 1);
      q = cut ? {kind: "thr", rep: THR[Math.min(2, THR.length - 1)]} : si % 2 && g.dist > 40 ? {kind: "thr", rep: THR[Math.min(4 + (si >> 1), THR.length - 1)]}
        : g.dist > 40 ? {kind: "mrt", km: L[Math.min(si >> 1, L.length - 1)]} : {kind: "rp", rep: L[k]};
      if (!cut) si++;
    } else if (phase === "taper") q = g.dist > 40 ? {kind: "mrt", km: 6} : {kind: "rp", rep: g.dist > 20 ? [2, 3] : [4, 1]};
    else q = {kind: "rp", rep: [1, 3], short: true};
    const items = [];
    if (!paused) for (const d of days) {
      const date = keyAdd(ws, d);
      if (phase === "race") {
        if (date === g.date) { items.push({date, kind: "race", km: g.dist}); continue; }
        if (date > g.date) continue;
        const left = dayDiff(date, g.date);
        if (left === 1) continue;                                   // Vortag frei
        if (d === quality && left >= 3) items.push({date, kind: "quality", km: 6, q});
        else items.push({date, kind: "easy", km: left <= 2 ? 3 : 5});
        continue;
      }
      if (d === long) items.push({date, kind: "long", km: lkm, mrt: lmrt});
      else if (d === quality) items.push({date, kind: "quality", km: qualityKm(q, easy), q});
      else items.push({date, kind: "easy", km: phase === "taper" ? Math.max(3, r05(easy * 0.7)) : easy});
    }
    if (phase === "race" && !items.some(i => i.kind === "race")) items.push({date: g.date, kind: "race", km: g.dist});
    items.sort((a, b) => a.date < b.date ? -1 : 1);
    const longItem = items.find(i => i.kind === "long");
    if (longItem && longItem.date >= now) planned.push({date: longItem.date, km: longItem.km});
    weeks.push({w, ws, phase, cut, paused, items, km: items.reduce((a, i) => a + i.km, 0)});
  }
  return {N, weeks, peak, long, quality};
}
// Kilometer eines harten Laufs: 2 km ein- und 2 km auslaufen plus der schnelle Teil (Schwelle grob 5 min/km)
function qualityKm(q, easy) {
  if (!q || q.kind === "strides") return easy;
  if (q.kind === "mrt") return q.km + 4;
  if (q.kind === "thr") return r05(4 + q.rep[0] * q.rep[1] / 5);
  if (q.kind === "rp") return r05(4 + q.rep[0] * q.rep[1]);
  return easy;
}
// Geplanter Lauf an einem Tag (oder null)
export function planFor(key, plan = buildPlan()) {
  if (!plan) return null;
  for (const w of plan.weeks) for (const i of w.items) if (i.date === key) return {...i, phase: w.phase, w: w.w};
  return null;
}
// Nächster geplanter Lauf ab heute
export function nextPlanned(plan = buildPlan()) {
  if (!plan) return null;
  const now = today();
  for (const w of plan.weeks) for (const i of w.items) if (i.date >= now && !(i.date === now && runsOn(now).length)) return {...i, phase: w.phase, w: w.w};
  return null;
}
// Planwoche, in der ein Tag liegt
export const weekOf = (key, plan) => plan ? plan.weeks.find(w => key >= w.ws && key < keyAdd(w.ws, 7)) || null : null;

// Gültigkeit beim Laden einer Sicherung (siehe store.sanitizeImport)
export function sanitize(d, bad) {
  const ok = v => typeof v === "number" && isFinite(v);
  const day = v => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null;
  const out = {};
  out.runs = (Array.isArray(d.runs) ? d.runs : []).filter(r => r && day(r.date) && ok(r.km) && r.km > 0 && r.km <= 400 && ok(r.sec) && r.sec >= 0 && r.sec < 7 * 86400).map(r => ({
    id: typeof r.id === "string" && /^[\w-]{1,40}$/.test(r.id) ? r.id : uid(), date: r.date, km: r.km, sec: Math.round(r.sec),
    type: RUN_TYPES.includes(r.type) ? r.type : "easy",
    ...(ok(r.rpe) && r.rpe >= 1 && r.rpe <= 10 ? {rpe: Math.round(r.rpe)} : {}), ...(ok(r.hr) && r.hr >= 40 && r.hr <= 230 ? {hr: Math.round(r.hr)} : {}),
    ...(typeof r.note === "string" && r.note ? {note: r.note.slice(0, 300)} : {})}));
  const g = d.runGoal;
  if (g && typeof g === "object" && DISTS.includes(g.dist) && day(g.date)) {
    const wd = v => Number.isInteger(v) && v >= 0 && v <= 6;
    const days = [...new Set((Array.isArray(g.days) ? g.days : []).filter(wd))].sort();
    out.runGoal = {dist: g.dist, date: g.date, target: ok(g.target) && g.target > 0 && g.target < 86400 ? Math.round(g.target) : 0,
      days: days.length >= 2 ? days : [1, 3, 6], long: wd(g.long) ? g.long : 6, quality: wd(g.quality) ? g.quality : 1,
      base: {weekKm: g.base && ok(g.base.weekKm) && g.base.weekKm >= 0 && g.base.weekKm <= 300 ? g.base.weekKm : 0, longKm: g.base && ok(g.base.longKm) && g.base.longKm >= 0 && g.base.longKm <= 60 ? g.base.longKm : 0},
      ...(g.test && ok(g.test.dist) && g.test.dist > 0 && g.test.dist <= 50 && ok(g.test.sec) && g.test.sec > 0 ? {test: {dist: g.test.dist, sec: Math.round(g.test.sec), ...(day(g.test.date) ? {date: g.test.date} : {})}} : {})};
  } else out.runGoal = null;
  return out;
}
