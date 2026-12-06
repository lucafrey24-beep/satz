// Einführung (0.12.0): ein geführter Rundgang durch die echte App, Schritt für Schritt.
// Abgedunkelt wird alles außer dem gezeigten Element. Bei den Tab-Schritten muss man den leuchtenden Tab selbst
// antippen, alles andere ist gesperrt. „Überspringen“ gibt es in jedem Schritt (keine Falle, WCAG 2.1.2).
// Der Rundgang verändert keine Daten: Er startet kein Training und legt nichts an. Gespeichert wird nur
// settings.tourDone, damit er nicht noch einmal von selbst kommt. Unter Mehr → Einführung startet er neu.
import * as I from "./i18n.js";
const tx = I.t;

// Texte als deutsche Schlüssel, damit tools/i18n-check.js sie findet
const STEPS = () => [
  {t: tx("Willkommen bei SATZ"), b: tx("In acht kurzen Schritten siehst du, wo alles liegt. Du kannst jederzeit überspringen und die Einführung später unter Mehr neu starten."), next: tx("Los geht’s")},
  {hash: "#/heute", sel: ".weekcard", t: tx("Heute"), b: tx("Oben steht, welcher Trainingstag als Nächstes dran ist. Darunter siehst du deine Woche und dein Wochenziel. Über „Kalender, Ruhetage, Pausen“ verschiebst du Tage.")},
  {hash: "#/heute", sel: '[data-act="start"]', t: tx("Training starten"), b: tx("Hier beginnt dein Training im Vollbild: Gewicht und Wiederholungen eintragen, Satz bestätigen, dann läuft die Pause. SATZ sagt dir, wann du steigern kannst. Während der Einführung bleibt der Knopf gesperrt.")},
  {tab: "plaene", sel: ['.card[aria-labelledby^="p-"]', ".card"], t: tx("Pläne"), tap: tx("Tippe unten auf „Pläne“."), b: tx("Hier liegen deine Pläne. Mit „Bearbeiten“ tauschst du Übungen, änderst Sätze und Wiederholungen oder legst eigene Übungen an. Weiter unten findest du fertige Pläne.")},
  {tab: "verlauf", sel: ".monthcard", t: tx("Verlauf"), tap: tx("Tippe unten auf „Verlauf“."), b: tx("Dein Rückblick pro Monat, dazu Körpergewicht, Körpermaße und wie sich jede Übung entwickelt.")},
  {tab: "ernaehrung", sel: [".fbtn.add", ".mealh"], t: tx("Ernährung"), tap: tx("Tippe unten auf „Ernährung“."), b: tx("Dein Ernährungstagebuch. Mit „+“ bei einer Mahlzeit trägst du etwas ein: über die Suche, den Barcode oder aus Zuletzt und Favoriten.")},
  {tab: "mehr", sel: '[data-act="tour"]', t: tx("Mehr"), tap: tx("Tippe unten auf „Mehr“."), b: tx("Profil, Darstellung, Sprache und deine Daten. Sichere hier ab und zu deine Trainings als Datei. Ganz unten startest du diese Einführung neu.")},
  {t: tx("Fertig"), b: tx("Du kennst jetzt alle Bereiche. Viel Erfolg beim Training!"), next: tx("Fertig")},
];

let st = null; // {i, phase: "tap" | "show", steps}
let deps = null;
const $ = s => document.querySelector(s);

export function init(d) { deps = d; }
export const running = () => !!st;

export function start() {
  if (st) return;
  st = {i: 0, phase: "show", steps: STEPS(), last: ""};
  const root = document.createElement("div");
  root.className = "tour"; root.id = "tour";
  root.innerHTML = `<div class="tour-b" data-side="t"></div><div class="tour-b" data-side="r"></div><div class="tour-b" data-side="b"></div><div class="tour-b" data-side="l"></div>
    <div class="tour-hole" aria-hidden="true"></div>
    <section class="tour-pop" role="dialog" aria-modal="false" aria-labelledby="tour-h" aria-describedby="tour-p"></section>`;
  document.body.appendChild(root);
  root.addEventListener("click", onClick);
  window.addEventListener("hashchange", onHash);
  window.addEventListener("resize", place);
  document.addEventListener("keydown", onKey, true);
  $("#view").addEventListener("scroll", place, {passive: true});
  loop();
  show();
}

