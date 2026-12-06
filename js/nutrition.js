// Ernährung: Energiebedarf, Makroziele und Lebensmittel-Rechnungen.
// Jede Zahl hier hat eine Quelle, siehe SOURCES unten und die Anzeige in der App.
// Texte: Bezeichnungen in den Listen (l, d, why, Mahlzeiten, Quellen-Beschreibung) übersetzt app.js beim Anzeigen,
// Sätze, die hier entstehen, laufen direkt über tx()/txn().
import {t as tx, tn as txn, lang, locale} from "./i18n.js";

export const PAL = [
  {v: 1.4, l: "Wenig aktiv", d: "Sitzende Arbeit, kaum Bewegung in der Freizeit"},
  {v: 1.55, l: "Leicht aktiv", d: "Sitzende Arbeit, 2–3 Trainings pro Woche"},
  {v: 1.7, l: "Aktiv", d: "Gehende oder stehende Arbeit, oder 4–5 Trainings pro Woche"},
  {v: 1.9, l: "Sehr aktiv", d: "Körperliche Arbeit und tägliches Training"},
];

// Wochenrate in % des Körpergewichts, Protein in g pro kg Körpergewicht
export const GOALS = {
  lose: {l: "Abbauen", rate: -0.005, protein: 2.0, why: "−0,5 % Körpergewicht pro Woche erhält Muskulatur besser als schnelles Abnehmen (Helms et al. 2014). Höheres Protein im Defizit schützt die Muskelmasse (Helms et al. 2014; Jäger et al. 2017)."},
  maintain: {l: "Halten", rate: 0, protein: 1.6, why: "Gewicht halten. 1,6 g Protein pro kg ist die Untergrenze: Ab hier steigern zusätzliche Mengen den Muskelaufbau im Mittel kaum noch, bei manchen lohnt es sich bis 2,2 g (Morton et al. 2018)."},
  gain: {l: "Aufbauen", rate: 0.0025, protein: 1.8, why: "+0,25 % Körpergewicht pro Woche hält den Fettzuwachs bei Trainierten gering (Iraki et al. 2019). 1,8 g Protein pro kg liegt sicher über dem Mittelwert von 1,6 g, das Vertrauensintervall reicht bis 2,2 g (Morton et al. 2018)."},
};
export const FAT_SHARE = 0.25;        // 25 % der Energie, innerhalb von 20–35 % (IOM 2005, DGE)
export const KCAL_PER_KG = 7700;      // Faustregel Energie pro kg Körpermasse (Näherung, Hall 2008)
export const SOURCES = [
  ["Mifflin et al. (1990)", "A new predictive equation for resting energy expenditure in healthy individuals. Am J Clin Nutr 51(2)", "https://pubmed.ncbi.nlm.nih.gov/2305711/"],
  ["Frankenfield et al. (2005)", "Comparison of predictive equations for resting metabolic rate in healthy adults. J Am Diet Assoc 105(5): Mifflin-St Jeor am genauesten", "https://pubmed.ncbi.nlm.nih.gov/15883556/"],
  ["FAO/WHO/UNU (2004)", "Human energy requirements: PAL-Werte 1,40–2,40", "https://www.fao.org/4/y5686e/y5686e00.htm"],
  ["Morton et al. (2018)", "Protein supplementation and resistance training: meta-analysis. Br J Sports Med 52(6): Plateau bei ca. 1,6 g/kg, 95-%-Intervall bis 2,2 g/kg", "https://pubmed.ncbi.nlm.nih.gov/28698222/"],
  ["Jäger et al. (2017)", "ISSN Position Stand: protein and exercise. J Int Soc Sports Nutr 14: 1,4–2,0 g/kg", "https://pubmed.ncbi.nlm.nih.gov/28642676/"],
  ["Helms et al. (2014)", "Evidence-based recommendations for natural bodybuilding contest preparation. J Int Soc Sports Nutr 11: 0,5–1 %/Woche, mehr Protein im Defizit", "https://pubmed.ncbi.nlm.nih.gov/24864135/"],
  ["Iraki et al. (2019)", "Nutrition recommendations for bodybuilders in the off-season. Sports 7(7): 0,25–0,5 %/Woche Zunahme", "https://pubmed.ncbi.nlm.nih.gov/31247944/"],
  ["Institute of Medicine (2005)", "Dietary Reference Intakes for Energy and Macronutrients: Fett 20–35 % der Energie", "https://nap.nationalacademies.org/catalog/10490"],
  ["WHO", "Body mass index: Untergewicht unter 18,5 kg/m²", "https://www.who.int/data/gho/data/themes/topics/topic-details/GHO/body-mass-index"],
  ["Ashwell et al. (2012)", "Waist-to-height ratio is a better screening tool than waist circumference and BMI. Obes Rev 13(3): Grenzwert 0,5", "https://pubmed.ncbi.nlm.nih.gov/22106927/"],
  ["WHO (2008)", "Waist circumference and waist–hip ratio: report of a WHO expert consultation. Messstellen Taille und Hüfte", "https://www.who.int/publications/i/item/9789241501491"],
  ["DGE (2024)", "Referenzwerte für die Nährstoffzufuhr: Ballaststoffe mindestens 30 g pro Tag", "https://www.dge.de/wissenschaft/referenzwerte/kohlenhydrate-ballaststoffe/"],
  ["USDA FoodData Central", "SR Legacy: Nährwerte der eingebauten Basis-Lebensmittel (Kohlenhydrate ohne Ballaststoffe gerechnet)", "https://fdc.nal.usda.gov/"],
  ["Hall (2008)", "What is the required energy deficit per unit weight loss? Int J Obes 32(3): 7700 kcal/kg nur als Näherung", "https://pubmed.ncbi.nlm.nih.gov/17848938/"],
];

