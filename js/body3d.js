// 3D-Körperkarte: Figur aus Lucas Anatomie-Bild gerechnet (tools/3d/), lokal und offline (three.js).
// Form + Textur stecken in assets/body/: body.bin (Punkte, UV, Dreiecke, je Muskel eine Dreiecksgruppe),
// farbe.jpg (farbige Muskeln) und grau.jpg (graue Skulptur). Gewählter Muskel farbig, Rest grau.
// Ohne Auswahl ist die ganze Figur farbig. Ziehen dreht, Tippen wählt einen Muskel.
import * as THREE from "./vendor/three.module.min.js";

const BASE = new URL("../assets/body/", import.meta.url);
let cache = null; // Geometrie und Texturen nur einmal laden, auch wenn die Karte öfter geöffnet wird

async function loadAssets() {
  if (cache) return cache;
  cache = (async () => {
    const res = await fetch(new URL("body.bin", BASE));
    if (!res.ok) throw new Error("body.bin " + res.status);
    const buf = await res.arrayBuffer();
    const dv = new DataView(buf);
    if (String.fromCharCode(...new Uint8Array(buf, 0, 4)) !== "SATZ") throw new Error("body.bin format");
    const jl = dv.getUint32(4, true);
    const meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, jl)));
    const n = meta.n;
    let o = 8 + jl;
    const qp = new Uint16Array(buf.slice(o, o + n * 6)); o += n * 6;
    const qu = new Uint16Array(buf.slice(o, o + n * 4)); o += n * 4;
    const fi = new Uint16Array(buf.slice(o, o + meta.faces * 6));
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n * 3; i++) { const a = i % 3; pos[i] = meta.lo[a] + qp[i] / 65535 * (meta.hi[a] - meta.lo[a]); }
    const uv = new Float32Array(n * 2);
    for (let i = 0; i < n * 2; i++) uv[i] = qu[i] / 65535;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    geo.setIndex(new THREE.BufferAttribute(fi, 1));
    meta.groups.forEach(([, st, cnt], i) => geo.addGroup(st, cnt, i));
    const tl = new THREE.TextureLoader();
    const tex = async f => { const t = await tl.loadAsync(new URL(f, BASE).href); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
    const [color, grey] = await Promise.all([tex("farbe.jpg"), tex("grau.jpg")]);
    return {geo, groups: meta.groups, color, grey};
  })();
  cache.catch(() => { cache = null; }); // nach Fehler beim nächsten Öffnen neu versuchen
  return cache;
}

export function mountBody(el, {onPick, selected = null, loading = "", failed = "Die 3D-Figur ließ sich nicht laden. Nutze die Liste darunter."} = {}) {
  let renderer;
  try { renderer = new THREE.WebGLRenderer({antialias: true, alpha: true}); }
  catch (e) { el.innerHTML = `<p class="meta">3D wird auf diesem Gerät nicht unterstützt. Nutze die Liste darunter.</p>`; return null; }
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  const cv = renderer.domElement;
  cv.setAttribute("aria-hidden", "true");
  el.append(cv);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 20);
  camera.position.set(0, 0.95, 3.9); camera.lookAt(0, 0.86, 0);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x777777, 2.2));
  const key = new THREE.DirectionalLight(0xffffff, 1.4); key.position.set(2, 3, 4); scene.add(key);

  const fig = new THREE.Group(); scene.add(fig);
  // Drehscheibe unter den Füßen wie im Vorlagebild
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.35, 0.06, 64), new THREE.MeshStandardMaterial({color: 0xbdbdbd, roughness: 0.7}));
  disc.position.y = -0.03; fig.add(disc);

  let A = null, mesh = null, mats = [], sel = selected, dead = false;
  const note = t => { el.querySelector(".b3load")?.remove(); if (!t) return; const p = document.createElement("p"); p.className = "meta b3load"; p.textContent = t; el.append(p); };
  note(loading);
  function paint() {
    if (!A) return render();
    A.groups.forEach(([nm], i) => { mats[i].map = sel === null || nm === sel ? A.color : A.grey; mats[i].needsUpdate = true; });
    render();
  }
  loadAssets().then(a => {
    if (dead) return;
    A = a;
    mats = a.groups.map(() => new THREE.MeshBasicMaterial({map: a.color}));
    mesh = new THREE.Mesh(a.geo, mats); fig.add(mesh);
    note("");
    paint();
  }).catch(() => {
    if (!dead) note(failed);
  });

  const ray = new THREE.Raycaster(), v2 = new THREE.Vector2();
  function pick(x, y) {
    if (!mesh) return null;
    const r = cv.getBoundingClientRect();
    v2.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(v2, camera);
    // nur die vorderste Fläche zählt
    const hit = ray.intersectObject(mesh, false)[0];
    if (!hit) return null;
    const f = hit.faceIndex * 3;
    const g = A.groups.find(([, st, cnt]) => f >= st && f < st + cnt);
    return g && g[0] !== "neutral" ? g[0] : null;
  }

  // Drehen per Ziehen, Tippen wählt
  let down = null, rotY = 0, target = 0, anim = 0;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  cv.style.touchAction = "pan-y";
  cv.addEventListener("pointerdown", e => { down = {x: e.clientX, r: rotY, moved: false}; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener("pointermove", e => {
    if (!down) return;
    const dx = e.clientX - down.x;
    if (Math.abs(dx) > 6) down.moved = true;
    if (down.moved) { rotY = target = down.r + dx * 0.012; fig.rotation.y = rotY; render(); }
  });
  cv.addEventListener("pointerup", e => {
    if (down && !down.moved) { const m = pick(e.clientX, e.clientY); if (m) { sel = m; paint(); onPick && onPick(m); } }
    down = null;
  });
  cv.addEventListener("pointercancel", () => { down = null; });
  function turnTo(a) {
    target = a;
    if (reduce) { rotY = a; fig.rotation.y = a; render(); return; }
    cancelAnimationFrame(anim);
    const step = () => { rotY += (target - rotY) * 0.15; fig.rotation.y = rotY; render(); if (Math.abs(target - rotY) > 0.002) anim = requestAnimationFrame(step); };
    step();
  }

  function size() {
    const w = el.clientWidth || 300, h = el.clientHeight || 360;
    renderer.setSize(w, h, false); cv.style.width = w + "px"; cv.style.height = h + "px";
    camera.aspect = w / h; camera.updateProjectionMatrix(); render();
  }
  function render() { renderer.render(scene, camera); }
  const ro = new ResizeObserver(size); ro.observe(el);
  size();
  // kleine Drehung zum Start, damit klar ist, dass die Figur 3D ist
  if (!reduce) { rotY = -0.6; fig.rotation.y = rotY; turnTo(0); }

  return {
    select(m) { sel = m; paint(); },
    front() { const n = Math.round(rotY / (2 * Math.PI)) * 2 * Math.PI; turnTo(n); },
    back() { const n = Math.round((rotY - Math.PI) / (2 * Math.PI)) * 2 * Math.PI + Math.PI; turnTo(n); },
    recolor() { paint(); },
    destroy() { dead = true; ro.disconnect(); cancelAnimationFrame(anim); mats.forEach(m => m.dispose()); disc.geometry.dispose(); disc.material.dispose(); renderer.dispose(); el.innerHTML = ""; },
  };
}