function stop(done) {
  if (!st) return;
  st = null;
  const r = $("#tour"); if (r) r.remove();
  window.removeEventListener("hashchange", onHash);
  window.removeEventListener("resize", place);
  document.removeEventListener("keydown", onKey, true);
  $("#view").removeEventListener("scroll", place);
  unlock();
  deps.finish(done);
}

// Sperren: Bei Erklär-Schritten ist die ganze App inert, nur die Sprechblase bleibt bedienbar.
// Beim Tab-Schritt bleibt nur der gesuchte Tab erreichbar (auch mit VoiceOver und Tastatur).
const lockEls = () => [$(".app > .appbar"), $("#view"), $("#mini"), $(".skip"), ...document.querySelectorAll("#tabs a")];
function lock(tab) {
  lockEls().forEach(el => { if (el) el.inert = !(tab && el.matches && el.matches(`#tabs a[data-tab="${tab}"]`)); });
}
function unlock() { lockEls().forEach(el => { if (el) el.inert = false; }); }

function cur() { return st.steps[st.i]; }
function target() {
  const s = cur();
  if (s.tab && st.phase === "tap") return $(`#tabs a[data-tab="${s.tab}"]`);
  if (!s.sel) return null;
  // Mehrere Selektoren: der erste, der etwas Sichtbares findet, gewinnt
  for (const q of [].concat(s.sel)) { const el = $("#view").querySelector(q); if (el && el.getClientRects().length) return el; }
  return null;
}

function show() {
  const s = cur(), n = st.steps.length;
  if (s.tab) st.phase = location.hash.startsWith("#/" + s.tab) && !location.hash.slice(2).includes("/") ? "show" : "tap";
  else st.phase = "show";
  if (s.hash && location.hash !== s.hash) { deps.go(s.hash); }
  lock(st.phase === "tap" ? s.tab : null);
  const pop = $("#tour .tour-pop"), tap = st.phase === "tap";
  const first = st.i === 0, last = st.i === n - 1;
  pop.innerHTML = `<div class="tour-txt"><p class="tour-n" aria-hidden="true">${tx("Schritt {n} von {m}", {n: st.i + 1, m: n})}</p>
    <h2 id="tour-h" tabindex="-1"><span class="sr">${tx("Einführung, Schritt {n} von {m}", {n: st.i + 1, m: n})}: </span>${s.t}</h2>
    <p id="tour-p">${tap ? s.tap : s.b}</p>
    </div><div class="tour-dots" aria-hidden="true">${st.steps.map((x, k) => `<i class="${k < st.i ? "d" : k === st.i ? "on" : ""}"></i>`).join("")}</div>
    <div class="tour-btns">
      ${last ? "" : `<button type="button" class="btn small" data-tour="skip">${tx("Überspringen")}</button>`}
      ${!first && !last ? `<button type="button" class="btn small" data-tour="back">${tx("Zurück")}</button>` : ""}
      ${tap ? "" : `<button type="button" class="btn small primary" data-tour="next">${s.next || tx("Weiter")}</button>`}
    </div>`;
  $("#tour").classList.toggle("tapmode", tap);
  st.last = "";
  place();
  requestAnimationFrame(() => {
    const t = target();
    // Ziel nach oben unter die Titelleiste scrollen, damit unten Platz für die Sprechblase bleibt
    if (t && !tap) { const v = $("#view"), top = $("#appbar").getBoundingClientRect().bottom; v.scrollTop += t.getBoundingClientRect().top - top - 10; }
    place();
    const h = pop.querySelector("#tour-h"); if (h) h.focus({preventScroll: true});
  });
}