export function age(birth, now = new Date()) {
  if (!birth) return null;
  const b = new Date(birth + "T00:00:00");
  if (isNaN(b)) return null;
  let a = now.getFullYear() - b.getFullYear();
  if (now.getMonth() < b.getMonth() || (now.getMonth() === b.getMonth() && now.getDate() < b.getDate())) a--;
  return a;
}

export const missing = (p, kg) => [
  !p.birth && tx("Geburtsdatum"), !p.sex && tx("Geschlecht"), !p.height && tx("Größe"), !kg && tx("Gewicht"),
].filter(Boolean);

// Grundumsatz nach Mifflin-St Jeor. Bei „keine Angabe“ der Mittelwert beider Formeln.
export function bmr(sex, kg, cm, years) {
  const base = 10 * kg + 6.25 * cm - 5 * years;
  return sex === "m" ? base + 5 : sex === "w" ? base - 161 : base - 78;
}

/* Schutzgrenzen:
   - Mifflin-St Jeor wurde an Erwachsenen von 19–78 Jahren entwickelt (Mifflin et al. 1990). Unter 18 rechnet SATZ nicht.
   - BMI unter 18,5 gilt als Untergewicht (WHO). Dann kein Defizit, „Abbauen“ wird zu „Halten“.
   - Energie nie unter dem Grundumsatz und nie unter 1200 kcal.
   - Fett mindestens 0,6 g pro kg (Helms et al. 2014: Fett nicht drastisch senken; IOM: mind. 20 % der Energie). */
export const MIN_AGE = 18, MIN_KCAL = 1200, MIN_FAT_PER_KG = 0.6;
export const bmi = (kg, cm) => cm ? kg / (cm / 100) ** 2 : 0;
export function computeTargets(p, kg) {
  const years = age(p.birth);
  if (missing(p, kg).length || years == null) return null;
  if (years < MIN_AGE) return {blocked: "age", years};
  const warnings = [];
  let g = GOALS[p.goal] || GOALS.maintain;
  const b = bmr(p.sex, kg, p.height, years), bm = bmi(kg, p.height);
  if (bm < 18.5 && g.rate < 0) { g = GOALS.maintain; warnings.push(tx("Dein BMI liegt bei {bmi}, also im Untergewicht (unter {limit}). SATZ rechnet deshalb ohne Defizit.", {bmi: bm.toLocaleString(locale(), {minimumFractionDigits: 1, maximumFractionDigits: 1}), limit: (18.5).toLocaleString(locale())})); }
  if (years > 78) warnings.push(tx("Die Formel wurde nur bis 78 Jahre geprüft. Der Wert kann stärker abweichen."));
  // Übernommener echter Verbrauch ersetzt Grundumsatz × PAL
  const tdee = p.tdeeAdj ? p.tdeeAdj.tdee : b * p.pal;
  const delta = kg * g.rate * KCAL_PER_KG / 7;
  let kcal = Math.round((tdee + delta) / 10) * 10;
  const floor = Math.max(MIN_KCAL, Math.round(b / 10) * 10);
  if (kcal < floor) { kcal = floor; warnings.push(tx("Das Ziel wurde auf {floor} kcal angehoben: nie unter dem Grundumsatz und nie unter {min} kcal.", {floor, min: MIN_KCAL})); }
  const protein = Math.round(kg * g.protein);
  const fat = Math.max(Math.round(kcal * FAT_SHARE / 9), Math.round(kg * MIN_FAT_PER_KG));
  const carbs = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4));
  return {kcal, p: protein, c: carbs, f: fat, warnings,
    steps: {years, bmr: Math.round(b), pal: p.pal, tdee: Math.round(tdee), adj: p.tdeeAdj || null, delta: Math.round(delta), goal: g, kg, bmi: bm}};
}

