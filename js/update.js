// Hinweis „Neue Version verfügbar“ (ab 0.12.1).
// Früher hat sich die App beim Zurückkehren still neu geladen. Jetzt wartet die neue Version, bis man oben im Hinweis
// „Aktualisieren“ tippt. Während eines Trainings erscheint kein Hinweis und es wird nie neu geladen.
//
// Woher die App weiß, dass es etwas Neues gibt: version.json im Repo (bei jedem Release mit pflegen: Nummer und
// 2–3 Stichpunkte je Sprache, neueste zuerst). Die Datei wird immer frisch vom Server geholt (nie aus dem Cache),
// beim Start und beim Zurückkehren in den Vordergrund (höchstens alle 30 s).
//
// Nutzerdaten werden hier nie gelesen oder geschrieben. „Später“ merkt sich nur sessionStorage (verschwindet mit der App).
const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"})[c]);
// "0.12.1" > "0.12.0"
export const newer = (a, b) => {
  const x = String(a).split(".").map(Number), y = String(b).split(".").map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d > 0; }
  return false;
};
const tx = (s, v) => cfg.t(s, v);
const LATER = "satz-update-spaeter", LATER_MS = 6 * 3600 * 1000;

let cfg = null, remote = null, reg = null, wanted = false, announced = "", lastCheck = 0;

// Stichpunkte aller Versionen nach `from` bis `to` (beide Grenzen: from ausgeschlossen, to eingeschlossen)
export function notesBetween(from, to) {
  if (!remote || !Array.isArray(remote.notes)) return [];
  const l = cfg.lang();
  return remote.notes.filter(n => n && n.v && newer(n.v, from || "0") && !newer(n.v, to))
    .map(n => ({v: n.v, items: (n[l] || n.de || []).filter(x => typeof x === "string")}));
}
const notesHtml = list => list.map(n => `${list.length > 1 ? `<p class="upd-v">${esc(tx("Version {v}", {v: n.v}))}</p>` : ""}<ul>${n.items.map(i => `<li>${esc(i)}</li>`).join("")}</ul>`).join("");

async function fetchRemote() {
  try {
    const r = await fetch("version.json?t=" + Date.now(), {cache: "no-store"});
    if (!r.ok) return null;
    const j = await r.json();
    if (j && typeof j.version === "string") remote = j;
    return remote;
  } catch (e) { return null; }
}
const pending = () => remote && newer(remote.version, cfg.version);
const later = () => { try { const x = JSON.parse(sessionStorage.getItem(LATER) || "null"); return x && x.v === remote.version && Date.now() - x.t < LATER_MS; } catch (e) { return false; } };

// Zeichnet den Hinweis über dem Inhalt oder entfernt ihn. Wird auch bei jedem Seitenwechsel aufgerufen,
// damit der Hinweis nach dem Training erscheint.
export function refresh() {
  if (!cfg) return;
  let box = $("#upd");
  const show = pending() && !cfg.isTraining() && !later();
  if (!show) { if (box) box.remove(); return; }
  if (!box) {
    box = document.createElement("section");
    box.id = "upd"; box.className = "upd";
    box.setAttribute("aria-labelledby", "upd-h");
    $("#view").before(box);
  }
  const notes = notesBetween(cfg.version, remote.version), open = box.querySelector("details[open]");
  box.innerHTML = `<div class="upd-top"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="currentColor"/><path d="M12 6.8v8M8.4 11.6 12 15.2l3.6-3.6" fill="none" stroke="var(--on-tint)" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>
    <h2 id="upd-h">${esc(tx("Neue Version {v} verfügbar", {v: remote.version}))}</h2></div>
    ${notes.some(n => n.items.length) ? `<details${open ? " open" : ""}><summary>${esc(tx("Was ist neu?"))}</summary>${notesHtml(notes)}</details>` : ""}
    <div class="row-btns"><button type="button" class="btn small primary" id="updGo">${esc(tx("Aktualisieren"))}</button><button type="button" class="btn small" id="updLater">${esc(tx("Später"))}</button></div>`;
  box.querySelector("#updGo").onclick = apply;
  box.querySelector("#updLater").onclick = () => {
    try { sessionStorage.setItem(LATER, JSON.stringify({v: remote.version, t: Date.now()})); } catch (e) {}
    box.remove(); cfg.say(tx("Später. Der Hinweis kommt beim nächsten Öffnen wieder.")); $("#view").focus({preventScroll: true});
  };
  if (announced !== remote.version) { announced = remote.version; cfg.say(tx("Neue Version {v} verfügbar", {v: remote.version})); }
}

// „Aktualisieren“: wartende neue Version übernehmen und einmal neu laden. Gibt es (noch) keine wartende,
// lädt die App einfach neu: Der Service Worker holt Dateien zuerst aus dem Netz, also kommt die neue Version.
export function apply() {
  if (cfg.isTraining()) return;
  wanted = true;
  const b = $("#updGo"); if (b) { b.disabled = true; b.textContent = tx("Wird aktualisiert …"); }
  if (reg && reg.waiting) { reg.waiting.postMessage({type: "skip"}); setTimeout(() => location.reload(), 4000); }
  else location.reload();
}

// Prüfen. manual = über „Nach Updates suchen“ unter Mehr → Über SATZ. Antwort: "neu" | "aktuell" | "offline"
export async function check(manual) {
  if (!cfg) return "offline";
  lastCheck = Date.now();
  if (reg) reg.update().catch(() => {});
  const r = await fetchRemote();
  if (manual) { try { sessionStorage.removeItem(LATER); } catch (e) {} }
  // Läuft schon der neueste Code (der Service Worker lädt zuerst aus dem Netz), aber ein neuer Service Worker wartet
  // noch: still übernehmen, ohne Neuladen. Sonst bliebe der alte Cache liegen.
  if (r && !pending() && reg && reg.waiting) reg.waiting.postMessage({type: "skip"});
  refresh();
  return !r ? "offline" : pending() ? "neu" : "aktuell";
}

export function init(o) {
  cfg = o;
  if (!("serviceWorker" in navigator) || !location.protocol.startsWith("http")) return;
  // Neu geladen wird nur, wenn man „Aktualisieren“ getippt hat. Nie still, nie im Training.
  navigator.serviceWorker.addEventListener("controllerchange", () => { if (wanted && !cfg.isTraining()) location.reload(); });
  navigator.serviceWorker.register("sw.js", {updateViaCache: "none"}).then(r => {
    reg = r;
    // Neuer Service Worker fertig installiert: nachsehen, was er bringt
    r.addEventListener("updatefound", () => { const w = r.installing; if (w) w.addEventListener("statechange", () => { if (w.state === "installed") check(); }); });
    check();
    // iOS lässt eine installierte App im Hintergrund weiterlaufen; deshalb beim Zurückkehren nachsehen (höchstens alle 30 s)
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible" && Date.now() - lastCheck > 30000) check();
    });
  }).catch(() => {});
}

// Nach einem Update einmal „Was ist neu“ anbieten. Holt die Stichpunkte, falls noch nicht geladen.
export async function notesSince(from) {
  if (!remote) await fetchRemote();
  return notesBetween(from, cfg.version);
}
export const html = notesHtml;