// Loch, Sperrflächen und Sprechblase an das Ziel legen. Ohne Ziel: alles abgedunkelt, Blase in der Mitte.
function place() {
  if (!st) return;
  const root = $("#tour"); if (!root) return;
  const t = target(), W = innerWidth, H = innerHeight, pad = 6;
  let r = t ? t.getBoundingClientRect() : null;
  // Bei Seiten-Zielen nur den sichtbaren Teil zwischen Titelleiste und Tab-Leiste zeigen
  const tabs = $("#tabs"), top = st.phase === "tap" ? 0 : $("#appbar").getBoundingClientRect().bottom;
  const bot = st.phase === "tap" || !tabs || tabs.hidden ? H : tabs.getBoundingClientRect().top;
  if (r) r = {l: Math.max(0, r.left - pad), t: Math.max(top, r.top - pad), r: Math.min(W, r.right + pad), b: Math.min(bot, r.bottom + pad)};
  if (r && r.b - r.t < 20) r = null;
  const key = r ? [r.l, r.t, r.r, r.b, W, H].map(Math.round).join() : "none" + W + H;
  if (key === st.last) return;
  st.last = key;
  const hole = root.querySelector(".tour-hole"), B = s => root.querySelector(`[data-side="${s}"]`);
  const set = (el, x, y, w, h) => Object.assign(el.style, {left: x + "px", top: y + "px", width: Math.max(0, w) + "px", height: Math.max(0, h) + "px"});
  root.classList.toggle("nohole", !r);
  if (r) {
    set(hole, r.l, r.t, r.r - r.l, r.b - r.t);
    set(B("t"), 0, 0, W, r.t); set(B("b"), 0, r.b, W, H - r.b);
    set(B("l"), 0, r.t, r.l, r.b - r.t); set(B("r"), r.r, r.t, W - r.r, r.b - r.t);
  } else {
    set(B("t"), 0, 0, W, H); ["r", "b", "l"].forEach(s => set(B(s), 0, 0, 0, 0));
  }
  // Erklär-Schritt mit Ziel: das Ziel selbst ist gesperrt, nur anschauen
  root.classList.toggle("blockhole", !!r && st.phase !== "tap");
  const pop = root.querySelector(".tour-pop");
  pop.style.top = pop.style.bottom = pop.style.maxHeight = "";
  pop.classList.remove("center");
  if (!r) { pop.classList.add("center"); return; }
  const below = H - r.b, above = r.t;
  // Großes Ziel, kaum Platz daneben (z. B. bei großer Schrift): Blase unten über das Ziel legen
  if (Math.max(below, above) < 220) { pop.style.bottom = "12px"; pop.style.maxHeight = (H * .6) + "px"; }
  else if (below >= above) { pop.style.top = (r.b + 12) + "px"; pop.style.maxHeight = (below - 24) + "px"; }
  else { pop.style.bottom = (H - r.t + 12) + "px"; pop.style.maxHeight = (above - 24) + "px"; }
}
// Ziele können sich nach dem Zeichnen noch bewegen (Schrift geladen, Animation): kurz nachführen
function loop() { if (!st) return; place(); setTimeout(loop, 250); }

function next() {
  if (st.i >= st.steps.length - 1) return stop(true);
  st.i++; show();
}
function back() {
  if (st.i === 0) return;
  st.i--;
  const s = cur();
  if (s.tab) deps.go("#/" + s.tab);
  show();
}

function onClick(ev) {
  const b = ev.target.closest("[data-tour]");
  if (!b) return;
  const a = b.dataset.tour;
  if (a === "next") next();
  else if (a === "back") back();
  else if (a === "skip") stop(false);
}
function onHash() {
  if (!st) return;
  const s = cur();
  // Gesuchten Tab angetippt: Erklärung zur Seite zeigen
  if (s.tab && st.phase === "tap" && location.hash === "#/" + s.tab) { deps.say(tx("{name} geöffnet.", {name: s.t})); show(); return; }
  st.last = "";
  requestAnimationFrame(place);
}
function onKey(ev) {
  if (!st) return;
  if (ev.key === "Escape") { ev.preventDefault(); stop(false); }
}