/* Adaptiver Bedarf (Energiebilanz-Methode):
   Verbrauch ≈ mittlere Zufuhr − Gewichtsänderung × 7700 kcal/kg ÷ Tage.
   Die Gewichtsänderung kommt aus der Trendlinie (lineare Regression) aller Wiegungen im Zeitraum,
   damit einzelne Wasserschwankungen kaum ins Gewicht fallen. 7700 kcal/kg ist eine Näherung (Hall 2008).
   Zufuhr: nur Tage mit Einträgen zählen. Wer nicht alles einträgt, bekommt einen zu niedrigen Wert,
   darum braucht SATZ mindestens 14 Tage und 80 % eingetragene Tage, sonst gibt es keinen Vorschlag.
   Halb eingetragene Tage (nur Frühstück o. Ä.) drücken den Schnitt und damit den Verbrauch. Ein Tag zählt darum nur,
   wenn er mindestens die Hälfte eines typischen vollen Tages erreicht (oberes Quartil aller eingetragenen Tage); mindestens 10 Tage müssen übrig bleiben.
   Echte Fastentage fallen dabei auch heraus, das verschiebt den Wert leicht nach oben (sichere Seite beim Abnehmen). */
export const ADAPT = {minDays: 14, maxDays: 28, minLogged: 0.8, minWeighins: 5, partial: 0.5, minFull: 10};
export function adaptiveTdee(food, weights, todayKey) {
  const DAY = 864e5, t0 = new Date(todayKey + "T12:00:00");
  const k = d => new Date(d + "T12:00:00");
  // gestern als letzter Tag: heute ist meist noch nicht fertig eingetragen
  const end = new Date(t0 - DAY), byDay = {};
  food.forEach(e => { const d = k(e.date); if (d <= end && d > end - ADAPT.maxDays * DAY) byDay[e.date] = (byDay[e.date] || 0) + e.per100.kcal * e.grams / 100; });
  const days = Object.keys(byDay).sort();
  if (!days.length) return {ok: false, need: tx("Trag mindestens {n} Tage dein Essen ein und wiege dich mehrmals pro Woche.", {n: ADAPT.minDays}), logged: 0, span: 0};
  const start = k(days[0]), span = Math.round((end - start) / DAY) + 1, logged = days.length;
  const ws = weights.filter(w => k(w.date) >= start && k(w.date) <= t0);
  const status = {logged, span, weighins: ws.length};
  if (span < ADAPT.minDays) return {...status, ok: false, need: txn(ADAPT.minDays - span, "Noch {n} Tag eintragen. SATZ braucht mindestens {min} Tage.", "Noch {n} Tage eintragen. SATZ braucht mindestens {min} Tage.", {min: ADAPT.minDays})};
  if (logged / span < ADAPT.minLogged) return {...status, ok: false, need: tx("Du hast an {n} von {m} Tagen eingetragen. Für einen verlässlichen Wert braucht es mindestens 80 %, sonst wirkt dein Verbrauch zu niedrig.", {n: logged, m: span})};
  if (ws.length < ADAPT.minWeighins || (k(ws.at(-1).date) - k(ws[0].date)) / DAY < 10) return {...status, ok: false, need: tx("Wiege dich öfter: mindestens {n} Mal, verteilt über 10 Tage oder mehr (bisher {m}).", {n: ADAPT.minWeighins, m: ws.length})};
  const xs = ws.map(w => (k(w.date) - start) / DAY), ys = ws.map(w => w.kg), n = xs.length;
  const mx = xs.reduce((a, b) => a + b) / n, my = ys.reduce((a, b) => a + b) / n;
  const slope = xs.reduce((a, x, i) => a + (x - mx) * (ys[i] - my), 0) / xs.reduce((a, x) => a + (x - mx) ** 2, 0);   // kg pro Tag
  // Bezug: oberes Quartil statt Median, damit auch viele halbe Tage den Maßstab nicht nach unten ziehen
  const sorted = days.map(d => byDay[d]).sort((a, b) => a - b), ref = sorted[Math.floor((sorted.length - 1) * 0.75)];
  const full = days.filter(d => byDay[d] >= ref * ADAPT.partial), skipped = logged - full.length;
  if (full.length < ADAPT.minFull) return {...status, skipped, ok: false, need: tx("{n} Tage wirken unvollständig eingetragen (weniger als die Hälfte eines normalen Tages). Trag ganze Tage ein, damit SATZ rechnen kann.", {n: skipped})};
  const intake = full.reduce((a, d) => a + byDay[d], 0) / full.length;
  const tdee = Math.round((intake - slope * KCAL_PER_KG) / 10) * 10;
  return {...status, ok: true, skipped, full: full.length, intake: Math.round(intake), slopeWeek: Math.round(slope * 7 * 100) / 100, tdee};
}

export function activeTargets(p, kg) {
  if (p.manual && p.kcal) return {kcal: p.kcal, p: p.p || 0, c: p.c || 0, f: p.f || 0, manual: true};
  const t = computeTargets(p, kg);
  return t && !t.blocked ? {...t, manual: false} : null;
}

// Ballaststoffe (fib) sind optional: alte Einträge haben keine. sumEntries zählt mit, wie viele Einträge einen Wert haben.
export const macrosFor = (per100, grams) => ({
  kcal: per100.kcal * grams / 100, p: per100.p * grams / 100, c: per100.c * grams / 100, f: per100.f * grams / 100,
  fib: per100.fib != null ? per100.fib * grams / 100 : null,
});
export function sumEntries(entries) {
  return entries.reduce((a, e) => { const m = macrosFor(e.per100, e.grams); a.kcal += m.kcal; a.p += m.p; a.c += m.c; a.f += m.f; if (m.fib != null) { a.fib += m.fib; a.fibN++; } return a; }, {kcal: 0, p: 0, c: 0, f: 0, fib: 0, fibN: 0});
}
// Plausibilität: Energie aus Makros (4/4/9 kcal pro g, Atwater; Ballaststoffe 2 kcal pro g nach EU-Verordnung 1169/2011)
export const atwater = m => m.p * 4 + m.c * 4 + m.f * 9 + (m.fib || 0) * 2;
// Ballaststoffe: DGE-Richtwert mindestens 30 g pro Tag für Erwachsene
export const FIBER_GOAL = 30;

/* Wochenschnitt: die 7 Tage vor dem gewählten Tag (der Tag selbst ist meist noch nicht fertig).
   Gezählt werden nur Tage mit Einträgen; wie viele das sind, steht dabei. */
export function weekAvg(food, dayKey) {
  const end = new Date(dayKey + "T12:00:00"), keys = [];
  for (let i = 7; i >= 1; i--) keys.push(new Date(end - i * 864e5).toLocaleDateString("sv"));
  const by = {}; food.forEach(e => { if (keys.includes(e.date)) (by[e.date] = by[e.date] || []).push(e); });
  const days = Object.keys(by);
  if (!days.length) return null;
  const tot = days.map(d => sumEntries(by[d])).reduce((a, s) => { for (const k of ["kcal", "p", "c", "f", "fib", "fibN"]) a[k] += s[k]; return a; }, {kcal: 0, p: 0, c: 0, f: 0, fib: 0, fibN: 0});
  const n = days.length;
  return {days: n, from: keys[0], to: keys[6], kcal: tot.kcal / n, p: tot.p / n, c: tot.c / n, f: tot.f / n, fib: tot.fib / n, fibN: tot.fibN};
}

/* Rezept: Nährwerte pro 100 g aus den Zutaten. „total“ ist das Gewicht des fertigen Gerichts (Kochen verändert Wasser),
   ohne Angabe die Summe der Zutaten. Eine Portion ist total ÷ portions. */
export function recipeValues(items, total, portions) {
  const sum = items.reduce((a, it) => { const m = macrosFor(it.per100, it.grams); a.kcal += m.kcal; a.p += m.p; a.c += m.c; a.f += m.f; if (m.fib != null) a.fib += m.fib; else a.fibMissing = true; return a; }, {kcal: 0, p: 0, c: 0, f: 0, fib: 0, fibMissing: false});
  const raw = items.reduce((a, it) => a + it.grams, 0), t = total > 0 ? total : raw;
  if (!t) return null;
  const r = v => Math.round(v / t * 1000) / 10;
  const per100 = {kcal: Math.round(sum.kcal / t * 100), p: r(sum.p), c: r(sum.c), f: r(sum.f), ...(sum.fibMissing ? {} : {fib: r(sum.fib)})};
  return {per100, total: Math.round(t), serving: Math.round(t / Math.max(1, portions || 1)), sum};
}

export const MEALS = [["fruehstueck", "Frühstück"], ["mittag", "Mittagessen"], ["abend", "Abendessen"], ["snack", "Snacks"]];

/* ---------- Open Food Facts ----------
   Die Textsuche ist bei Open Food Facts auf etwa 10 Anfragen pro Minute begrenzt, darum nur auf Knopfdruck. */
const OFF = "https://world.openfoodfacts.org";
/* Open Food Facts wird von Freiwilligen gepflegt. Häufigster Fehler: kJ im kcal-Feld (Wert etwa 4,2-mal zu hoch).
   Passt der kcal-Wert nicht zu den Makros (Atwater 4/4/9), der kJ-Umrechnung aber schon, wird umgerechnet.
   Über 900 kcal pro 100 g ist unmöglich (reines Fett hat etwa 900); dann zählen die Makros. */
export function fixKcal(kcal, m) {
  const at = atwater(m), tol = v => Math.max(40, v * 0.3);
  if (!(kcal >= 0)) return null;
  if (at >= 50 && Math.abs(kcal - at) > tol(at) && Math.abs(kcal / 4.184 - at) <= tol(at)) return Math.round(kcal / 4.184);
  if (kcal > 900) return at > 0 && at <= 900 ? Math.round(at) : null;
  return kcal;
}
/* Fehlende Makros nicht still als 0 übernehmen: Das Produkt bekommt „missing“ (Liste der fehlenden Felder),
   die App leitet es dann ins Formular zum Ergänzen von der Verpackung. */
export const MACRO_FIELDS = [["p", "proteins_100g"], ["c", "carbohydrates_100g"], ["f", "fat_100g"]];
const has = v => v !== undefined && v !== null && v !== "" && isFinite(+v);
function fromOff(p) {
  const n = p.nutriments || {};
  let kcal = has(n["energy-kcal_100g"]) ? +n["energy-kcal_100g"] : has(n["energy_100g"]) ? n["energy_100g"] / 4.184 : null;
  const missing = MACRO_FIELDS.filter(([, k]) => !has(n[k])).map(([m]) => m);
  if (kcal == null) missing.unshift("kcal");
  const m = {p: has(n.proteins_100g) ? +n.proteins_100g : null, c: has(n.carbohydrates_100g) ? +n.carbohydrates_100g : null, f: has(n.fat_100g) ? +n.fat_100g : null};
  // kJ-Korrektur braucht alle Makros; fehlt eins, prüft SATZ nur die harte Obergrenze
  if (kcal != null) kcal = missing.length ? (kcal > 900 ? null : Math.round(kcal)) : fixKcal(kcal, m);
  if (kcal == null && !missing.includes("kcal")) missing.unshift("kcal");
  if (missing.length === 4) return null;
  if (has(n.fiber_100g) && +n.fiber_100g >= 0 && +n.fiber_100g <= 100) m.fib = +n.fiber_100g;
  // Getränke: Open Food Facts gibt Nährwerte dann pro 100 ml an
  const ml = p.product_quantity_unit === "ml" || /\d\s*(ml|cl|l)\b/i.test(p.quantity || "");
  return {name: p["product_name_" + lang()] || p.product_name_de || p.product_name || tx("Unbenanntes Produkt"), brand: (p.brands || "").split(",")[0].trim(), barcode: p.code || "",
    per100: {kcal, ...m},
    serving: +p.serving_quantity || 0, source: "off", ...(ml ? {unit: "ml"} : {}), ...(missing.length ? {missing} : {})};
}
const FIELDS = "code,product_name,product_name_de,product_name_en,brands,nutriments,serving_quantity,quantity,product_quantity_unit";
export async function offProduct(code) {
  const r = await fetch(`${OFF}/api/v2/product/${encodeURIComponent(code)}.json?fields=${FIELDS}`);
  if (!r.ok && r.status !== 404) throw new Error("netz");
  const j = await r.json();
  return j.status === 1 && j.product ? fromOff({...j.product, code}) : null;
}
export async function offSearch(q) {
  const r = await fetch(`${OFF}/cgi/search.pl?search_terms=${encodeURIComponent(q)}&json=1&page_size=25&cc=de&sort_by=unique_scans_n&fields=${FIELDS}`);
  if (!r.ok) throw new Error("netz");
  const j = await r.json();
  return (j.products || []).map(fromOff).filter(Boolean);
}

/* ---------- Nährwerttabelle als Text lesen ----------
   Der Text kommt aus der iOS-Funktion „Text scannen“ (oder eingetippt). Regeln:
   - Energie: erste Zahl vor „kcal“; fehlt kcal, erste Zahl vor „kJ“ ÷ 4,184.
   - Fett, Kohlenhydrate, Eiweiß: erste Zahl nach dem Stichwort. „davon …“-Zeilen (gesättigte Fettsäuren, Zucker)
     kommen in Tabellen nach der Hauptzeile und zählen nicht, weil immer das erste Vorkommen gilt.
   - Bei zwei Spalten (pro 100 g | pro Portion) steht die 100-g-Spalte fast immer zuerst, darum die erste Zahl.
   - „<0,5 g“ wird als 0,5 gelesen (Obergrenze, auf der sicheren Seite).
   Das Ergebnis landet nie direkt im Speicher, sondern im Formular zum Prüfen. */
const NUM = String.raw`(\d+(?:[.,]\d+)?)`;
// Wortgrenzen über Buchstaben-Klassen, weil \b bei „ß“ und Umlauten nicht greift
const W = (alts) => new RegExp(String.raw`(?<!\p{L})(?:${alts})(?!\p{L})`, "iu");
const LABEL_RX = {
  f: W("fett|fat|lipides?"),
  c: W("kohlenhydrate?|carbohydrates?|glucides?"),
  p: W("eiwei(?:ß|ss)|proteine?s?|prot[eé]ines?"),
  fib: W("ballaststoffe|fibre|fiber|fibres alimentaires"),
};
const toNum = s => +s.replace(",", ".");
export function parseLabel(text) {
  const t = String(text || "").replace(/ /g, " ").replace(/(\d)\s+([.,])\s*(\d)/g, "$1$2$3");
  const out = {kcal: null, p: null, c: null, f: null, fib: null};
  let m = t.match(new RegExp(NUM + String.raw`\s*kcal`, "i"));
  if (m) out.kcal = Math.round(toNum(m[1]));
  else if ((m = t.match(new RegExp(NUM + String.raw`\s*kj`, "i")))) out.kcal = Math.round(toNum(m[1]) / 4.184);
  for (const [k, rx] of Object.entries(LABEL_RX)) {
    const i = t.search(rx); if (i < 0) continue;
    const after = t.slice(i).replace(rx, "").slice(0, 60);
    const n = after.match(new RegExp(String.raw`^[^\d\n]{0,25}?<?\s*` + NUM));
    if (n) out[k] = toNum(n[1]);
  }
  const missing = ["kcal", "p", "c", "f"].filter(k => out[k] == null);
  if (out.fib == null) delete out.fib;
  return {per100: out, missing, ml: /100\s*ml/i.test(t), found: 4 - missing.length};
}
