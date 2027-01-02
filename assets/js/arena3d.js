// ============================================================
// SubNess — Arena 3D interativa (Three.js)
// Estádio giratório, lutadores 3D que andam, socam, reagem e caem.
// ============================================================
import { icon, escapeHtml, formatNumber } from "./ui.js";

const THREE_URLS = [
  "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js",
  "https://unpkg.com/three@0.160.0/build/three.module.js",
  "https://esm.sh/three@0.160.0"
];

let threePromise = null;
function loadThree() {
  if (!threePromise) {
    threePromise = (async () => {
      let lastErr = null;
      for (const url of THREE_URLS) {
        try {
          return await import(url);
        } catch (err) {
          lastErr = err;
        }
      }
      throw lastErr || new Error("Three.js indisponível");
    })();
  }
  return threePromise;
}

const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const rand = (min, max) => min + Math.random() * (max - min);
const randInt = (min, max) => Math.floor(rand(min, max + 1));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const easeOut = (t) => 1 - Math.pow(1 - t, 3);

function tween(duration, onUpdate) {
  return new Promise((resolve) => {
    const start = performance.now();
    let done = false;
    const step = (now) => {
      if (done) return;
      const k = Math.min(1, (now - start) / duration);
      onUpdate(easeOut(k), k);
      if (k >= 1) {
        done = true;
        resolve();
      }
    };
    // Alguns navegadores pausam requestAnimationFrame em aba oculta.
    // O intervalo garante que a luta continue andando mesmo em segundo plano.
    const guard = setInterval(() => {
      if (done) { clearInterval(guard); return; }
      step(performance.now());
      if (done) clearInterval(guard);
    }, 40);
    requestAnimationFrame(step);
  });
}

function shellMarkup({ a, b, demo, gap, weekLabel, myUid }) {
  const isMe = myUid && a.uid === myUid;
  return `
    <div class="arena arena-3d" data-arena>
      <div class="arena-head">
        <div class="arena-title">
          <span class="arena-logo">${icon('swords', 16)}</span>
          <b>Batalha pelo topo</b>
          <span class="pill pink live"><span class="dot red pulse"></span> AO VIVO</span>
        </div>
        <div class="spacer"></div>
        <span class="arena-round-chip">ROUND <b data-round-chip>1</b></span>
        <div class="arena-tools">
          <button class="arena-btn" data-sound title="Ativar som">${icon('volumeX', 15)}</button>
          <button class="arena-btn" data-skip title="Pular batalha">${icon('skipForward', 15)}</button>
          <button class="arena-btn" data-replay title="Lutar novamente">${icon('refresh', 15)}</button>
        </div>
      </div>
      <div class="arena-stage3d" data-stage>
        <canvas class="arena3d-canvas" data-canvas aria-label="Arena 3D interativa — arraste para girar e use a roda para zoom"></canvas>
        <div class="arena3d-loading" data-loading><span class="a3d-spinner"></span><span>Montando a arena 3D…</span></div>
        <div class="arena3d-hud">
          <div class="a3d-tag a" data-tag-a>
            <div class="a3d-tag-top"><span>TOP 1</span><b data-hp-text-a>100 HP</b></div>
            <strong>@${escapeHtml(a.handle)}${isMe ? ' <em>VOCÊ</em>' : ''}</strong>
            <div class="a3d-bar"><i data-hp-bar-a></i></div>
          </div>
          <div class="a3d-center">
            <div class="a3d-round"><b data-round>1</b><span>ROUND</span></div>
            <div class="a3d-hits"><b data-hits>0</b><span>HITS</span></div>
          </div>
          <div class="a3d-tag b" data-tag-b>
            <div class="a3d-tag-top"><span>TOP 2</span><b data-hp-text-b>100 HP</b></div>
            <strong>@${escapeHtml(b.handle)}</strong>
            <div class="a3d-bar"><i data-hp-bar-b></i></div>
          </div>
        </div>
        <div class="a3d-hint" data-hint>${icon('mousePointer', 13)} Arraste para girar · roda para zoom</div>
        <button class="a3d-reset" data-reset-view title="Centralizar câmera">${icon('camera', 14)}</button>
      </div>
      <div class="arena-foot">
        <div class="arena-legend">
          <span class="dot ${demo ? 'yellow' : 'green'} pulse"></span>
          <span>${demo
            ? 'Modo demonstração — crie e divulgue links para entrar na arena real.'
            : `<b>@${escapeHtml(a.handle)}</b> lidera por ${formatNumber(gap)} desbloqueio${gap === 1 ? '' : 's'} ${weekLabel}.`}</span>
        </div>
        <div class="row gap-1">
          <span class="pill ${demo ? 'muted' : 'gold'}">${icon(demo ? 'info' : 'trophy', 12)} ${demo ? 'Demonstração' : 'Disputa real'}</span>
          <button class="btn btn-ghost" data-replay-bottom>${icon('refresh', 14)} Lutar novamente</button>
        </div>
      </div>
    </div>`;
}

export function initArena3D(container, ranked = [], opts = {}) {
  if (!container) return { destroy() {} };

  const { myUid = null, weekLabel = 'na semana', autoDelay = 20000 } = opts;
  const realBattle = ranked.length >= 2;
  const demo = !realBattle;
  const a = ranked[0] || {
    uid: 'demo-a', name: 'Você', handle: 'seu_link', unlocks: 0, views: 0, linkCount: 0, pos: 1
  };
  const b = ranked[1] || {
    uid: 'demo-b', name: 'Desafiante', handle: 'rival', unlocks: 0, views: 0, linkCount: 0, pos: 2
  };
  const gap = Math.max(0, (a.unlocks || 0) - (b.unlocks || 0));

  let destroyed = false;
  let handle = null;

  container.innerHTML = shellMarkup({ a, b, demo, gap, weekLabel, myUid });

  const stage = container.querySelector('[data-stage]');
  const canvas = container.querySelector('[data-canvas]');
  const refs = {
    stage,
    canvas,
    loading: container.querySelector('[data-loading]'),
    hint: container.querySelector('[data-hint]'),
    round: container.querySelector('[data-round]'),
    roundChip: container.querySelector('[data-round-chip]'),
    hits: container.querySelector('[data-hits]'),
    barA: container.querySelector('[data-hp-bar-a]'),
    barB: container.querySelector('[data-hp-bar-b]'),
    textA: container.querySelector('[data-hp-text-a]'),
    textB: container.querySelector('[data-hp-text-b]'),
    tagA: container.querySelector('[data-tag-a]'),
    tagB: container.querySelector('[data-tag-b]'),
    sound: container.querySelector('[data-sound]'),
    skip: container.querySelector('[data-skip]'),
    replay: container.querySelector('[data-replay]'),
    replayBottom: container.querySelector('[data-replay-bottom]'),
    resetView: container.querySelector('[data-reset-view]')
  };

  const fail = (err) => {
    if (destroyed) return;
    console.warn('[arena3d] não foi possível montar a arena 3D:', err);
    container.innerHTML = '';
    opts.on3DFail?.(err);
  };

  loadThree().then((THREE) => {
    if (destroyed) return;
    try {
      handle = build(THREE, { container, refs, a, b, demo, gap, myUid, weekLabel, autoDelay, onFail: fail });
      container.__arena3d = handle;
    } catch (err) {
      fail(err);
    }
  }).catch(fail);

  return {
    destroy() {
      destroyed = true;
      try { handle?.destroy?.(); } catch { /* ignore */ }
      handle = null;
      delete container.__arena3d;
    }
  };
}

/* ---------------- lutadores 3D ---------------- */

function createFighter(THREE, kit) {
  const skin = new THREE.MeshStandardMaterial({ color: kit.skin, roughness: 0.62, metalness: 0.03 });
  const skinDark = new THREE.MeshStandardMaterial({ color: new THREE.Color(kit.skin).multiplyScalar(0.8), roughness: 0.68 });
  const trunks = new THREE.MeshStandardMaterial({ color: kit.kit, roughness: 0.55, metalness: 0.1 });
  const trim = new THREE.MeshStandardMaterial({
    color: kit.kit2, roughness: 0.4, metalness: 0.35,
    emissive: new THREE.Color(kit.kit2), emissiveIntensity: 0.18
  });
  const glove = new THREE.MeshStandardMaterial({ color: kit.glove, roughness: 0.4, metalness: 0.14 });
  const boot = new THREE.MeshStandardMaterial({ color: 0x111a2a, roughness: 0.5, metalness: 0.4 });
  const hairMat = new THREE.MeshStandardMaterial({ color: kit.hair || 0x181410, roughness: 0.92 });
  const eyeW = new THREE.MeshStandardMaterial({ color: 0xf2f6ff, roughness: 0.35 });
  const eyeB = new THREE.MeshBasicMaterial({ color: 0x090d16 });
  const mouthMat = new THREE.MeshStandardMaterial({ color: 0x5c1d27, roughness: 0.7 });

  const root = new THREE.Group();
  const fall = new THREE.Group();
  const body = new THREE.Group();
  root.add(fall);
  fall.add(body);

  const hips = new THREE.Group();
  hips.position.y = 0.95;
  body.add(hips);
  const torso = new THREE.Group();
  hips.add(torso);

  // shorts de boxe
  const shorts = new THREE.Mesh(new THREE.SphereGeometry(0.285, 18, 14), trunks);
  shorts.scale.set(0.98, 0.66, 0.9);
  shorts.position.y = 0.055;
  shorts.castShadow = true;
  hips.add(shorts);
  const waist = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.295, 0.065, 18), trim);
  waist.position.y = 0.185;
  waist.castShadow = true;
  hips.add(waist);
  for (const side of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.175, 0.22, 14), trunks);
    leg.position.set(side * 0.125, -0.12, 0);
    leg.rotation.z = side * 0.14;
    leg.castShadow = true;
    hips.add(leg);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.17, 0.16), trim);
    stripe.position.set(side * 0.245, -0.1, 0);
    hips.add(stripe);
  }

  // tronco definido
  const chest = new THREE.Mesh(new THREE.CapsuleGeometry(0.265, 0.3, 8, 16), skin);
  chest.position.y = 0.4;
  chest.scale.set(1.12, 1, 0.84);
  chest.castShadow = true;
  torso.add(chest);
  for (const side of [-1, 1]) {
    const pec = new THREE.Mesh(new THREE.SphereGeometry(0.115, 14, 12), skin);
    pec.position.set(side * 0.1, 0.435, 0.185);
    pec.scale.set(1.15, 0.58, 0.34);
    pec.castShadow = true;
    torso.add(pec);
  }
  for (let row = 0; row < 2; row++) {
    for (const side of [-1, 1]) {
      const ab = new THREE.Mesh(new THREE.SphereGeometry(0.058, 10, 8), skin);
      ab.position.set(side * 0.062, 0.21 - row * 0.1, 0.175);
      ab.scale.set(1.05, 0.8, 0.42);
      torso.add(ab);
    }
  }
  const emblem = new THREE.Mesh(new THREE.CircleGeometry(0.05, 18), trim);
  emblem.position.set(0, 0.5, 0.232);
  torso.add(emblem);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.1, 0.12, 12), skin);
  neck.position.y = 0.62;
  neck.castShadow = true;
  torso.add(neck);

  const head = new THREE.Group();
  head.position.y = 0.79;
  torso.add(head);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.195, 22, 18), skin);
  skull.scale.set(0.94, 1.08, 0.98);
  skull.castShadow = true;
  head.add(skull);
  const jaw = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 12), skin);
  jaw.position.set(0, -0.08, 0.03);
  jaw.scale.set(0.9, 0.75, 0.9);
  head.add(jaw);

  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.202, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.56),
    hairMat
  );
  hairCap.scale.set(0.96, 1.1, 1);
  hairCap.position.y = 0.012;
  head.add(hairCap);

  const band = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.027, 8, 24), trim);
  band.rotation.x = Math.PI / 2;
  band.position.y = 0.06;
  head.add(band);

  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), skin);
    ear.position.set(side * 0.185, -0.01, 0.02);
    ear.scale.set(0.6, 1, 0.8);
    head.add(ear);

    const white = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 8), eyeW);
    white.position.set(side * 0.068, 0.022, 0.185);
    white.scale.set(1, 0.72, 0.55);
    head.add(white);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 8), eyeB);
    pupil.position.set(side * 0.068, 0.022, 0.2);
    head.add(pupil);
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.016, 0.022), hairMat);
    brow.position.set(side * 0.07, 0.078, 0.192);
    brow.rotation.z = side * 0.18;
    head.add(brow);
  }

  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.075, 10), skinDark);
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, -0.012, 0.192);
  head.add(nose);
  const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.02, 0.022), mouthMat);
  mouth.position.set(0, -0.082, 0.185);
  head.add(mouth);

  function makeArm(side) {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.335, 0.51, 0);
    torso.add(shoulder);
    const delt = new THREE.Mesh(new THREE.SphereGeometry(0.115, 14, 12), skin);
    delt.position.y = -0.01;
    delt.castShadow = true;
    shoulder.add(delt);
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.22, 4, 10), skin);
    upper.position.y = -0.17;
    upper.castShadow = true;
    shoulder.add(upper);
    const elbow = new THREE.Group();
    elbow.position.y = -0.32;
    shoulder.add(elbow);
    const fore = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.2, 4, 10), skin);
    fore.position.y = -0.15;
    fore.castShadow = true;
    elbow.add(fore);
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.09, 0.085, 14), trim);
    cuff.position.y = -0.275;
    elbow.add(cuff);
    const gloveGroup = new THREE.Group();
    gloveGroup.position.y = -0.35;
    elbow.add(gloveGroup);
    const mitt = new THREE.Mesh(new THREE.SphereGeometry(0.122, 16, 12), glove);
    mitt.scale.set(0.94, 1.04, 1.12);
    mitt.castShadow = true;
    gloveGroup.add(mitt);
    const thumb = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), glove);
    thumb.position.set(side * 0.08, -0.015, 0.055);
    gloveGroup.add(thumb);
    return { shoulder, elbow, glove: mitt, gloveGroup };
  }

  function makeLeg(side) {
    const hip = new THREE.Group();
    hip.position.set(side * 0.155, -0.02, 0);
    hips.add(hip);
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.115, 0.26, 4, 12), skin);
    thigh.position.y = -0.22;
    thigh.castShadow = true;
    hip.add(thigh);
    const knee = new THREE.Group();
    knee.position.y = -0.46;
    hip.add(knee);
    const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.092, 0.24, 4, 10), skin);
    shin.position.y = -0.2;
    shin.castShadow = true;
    knee.add(shin);
    const bootMesh = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 0.31), boot);
    bootMesh.position.set(0, -0.4, 0.05);
    bootMesh.castShadow = true;
    knee.add(bootMesh);
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.11, 0.12, 12), trim);
    cuff.position.y = -0.32;
    knee.add(cuff);
    return { hip, knee };
  }

  const armL = makeArm(-1);
  const armR = makeArm(1);
  const legL = makeLeg(-1);
  const legR = makeLeg(1);

  const aura = new THREE.Group();
  const ring1 = new THREE.Mesh(
    new THREE.TorusGeometry(0.44, 0.02, 8, 40),
    new THREE.MeshBasicMaterial({ color: kit.kit2, transparent: true, opacity: 0.45 })
  );
  ring1.rotation.x = Math.PI / 2;
  ring1.position.y = 0.03;
  const ring2 = new THREE.Mesh(
    new THREE.TorusGeometry(0.56, 0.014, 8, 40),
    new THREE.MeshBasicMaterial({ color: kit.kit2, transparent: true, opacity: 0.2 })
  );
  ring2.rotation.x = Math.PI / 2;
  ring2.position.y = 0.03;
  aura.add(ring1, ring2);
  root.add(aura);

  return {
    root, fall, body, hips, torso, head,
    armL, armR, legL, legR, aura,
    materials: { skin, skinDark, trunks, trim, glove, boot, hairMat }
  };
}

// Guarda de boxe: dois punhos na altura do rosto, base aberta e joelhos flexionados.
const GUARD = {
  bob: 0, leanX: 0.06, leanZ: 0, twist: 0,
  headX: -0.04, headY: 0, headZ: 0,
  shLX: -1.12, shLZ: 0.36, elLX: -1.5,
  shRX: -1.12, shRZ: -0.36, elRX: -1.5,
  hipLX: -0.16, hipLZ: -0.05, kneeLX: 0.18,
  hipRX: 0.14, hipRZ: 0.05, kneeRX: 0.22,
  fallX: 0, fallZ: 0
};

function makePose() {
  return { ...GUARD };
}

function resetFighter(f) {
  f.pose = makePose();
  f.idle = true;
  f.knocked = false;
  f.walking = false;
  f.fast = false;
  f.body.position.y = f.pose.bob;
  f.fall.rotation.set(0, 0, 0);
  f.torso.rotation.set(f.pose.leanX, f.pose.twist, f.pose.leanZ);
  f.head.rotation.set(f.pose.headX, f.pose.headY, f.pose.headZ);
  f.armL.shoulder.rotation.set(f.pose.shLX, 0, f.pose.shLZ);
  f.armR.shoulder.rotation.set(f.pose.shRX, 0, f.pose.shRZ);
  f.armL.elbow.rotation.set(f.pose.elLX, 0, 0);
  f.armR.elbow.rotation.set(f.pose.elRX, 0, 0);
  f.legL.hip.rotation.set(f.pose.hipLX, 0, f.pose.hipLZ);
  f.legR.hip.rotation.set(f.pose.hipRX, 0, f.pose.hipRZ);
  f.legL.knee.rotation.set(f.pose.kneeLX, 0, 0);
  f.legR.knee.rotation.set(f.pose.kneeRX, 0, 0);
  f.aura.rotation.y = 0;
}

function applyFighterPose(f, dt, t) {
  const p = f.pose;
  let bob = p.bob;
  let leanX = p.leanX;
  let leanZ = p.leanZ;
  let twist = p.twist;
  let headX = p.headX;
  let headY = p.headY;
  let shLX = p.shLX;
  let shLZ = p.shLZ;
  let elLX = p.elLX;
  let shRX = p.shRX;
  let shRZ = p.shRZ;
  let elRX = p.elRX;
  let hipLX = p.hipLX;
  let hipLZ = p.hipLZ;
  let kneeLX = p.kneeLX;
  let hipRX = p.hipRX;
  let hipRZ = p.hipRZ;
  let kneeRX = p.kneeRX;

  if (f.idle && !f.knocked) {
    const b = Math.sin(t * 3.2 + f.phase);
    bob += b * 0.012;
    shLX += b * 0.045;
    shRX -= b * 0.045;
    elLX += b * 0.05;
    elRX -= b * 0.05;
    twist += Math.sin(t * 1.6 + f.phase) * 0.04;
    headY += Math.sin(t * 1.4 + f.phase) * 0.05;
    hipLX += b * 0.035;
    hipRX -= b * 0.035;
  }

  if (f.walking) {
    const s = Math.sin(t * 10 + f.phase);
    hipLX = -0.16 + s * 0.46;
    hipRX = 0.14 - s * 0.46;
    kneeLX = 0.18 + Math.max(0, -s) * 0.55;
    kneeRX = 0.22 + Math.max(0, s) * 0.55;
    bob += Math.abs(s) * 0.03;
    twist += s * 0.05;
  }

  const rate = f.fast ? 34 : 16;
  const k = 1 - Math.exp(-dt * rate);
  const lerp = (obj, axis, target) => { obj.rotation[axis] += (target - obj.rotation[axis]) * k; };

  f.body.position.y += (bob - f.body.position.y) * k;
  lerp(f.torso, "x", leanX);
  lerp(f.torso, "y", twist);
  lerp(f.torso, "z", leanZ);
  lerp(f.head, "x", headX);
  lerp(f.head, "y", headY);
  lerp(f.head, "z", p.headZ);
  lerp(f.armL.shoulder, "x", shLX);
  lerp(f.armL.shoulder, "z", shLZ);
  lerp(f.armR.shoulder, "x", shRX);
  lerp(f.armR.shoulder, "z", shRZ);
  lerp(f.armL.elbow, "x", elLX);
  lerp(f.armR.elbow, "x", elRX);
  lerp(f.legL.hip, "x", hipLX);
  lerp(f.legL.hip, "z", hipLZ);
  lerp(f.legR.hip, "x", hipRX);
  lerp(f.legR.hip, "z", hipRZ);
  lerp(f.legL.knee, "x", kneeLX);
  lerp(f.legR.knee, "x", kneeRX);
  lerp(f.fall, "x", p.fallX);
  lerp(f.fall, "z", p.fallZ);

  const glow = 0.4 + Math.sin(t * 3 + f.phase) * 0.14;
  f.aura.children[0].material.opacity = glow;
  f.aura.children[1].material.opacity = glow * 0.45;
  f.aura.rotation.y = t * 0.9 + f.phase;
}

/* ---------------- texturas e estádio ---------------- */

function createTextures(THREE, a, b) {
  const matCanvas = document.createElement("canvas");
  matCanvas.width = matCanvas.height = 1024;
  const g = matCanvas.getContext("2d");

  const bg = g.createRadialGradient(512, 512, 40, 512, 512, 560);
  bg.addColorStop(0, "#1b4a86");
  bg.addColorStop(0.42, "#272b25");
  bg.addColorStop(0.78, "#061f1c");
  bg.addColorStop(1, "#041210");
  g.fillStyle = bg;
  g.fillRect(0, 0, 1024, 1024);

  // brilho dos cantos (azul x vermelho)
  const cornerGlow = (x, y, color) => {
    const rg = g.createRadialGradient(x, y, 10, x, y, 300);
    rg.addColorStop(0, color);
    rg.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = rg;
    g.fillRect(0, 0, 1024, 1024);
  };
  cornerGlow(60, 60, "rgba(23, 184, 151,.5)");
  cornerGlow(964, 964, "rgba(255, 122, 89,.45)");

  g.strokeStyle = "rgba(55, 230, 255, .16)";
  g.lineWidth = 4;
  for (let r = 130; r <= 480; r += 70) {
    g.beginPath();
    g.arc(512, 512, r, 0, Math.PI * 2);
    g.stroke();
  }

  // borda octogonal
  g.strokeStyle = "rgba(155, 198, 255, .5)";
  g.lineWidth = 12;
  g.beginPath();
  const oct = 450;
  const cut = 190;
  g.moveTo(512 - oct + cut, 512 - oct);
  g.lineTo(512 + oct - cut, 512 - oct);
  g.lineTo(512 + oct, 512 - oct + cut);
  g.lineTo(512 + oct, 512 + oct - cut);
  g.lineTo(512 + oct - cut, 512 + oct);
  g.lineTo(512 - oct + cut, 512 + oct);
  g.lineTo(512 - oct, 512 + oct - cut);
  g.lineTo(512 - oct, 512 - oct + cut);
  g.closePath();
  g.stroke();
  g.strokeStyle = "rgba(55, 230, 255, .8)";
  g.lineWidth = 5;
  g.stroke();

  // linhas diagonais de luz
  g.strokeStyle = "rgba(255, 122, 89, .12)";
  g.lineWidth = 20;
  for (let i = -3; i <= 3; i++) {
    g.beginPath();
    g.moveTo(512 + i * 160 - 560, 0);
    g.lineTo(512 + i * 160 + 560, 1024);
    g.stroke();
  }

  g.textAlign = "center";
  g.textBaseline = "middle";

  // círculo central
  const cg = g.createRadialGradient(512, 512, 10, 512, 512, 250);
  cg.addColorStop(0, "rgba(9, 22, 44, .95)");
  cg.addColorStop(1, "rgba(9, 22, 44, 0)");
  g.fillStyle = cg;
  g.beginPath();
  g.arc(512, 512, 250, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = "rgba(244, 195, 90, .55)";
  g.lineWidth = 6;
  g.beginPath();
  g.arc(512, 512, 235, 0, Math.PI * 2);
  g.stroke();

  g.fillStyle = "rgba(242, 246, 255, .97)";
  g.font = "900 150px system-ui, -apple-system, Segoe UI, sans-serif";
  g.fillText("SUBNESS", 512, 470);
  g.strokeStyle = "rgba(55, 230, 255, .8)";
  g.lineWidth = 3;
  g.strokeText("SUBNESS", 512, 470);

  g.fillStyle = "rgba(244, 195, 90, .98)";
  g.font = "800 46px system-ui, -apple-system, Segoe UI, sans-serif";
  g.fillText("BATALHA PELO TOPO", 512, 600);

  g.fillStyle = "rgba(155, 198, 255, .9)";
  g.font = "800 34px system-ui, -apple-system, Segoe UI, sans-serif";
  g.fillText(`TOP 1 @${String(a.handle || "seu_link")}`, 512, 690);
  g.fillStyle = "rgba(255, 139, 160, .95)";
  g.fillText(`TOP 2 @${String(b.handle || "rival")}`, 512, 740);

  g.fillStyle = "rgba(155, 198, 255, .6)";
  g.font = "700 28px system-ui, -apple-system, Segoe UI, sans-serif";
  g.fillText("SUBNESS.SHOP", 512, 818);

  g.strokeStyle = "rgba(255, 255, 255, .3)";
  g.lineWidth = 8;
  g.strokeRect(30, 30, 964, 964);

  const matTex = new THREE.CanvasTexture(matCanvas);
  matTex.colorSpace = THREE.SRGBColorSpace;
  matTex.anisotropy = 4;

  // faixa de LED do apron (volta o ringue inteiro)
  const apronCanvas = document.createElement("canvas");
  apronCanvas.width = 2048;
  apronCanvas.height = 128;
  const ap = apronCanvas.getContext("2d");
  const apg = ap.createLinearGradient(0, 0, 0, 128);
  apg.addColorStop(0, "#082824");
  apg.addColorStop(0.5, "#061a17");
  apg.addColorStop(1, "#04110f");
  ap.fillStyle = apg;
  ap.fillRect(0, 0, 2048, 128);
  ap.fillStyle = "rgba(55, 230, 255, .9)";
  ap.fillRect(0, 4, 2048, 4);
  ap.fillStyle = "rgba(255, 122, 89, .9)";
  ap.fillRect(0, 120, 2048, 4);
  ap.textAlign = "center";
  ap.textBaseline = "middle";
  for (let i = 0; i < 4; i++) {
    const cx = 256 + i * 512;
    ap.fillStyle = "#f6f2e9";
    ap.font = "900 54px system-ui, -apple-system, Segoe UI, sans-serif";
    ap.fillText("SUBNESS", cx, 56);
    ap.fillStyle = "rgba(244, 195, 90, .95)";
    ap.font = "800 22px system-ui, -apple-system, Segoe UI, sans-serif";
    ap.fillText("BATALHA PELO TOPO", cx, 94);
    ap.fillStyle = "rgba(55, 230, 255, .9)";
    ap.font = "900 40px system-ui, -apple-system, Segoe UI, sans-serif";
    ap.fillText("◆", cx - 168, 64);
    ap.fillText("◆", cx + 168, 64);
  }
  const apronTex = new THREE.CanvasTexture(apronCanvas);
  apronTex.colorSpace = THREE.SRGBColorSpace;
  apronTex.anisotropy = 4;

  const screenCanvas = document.createElement("canvas");
  screenCanvas.width = 1024;
  screenCanvas.height = 512;
  const s = screenCanvas.getContext("2d");
  const sbg = s.createLinearGradient(0, 0, 1024, 512);
  sbg.addColorStop(0, "#082622");
  sbg.addColorStop(0.5, "#2f332d");
  sbg.addColorStop(1, "#082622");
  s.fillStyle = sbg;
  s.fillRect(0, 0, 1024, 512);

  s.strokeStyle = "rgba(55, 230, 255, .35)";
  s.lineWidth = 8;
  s.strokeRect(16, 16, 992, 480);

  s.textAlign = "center";
  s.textBaseline = "middle";
  s.fillStyle = "#f6f2e9";
  s.font = "900 120px system-ui, -apple-system, Segoe UI, sans-serif";
  s.fillText("SUBNESS", 512, 150);

  s.fillStyle = "rgba(255, 122, 89, .95)";
  s.font = "800 34px system-ui, -apple-system, Segoe UI, sans-serif";
  s.fillText("AO VIVO · BATALHA PELO TOPO", 512, 236);

  s.fillStyle = "#9eead7";
  s.font = "800 40px system-ui, -apple-system, Segoe UI, sans-serif";
  s.fillText(`TOP 1  @${String(a.handle || "seu_link")}`, 512, 330);
  s.fillStyle = "#ffa48c";
  s.fillText(`TOP 2  @${String(b.handle || "rival")}`, 512, 400);

  s.fillStyle = "rgba(244, 195, 90, .9)";
  s.font = "700 26px system-ui, -apple-system, Segoe UI, sans-serif";
  s.fillText("SUBNESS.SHOP", 512, 470);

  const screenTex = new THREE.CanvasTexture(screenCanvas);
  screenTex.colorSpace = THREE.SRGBColorSpace;
  screenTex.anisotropy = 4;

  return { matTex, screenTex, apronTex };
}

function createStadium(THREE, scene, tex) {
  const ring = new THREE.Group();

  const dark = new THREE.MeshStandardMaterial({ color: 0x0a1220, roughness: 0.85, metalness: 0.12 });
  const metal = new THREE.MeshStandardMaterial({ color: 0x8fa6c8, roughness: 0.34, metalness: 0.82 });
  const tierMat = new THREE.MeshStandardMaterial({
    color: 0x081120, roughness: 0.95, metalness: 0.05, side: THREE.DoubleSide
  });
  const floorMat = new THREE.MeshStandardMaterial({
    color: 0x0b1728, roughness: 0.9, metalness: 0.1, side: THREE.DoubleSide
  });

  const platformMat = new THREE.MeshStandardMaterial({ color: 0x0a1322, roughness: 0.7, metalness: 0.32 });
  const platform = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.5, 9.2), platformMat);
  platform.position.y = 0.25;
  platform.receiveShadow = true;
  platform.castShadow = true;
  ring.add(platform);

  const mat = new THREE.Mesh(
    new THREE.PlaneGeometry(8.44, 8.44),
    new THREE.MeshStandardMaterial({
      map: tex.matTex, roughness: 0.56, metalness: 0.14,
      emissive: 0x0a1a33, emissiveIntensity: 0.14
    })
  );
  mat.rotation.x = -Math.PI / 2;
  mat.position.y = 0.51;
  mat.receiveShadow = true;
  ring.add(mat);

  const edgeMat = new THREE.MeshStandardMaterial({
    color: 0x37e6ff, emissive: new THREE.Color(0x37e6ff), emissiveIntensity: 1.6, roughness: 0.3
  });
  [
    [0, 4.57, 9.22, 0.06],
    [0, -4.57, 9.22, 0.06],
    [4.57, 0, 0.06, 9.22],
    [-4.57, 0, 0.06, 9.22]
  ].forEach(([x, z, w, d]) => {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(w, 0.04, d), edgeMat);
    strip.position.set(x, 0.52, z);
    ring.add(strip);
  });

  // apron com LED e marca
  const apronMat = new THREE.MeshStandardMaterial({
    map: tex.apronTex, emissive: 0xffffff, emissiveMap: tex.apronTex,
    emissiveIntensity: 0.75, roughness: 0.42, metalness: 0.25
  });
  const apronGeo = new THREE.PlaneGeometry(9.2, 0.46);
  [
    { x: 0, z: 4.605, ry: 0 },
    { x: 0, z: -4.605, ry: Math.PI },
    { x: 4.605, z: 0, ry: Math.PI / 2 },
    { x: -4.605, z: 0, ry: -Math.PI / 2 }
  ].forEach((side) => {
    const panel = new THREE.Mesh(apronGeo, apronMat);
    panel.position.set(side.x, 0.26, side.z);
    panel.rotation.y = side.ry;
    ring.add(panel);
  });

  const postGeo = new THREE.CylinderGeometry(0.115, 0.115, 3.6, 14);
  const padTrimMat = new THREE.MeshStandardMaterial({
    color: 0xf2f6ff, emissive: 0xffffff, emissiveIntensity: 0.35, roughness: 0.4
  });
  for (const x of [-4.2, 4.2]) {
    for (const z of [-4.2, 4.2]) {
      const post = new THREE.Mesh(postGeo, metal);
      post.position.set(x, 1.8, z);
      post.castShadow = true;
      ring.add(post);

      const padColor = x < 0 ? 0x2f80ff : 0xff3d71;
      const padMat = new THREE.MeshStandardMaterial({
        color: padColor, roughness: 0.42, metalness: 0.2,
        emissive: new THREE.Color(padColor), emissiveIntensity: 0.22
      });
      const pad = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.92, 0.52), padMat);
      pad.position.set(x, 0.92, z);
      pad.castShadow = true;
      ring.add(pad);

      const top = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 10), padMat);
      top.position.set(x, 1.4, z);
      top.castShadow = true;
      ring.add(top);

      // detalhe branco nos cantos
      const trim = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.09, 0.56), padTrimMat);
      trim.position.set(x, 1.32, z);
      ring.add(trim);

      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.12, 12), metal);
      cap.position.set(x, 3.62, z);
      ring.add(cap);
    }
  }

  const ropeColors = [0xff3d71, 0xf2f6ff, 0x2f80ff];
  [1.02, 1.72, 2.42].forEach((y, i) => {
    const ropeMat = new THREE.MeshStandardMaterial({
      color: ropeColors[i], emissive: new THREE.Color(ropeColors[i]),
      emissiveIntensity: 0.55, roughness: 0.32, metalness: 0.15
    });
    const sag = (x1, z1, x2, z2) => {
      const mid = new THREE.Vector3((x1 + x2) / 2, y - 0.12, (z1 + z2) / 2);
      const curve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(x1, y, z1), mid, new THREE.Vector3(x2, y, z2)
      );
      const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.045, 8, false), ropeMat);
      tube.castShadow = true;
      ring.add(tube);
    };
    sag(-4.2, -4.2, 4.2, -4.2);
    sag(-4.2, 4.2, 4.2, 4.2);
    sag(-4.2, -4.2, -4.2, 4.2);
    sag(4.2, -4.2, 4.2, 4.2);

    // turnbuckles
    for (const x of [-4.2, 4.2]) {
      for (const z of [-4.2, 4.2]) {
        const buckle = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), ropeMat);
        buckle.position.set(x, y, z);
        ring.add(buckle);
      }
    }
  });

  // degraus de entrada
  for (let i = 0; i < 3; i++) {
    const st = new THREE.Mesh(new THREE.BoxGeometry(1.9 - i * 0.24, 0.2, 0.55), platformMat);
    st.position.set(0, 0.11 + i * 0.18, 5.02 + (2 - i) * 0.34);
    st.castShadow = true;
    ring.add(st);
    const led = new THREE.Mesh(new THREE.BoxGeometry(1.94 - i * 0.24, 0.025, 0.55), edgeMat);
    led.position.set(0, 0.215 + i * 0.18, 5.02 + (2 - i) * 0.34);
    ring.add(led);
  }

  scene.add(ring);

  // piso do estádio em volta do ringue
  const arenaFloor = new THREE.Mesh(
    new THREE.RingGeometry(5.2, 11.6, 72),
    new THREE.MeshStandardMaterial({ color: 0x070f1c, roughness: 0.92, metalness: 0.12, side: THREE.DoubleSide })
  );
  arenaFloor.rotation.x = -Math.PI / 2;
  arenaFloor.position.y = 0.004;
  arenaFloor.receiveShadow = true;
  scene.add(arenaFloor);

  const floorGlow = new THREE.Mesh(new THREE.TorusGeometry(6.35, 0.035, 8, 80), edgeMat);
  floorGlow.rotation.x = Math.PI / 2;
  floorGlow.position.y = 0.03;
  scene.add(floorGlow);

  const floorGlow2 = new THREE.Mesh(
    new THREE.TorusGeometry(8.6, 0.025, 8, 80),
    new THREE.MeshBasicMaterial({ color: 0xff3d71, transparent: true, opacity: 0.55 })
  );
  floorGlow2.rotation.x = Math.PI / 2;
  floorGlow2.position.y = 0.03;
  scene.add(floorGlow2);

  const tiers = [
    { inner: 11.6, outer: 13.4, y: 1.35, wallH: 1.35 },
    { inner: 14.0, outer: 16.0, y: 2.75, wallH: 2.75 },
    { inner: 16.6, outer: 18.8, y: 4.15, wallH: 4.15 }
  ];
  tiers.forEach((tier) => {
    const floor = new THREE.Mesh(new THREE.RingGeometry(tier.inner, tier.outer, 64), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = tier.y;
    floor.receiveShadow = true;
    scene.add(floor);

    const wall = new THREE.Mesh(new THREE.CylinderGeometry(tier.outer, tier.outer, tier.wallH, 64, 1, true), tierMat);
    wall.position.y = tier.wallH / 2;
    scene.add(wall);

    const innerWall = new THREE.Mesh(new THREE.CylinderGeometry(tier.inner, tier.inner, tier.wallH, 64, 1, true), tierMat);
    innerWall.position.y = tier.wallH / 2;
    scene.add(innerWall);
  });

  const count = 1200;
  const crowd = new THREE.InstancedMesh(
    new THREE.CapsuleGeometry(0.07, 0.22, 4, 8),
    new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0.05 }),
    count
  );
  const crowdHeads = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.085, 10, 8),
    new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0.02 }),
    count
  );
  const dummy = new THREE.Object3D();
  const palette = [0xff3d71, 0x2f80ff, 0xffc43d, 0x37e6ff, 0x9b6bff, 0xe6edff, 0xff8a3d];
  const skinTones = [0xf2c9a0, 0xd9a06f, 0xb07a52, 0x8a5a3b, 0xe8bd96, 0xc98a63];
  const tierRanges = [[11.9, 13.2], [14.3, 15.8], [16.9, 18.6]];
  for (let i = 0; i < count; i++) {
    const ti = i % 3;
    const [r0, r1] = tierRanges[ti];
    const ang = rand(0, Math.PI * 2);
    const r = rand(r0, r1);
    const y = [1.5, 2.9, 4.3][ti] + rand(-0.02, 0.18);
    dummy.position.set(Math.cos(ang) * r, y, Math.sin(ang) * r);
    dummy.rotation.set(0, -ang + Math.PI / 2 + rand(-0.35, 0.35), 0);
    dummy.scale.setScalar(rand(0.8, 1.25));
    dummy.updateMatrix();
    crowd.setMatrixAt(i, dummy.matrix);
    crowd.setColorAt(i, new THREE.Color(palette[i % palette.length]));

    dummy.position.y += 0.21;
    dummy.updateMatrix();
    crowdHeads.setMatrixAt(i, dummy.matrix);
    crowdHeads.setColorAt(i, new THREE.Color(skinTones[i % skinTones.length]));
  }
  crowd.instanceMatrix.needsUpdate = true;
  if (crowd.instanceColor) crowd.instanceColor.needsUpdate = true;
  crowdHeads.instanceMatrix.needsUpdate = true;
  if (crowdHeads.instanceColor) crowdHeads.instanceColor.needsUpdate = true;
  scene.add(crowd, crowdHeads);

  // pulseiras de LED na plateia
  const stickCount = 260;
  const sticks = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.03, 0.22, 0.03),
    new THREE.MeshBasicMaterial({ toneMapped: false }),
    stickCount
  );
  const stickPalette = [0x37e6ff, 0xff3d71, 0xffc43d, 0x9b6bff, 0x2f80ff];
  for (let i = 0; i < stickCount; i++) {
    const ti = i % 3;
    const [r0, r1] = tierRanges[ti];
    const ang = rand(0, Math.PI * 2);
    const r = rand(r0, r1);
    const y = [1.5, 2.9, 4.3][ti] + rand(0.42, 0.62);
    dummy.position.set(Math.cos(ang) * r, y, Math.sin(ang) * r);
    dummy.rotation.set(rand(-0.4, 0.4), ang, rand(-0.4, 0.4));
    dummy.scale.setScalar(rand(0.8, 1.3));
    dummy.updateMatrix();
    sticks.setMatrixAt(i, dummy.matrix);
    sticks.setColorAt(i, new THREE.Color(stickPalette[i % stickPalette.length]));
  }
  sticks.instanceMatrix.needsUpdate = true;
  if (sticks.instanceColor) sticks.instanceColor.needsUpdate = true;
  scene.add(sticks);

  const screenGroup = new THREE.Group();
  const frame = new THREE.Mesh(new THREE.BoxGeometry(6.4, 3.6, 0.35), dark);
  frame.position.set(0, 0, 0);
  screenGroup.add(frame);
  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(6, 3.2),
    new THREE.MeshBasicMaterial({ map: tex.screenTex })
  );
  screen.position.z = 0.19;
  screenGroup.add(screen);
  screenGroup.position.set(0, 7.4, -12.5);
  scene.add(screenGroup);

  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 6, 12), metal);
  pole.position.set(0, 3.5, -13);
  scene.add(pole);

  const skyMat = new THREE.MeshStandardMaterial({
    color: 0x070d18, roughness: 0.9, metalness: 0.1,
    emissive: new THREE.Color(0x0a1a33), emissiveIntensity: 0.25
  });
  for (let i = 0; i < 26; i++) {
    const ang = rand(0, Math.PI * 2);
    const r = rand(26, 42);
    const h = rand(4, 16);
    const w = rand(1.2, 3.2);
    const building = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), skyMat);
    building.position.set(Math.cos(ang) * r, h / 2 - 0.05, Math.sin(ang) * r);
    building.rotation.y = ang;
    scene.add(building);
  }

  const starGeo = new THREE.BufferGeometry();
  const starPos = [];
  for (let i = 0; i < 420; i++) {
    const r = rand(38, 60);
    const theta = rand(0, Math.PI * 2);
    const phi = rand(0, Math.PI / 2.2);
    starPos.push(Math.cos(theta) * Math.cos(phi) * r, Math.sin(phi) * r + 4, Math.sin(theta) * Math.cos(phi) * r);
  }
  starGeo.setAttribute("position", new THREE.Float32BufferAttribute(starPos, 3));
  const stars = new THREE.Points(
    starGeo,
    new THREE.PointsMaterial({ color: 0x9bc6ff, size: 0.12, transparent: true, opacity: 0.75, sizeAttenuation: true })
  );
  scene.add(stars);

  const truss = new THREE.Mesh(
    new THREE.TorusGeometry(10.5, 0.08, 8, 64),
    new THREE.MeshStandardMaterial({ color: 0x3a4a63, roughness: 0.4, metalness: 0.8 })
  );
  truss.rotation.x = Math.PI / 2;
  truss.position.y = 8.2;
  scene.add(truss);

  // flashes de câmera da plateia
  const flashes = new THREE.Group();
  for (let i = 0; i < 42; i++) {
    const flash = new THREE.Mesh(
      new THREE.PlaneGeometry(0.16, 0.16),
      new THREE.MeshBasicMaterial({
        color: 0xffffff, transparent: true, opacity: 0,
        depthWrite: false, blending: THREE.AdditiveBlending
      })
    );
    const ang = rand(0, Math.PI * 2);
    const r = rand(12, 19);
    const y = rand(1.8, 4.8);
    flash.position.set(Math.cos(ang) * r, y, Math.sin(ang) * r);
    flash.lookAt(0, y, 0);
    flashes.add(flash);
  }
  scene.add(flashes);

  // feixes de luz dos refletores
  const beams = new THREE.Group();
  const beamColors = [0x37e6ff, 0xff3d71, 0x2f80ff, 0xffc43d];
  const upVec = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < 4; i++) {
    const ang = i * (Math.PI / 2) + Math.PI / 4;
    const lamp = new THREE.Vector3(Math.cos(ang) * 7.8, 9.6, Math.sin(ang) * 7.8);
    const dir = new THREE.Vector3(0, 0.55, 0).sub(lamp);
    const len = dir.length();
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 2.5, len, 24, 1, true),
      new THREE.MeshBasicMaterial({
        color: beamColors[i], transparent: true, opacity: 0.075,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
      })
    );
    beam.position.copy(lamp).addScaledVector(dir.clone().normalize(), len / 2);
    beam.quaternion.setFromUnitVectors(upVec, dir.clone().normalize());
    beams.add(beam);

    const housing = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.34, 0.42, 12), metal);
    housing.position.copy(lamp);
    scene.add(housing);
  }
  scene.add(beams);

  return { ring, crowd, crowdHeads, sticks, flashes, beams, screenGroup, stars, truss };
}

/* ---------------- cena, câmera e controles ---------------- */

function build(THREE, ctx) {
  const { container, refs, a, b, demo, gap, myUid, weekLabel, autoDelay } = ctx;
  // Distância entre os centros em que os corpos/luvas se encostam de verdade.
  const HOME_GAP = 1.35;
  let alive = true;

  const renderer = new THREE.WebGLRenderer({
    canvas: refs.canvas,
    antialias: true,
    powerPreference: "high-performance",
    preserveDrawingBuffer: true
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  renderer.setClearColor(0x050912, 1);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x04070f);
  scene.fog = new THREE.Fog(0x04070f, 26, 58);

  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 220);
  const target = new THREE.Vector3(0, 1.45, 0);
  const orbit = {
    radius: 7.6, radiusT: 7.6,
    theta: 0, thetaT: 0,
    phi: 1.2, phiT: 1.2,
    last: performance.now(),
    dragging: false
  };

  const resize = () => {
    const w = refs.stage.clientWidth || 800;
    const h = refs.stage.clientHeight || 452;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(resize);
  ro.observe(refs.stage);
  resize();

  scene.add(new THREE.HemisphereLight(0x9bc6ff, 0x070c14, 0.8));
  scene.add(new THREE.AmbientLight(0x1a2540, 0.6));

  const dir = new THREE.DirectionalLight(0xffffff, 2.0);
  dir.position.set(7, 15, 9);
  dir.castShadow = true;
  dir.shadow.mapSize.set(2048, 2048);
  dir.shadow.camera.left = -12;
  dir.shadow.camera.right = 12;
  dir.shadow.camera.top = 12;
  dir.shadow.camera.bottom = -12;
  dir.shadow.camera.near = 0.5;
  dir.shadow.camera.far = 45;
  dir.shadow.bias = -0.0004;
  scene.add(dir);

  const pink = new THREE.SpotLight(0xff3d71, 120, 35, Math.PI / 5, 0.55, 1.4);
  pink.position.set(-8, 10, 7);
  pink.target.position.set(0, 0.5, 0);
  scene.add(pink, pink.target);

  const blue = new THREE.SpotLight(0x2f80ff, 120, 35, Math.PI / 5, 0.55, 1.4);
  blue.position.set(8, 10, 7);
  blue.target.position.set(0, 0.5, 0);
  scene.add(blue, blue.target);

  const rim = new THREE.PointLight(0x37e6ff, 30, 26, 2);
  rim.position.set(0, 6, -8);
  scene.add(rim);

  const tex = createTextures(THREE, a, b);
  const stadium = createStadium(THREE, scene, tex);

  const fa = createFighter(THREE, { kit: 0x2f80ff, kit2: 0x37e6ff, skin: 0xe0a878, glove: 0x2f80ff, hair: 0x1a1310 });
  const fb = createFighter(THREE, { kit: 0xff3d71, kit2: 0xffa02e, skin: 0xc98a63, glove: 0xff3d71, hair: 0x2a1a12 });
  fa.phase = 0;
  fb.phase = Math.PI;
  fa.homeX = -HOME_GAP;
  fb.homeX = HOME_GAP;
  fa.root.position.set(-HOME_GAP, 0.52, -0.3);
  fb.root.position.set(HOME_GAP, 0.52, 0.3);
  fa.root.rotation.y = Math.PI / 2;
  fb.root.rotation.y = -Math.PI / 2;
  resetFighter(fa);
  resetFighter(fb);
  scene.add(fa.root, fb.root);

  /* ---------------- áudio ---------------- */
  let audioCtx = null;
  let soundOn = false;
  const ac = () => {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!audioCtx) audioCtx = new AC();
    if (audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
    return audioCtx;
  };
  const beep = (freq, dur, type = "sine", gain = 0.06, slideTo = null) => {
    if (!soundOn) return;
    const c = ac();
    if (!c) return;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, c.currentTime);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), c.currentTime + dur);
    g.gain.setValueAtTime(gain, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + dur);
    o.connect(g).connect(c.destination);
    o.start();
    o.stop(c.currentTime + dur + 0.02);
  };
  const sfxHit = (crit) => {
    beep(crit ? 220 : 160, crit ? 0.22 : 0.15, "sine", 0.1, 44);
    beep(crit ? 1200 : 900, 0.05, "square", 0.02, 300);
  };
  const sfxWin = () => {
    [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => beep(f, 0.18, "triangle", 0.05), i * 110));
  };

  refs.sound.addEventListener("click", () => {
    soundOn = !soundOn;
    refs.sound.classList.toggle("on", soundOn);
    refs.sound.innerHTML = icon(soundOn ? "volume" : "volumeX", 15);
    refs.sound.title = soundOn ? "Desativar som" : "Ativar som";
    if (soundOn) ac();
  });

  /* ---------------- estado da luta ---------------- */
  let round = 1;
  let hits = 0;
  let hpA = 100;
  let hpB = 100;
  let running = false;
  let finished = false;
  let ending = false;
  let autoTimer = null;
  let tickTimer = null;
  let nextAt = 0;
  let shake = 0;
  const kickCamera = (v) => { shake = Math.min(0.4, shake + v); };

  const setHp = (bar, text, tag, hp) => {
    const v = Math.max(0, Math.min(100, Math.round(hp)));
    bar.style.width = `${v}%`;
    text.textContent = `${v} HP`;
    tag.dataset.low = v <= 20 ? "2" : v <= 45 ? "1" : "0";
  };
  const updateUI = () => {
    refs.round.textContent = String(Math.max(1, round));
    refs.roundChip.textContent = String(Math.max(1, round));
    refs.hits.textContent = String(hits);
    setHp(refs.barA, refs.textA, refs.tagA, hpA);
    setHp(refs.barB, refs.textB, refs.tagB, hpB);
  };
  updateUI();

  /* ---------------- partículas e dano ---------------- */
  const sparkGeo = new THREE.SphereGeometry(0.045, 6, 6);
  const sparkMat = new THREE.MeshBasicMaterial({ color: 0xffd77a });
  const sparks = [];
  function spawnSparks(f) {
    const origin = new THREE.Vector3(f.root.position.x, 1.75, f.root.position.z);
    for (let i = 0; i < 12; i++) {
      const m = new THREE.Mesh(sparkGeo, sparkMat);
      m.position.copy(origin);
      m.userData.vel = new THREE.Vector3(rand(-1.2, 1.2), rand(0.4, 2.0), rand(-1.2, 1.2));
      m.userData.life = 0.55;
      scene.add(m);
      sparks.push(m);
    }
  }
  function updateSparks(dt) {
    for (let i = sparks.length - 1; i >= 0; i--) {
      const m = sparks[i];
      m.userData.life -= dt;
      if (m.userData.life <= 0) {
        scene.remove(m);
        sparks.splice(i, 1);
        continue;
      }
      m.position.addScaledVector(m.userData.vel, dt);
      m.userData.vel.y -= 7 * dt;
      m.scale.setScalar(Math.max(0.01, m.userData.life / 0.55));
    }
  }

  const confettiGeo = new THREE.PlaneGeometry(0.09, 0.14);
  const confettiColors = [0xff3d71, 0x2f80ff, 0xffc43d, 0x37e6ff, 0x9b6bff, 0xffffff];
  const confetti = [];
  function spawnConfetti() {
    for (let i = 0; i < 90; i++) {
      const m = new THREE.Mesh(
        confettiGeo,
        new THREE.MeshBasicMaterial({ color: confettiColors[i % confettiColors.length], side: THREE.DoubleSide })
      );
      m.position.set(rand(-4, 4), rand(4, 8), rand(-4, 4));
      m.rotation.set(rand(0, 6), rand(0, 6), rand(0, 6));
      m.userData = {
        vx: rand(-0.5, 0.5), vy: rand(0.6, 1.6), vz: rand(-0.5, 0.5),
        rx: rand(-3, 3), ry: rand(-3, 3), life: 4
      };
      scene.add(m);
      confetti.push(m);
    }
  }
  function updateConfetti(dt) {
    for (let i = confetti.length - 1; i >= 0; i--) {
      const m = confetti[i];
      m.userData.life -= dt;
      if (m.userData.life <= 0) {
        scene.remove(m);
        confetti.splice(i, 1);
        continue;
      }
      m.position.x += m.userData.vx * dt;
      m.position.y -= m.userData.vy * dt;
      m.position.z += m.userData.vz * dt;
      m.rotation.x += m.userData.rx * dt;
      m.rotation.y += m.userData.ry * dt;
    }
  }

  function spawnDamage(f, dmg, crit) {
    const v = new THREE.Vector3(f.root.position.x, 2.35, f.root.position.z);
    v.project(camera);
    const rect = refs.stage.getBoundingClientRect();
    const x = (v.x * 0.5 + 0.5) * rect.width;
    const y = (-v.y * 0.5 + 0.5) * rect.height;
    const el = document.createElement("div");
    el.className = `a3d-dmg${crit ? " crit" : ""}`;
    el.textContent = `-${dmg}`;
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    refs.stage.appendChild(el);
    setTimeout(() => el.remove(), 1000);
  }

  /* ---------------- órbita / zoom ---------------- */
  const pointers = new Map();
  let lastX = 0;
  let lastY = 0;
  let pinchDist = 0;
  const pointerDistance = () => {
    const p = [...pointers.values()];
    return Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
  };
  const input = new AbortController();
  const signal = input.signal;

  refs.canvas.addEventListener("pointerdown", (e) => {
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try { refs.canvas.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    if (pointers.size === 1) {
      orbit.dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
    } else if (pointers.size === 2) {
      pinchDist = pointerDistance();
    }
    orbit.last = performance.now();
  }, { signal });

  refs.canvas.addEventListener("pointermove", (e) => {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    orbit.last = performance.now();
    if (pointers.size === 1 && orbit.dragging) {
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      orbit.thetaT -= dx * 0.007;
      orbit.phiT = clamp(orbit.phiT - dy * 0.006, 0.55, 1.42);
    } else if (pointers.size === 2) {
      const d = pointerDistance();
      if (pinchDist) orbit.radiusT = clamp(orbit.radiusT - (d - pinchDist) * 0.03, 6.5, 20);
      pinchDist = d;
    }
  }, { signal });

  const endPointer = (e) => {
    pointers.delete(e.pointerId);
    if (pointers.size === 0) {
      orbit.dragging = false;
      pinchDist = 0;
    } else if (pointers.size === 1) {
      const p = [...pointers.values()][0];
      orbit.dragging = true;
      lastX = p.x;
      lastY = p.y;
      pinchDist = 0;
    }
  };
  refs.canvas.addEventListener("pointerup", endPointer, { signal });
  refs.canvas.addEventListener("pointercancel", endPointer, { signal });
  refs.canvas.addEventListener("pointerleave", endPointer, { signal });

  refs.canvas.addEventListener("wheel", (e) => {
    e.preventDefault();
    orbit.radiusT = clamp(orbit.radiusT + Math.sign(e.deltaY) * 0.9, 6.5, 20);
    orbit.last = performance.now();
  }, { passive: false, signal });

  refs.resetView.addEventListener("click", () => {
    orbit.thetaT = 0;
    orbit.phiT = 1.2;
    orbit.radiusT = 7.6;
    orbit.last = performance.now();
  }, { signal });

  function updateOrbit(dt) {
    if (!orbit.dragging && performance.now() - orbit.last > 4000) orbit.thetaT += dt * 0.06;
    const k = 1 - Math.exp(-dt * 9);
    orbit.theta += (orbit.thetaT - orbit.theta) * k;
    orbit.phi += (orbit.phiT - orbit.phi) * k;
    orbit.radius += (orbit.radiusT - orbit.radius) * k;
    const sp = Math.sin(orbit.phi);
    const cp = Math.cos(orbit.phi);
    camera.position.set(
      target.x + orbit.radius * sp * Math.sin(orbit.theta),
      target.y + orbit.radius * cp,
      target.z + orbit.radius * sp * Math.cos(orbit.theta)
    );
    camera.lookAt(target);
    if (shake > 0.001) {
      camera.position.x += rand(-shake, shake);
      camera.position.y += rand(-shake, shake) * 0.6;
      camera.position.z += rand(-shake, shake);
      shake *= Math.exp(-dt * 7);
    }
  }

  refs.loading?.remove();
  setTimeout(() => { if (refs.hint) refs.hint.style.opacity = "0"; }, 6500);

  /* ---------------- sequência da luta ---------------- */
  function stopAuto() {
    if (autoTimer) { clearTimeout(autoTimer); autoTimer = null; }
    if (tickTimer) { clearInterval(tickTimer); tickTimer = null; }
    nextAt = 0;
  }

  function scheduleNext() {
    if (!alive) return;
    stopAuto();
    nextAt = Date.now() + autoDelay;
    const label = refs.stage.querySelector("[data-countdown]");
    const update = () => {
      const left = Math.max(0, nextAt - Date.now());
      if (label) label.textContent = `${Math.ceil(left / 1000)}s`;
      if (left <= 0) {
        stopAuto();
        fight();
      }
    };
    update();
    tickTimer = setInterval(update, 250);
    autoTimer = setTimeout(() => {
      stopAuto();
      if (alive && !running) fight();
    }, autoDelay + 50);
  }

  // Alcance real dos golpes (distância entre os centros dos lutadores).
  const PUNCH_RANGE = 1.02;
  const KICK_RANGE = 1.24;
  const HOME_A = { x: -1.35, z: -0.3 };
  const HOME_B = { x: 1.35, z: 0.3 };
  let lastContact = null;
  let lastLanded = null;
  let lastKind = null;
  let lastOutcome = null;

  const dist2 = (a, b) => Math.hypot(
    b.root.position.x - a.root.position.x,
    b.root.position.z - a.root.position.z
  );

  function resetBattle() {
    stopAuto();
    round = 1;
    hits = 0;
    hpA = 100;
    hpB = 100;
    finished = false;
    ending = false;
    lastContact = null;
    lastLanded = null;
    lastKind = null;
    lastOutcome = null;
    refs.stage.querySelector(".arena-result")?.remove();
    resetFighter(fa);
    resetFighter(fb);
    fa.root.position.set(HOME_A.x, 0.52, HOME_A.z);
    fb.root.position.set(HOME_B.x, 0.52, HOME_B.z);
    fa.root.rotation.y = Math.PI / 2;
    fb.root.rotation.y = -Math.PI / 2;
    for (const m of sparks) scene.remove(m);
    sparks.length = 0;
    for (const m of confetti) scene.remove(m);
    confetti.length = 0;
    updateUI();
  }

  // Anda de verdade em 2D (x/z) animando pernas, braços e tronco.
  async function moveTo(f, x, z, duration = 420) {
    if (!alive || f.knocked) return;
    const sx = f.root.position.x;
    const sz = f.root.position.z;
    if (Math.hypot(x - sx, z - sz) < 0.01) return;
    f.walking = true;
    f.idle = false;
    await tween(duration, (k) => {
      f.root.position.x = sx + (x - sx) * k;
      f.root.position.z = sz + (z - sz) * k;
    });
    f.walking = false;
    f.idle = true;
  }

  // Fecha a distância até o alcance do golpe, com pequeno ângulo lateral.
  async function approach(attacker, defender, range, lateral = 0) {
    const dx = defender.root.position.x - attacker.root.position.x;
    const dz = defender.root.position.z - attacker.root.position.z;
    const d = Math.hypot(dx, dz) || 1;
    const ux = dx / d;
    const uz = dz / d;
    let tx = defender.root.position.x - ux * range - uz * lateral;
    let tz = defender.root.position.z - uz * range + ux * lateral;
    tx = clamp(tx, -2.5, 2.5);
    tz = clamp(tz, -2.5, 2.5);
    const travel = Math.hypot(tx - attacker.root.position.x, tz - attacker.root.position.z);
    await moveTo(attacker, tx, tz, clamp(180 + travel * 280, 180, 620));
    return dist2(attacker, defender);
  }

  async function walkIn() {
    fa.root.position.set(-3.4, 0.52, -3.0);
    fb.root.position.set(3.4, 0.52, 3.0);
    fa.root.rotation.y = Math.PI / 2;
    fb.root.rotation.y = -Math.PI / 2;
    fa.walking = true;
    fb.walking = true;
    fa.idle = false;
    fb.idle = false;
    await tween(1000, (k) => {
      fa.root.position.x = -3.4 + (HOME_A.x + 3.4) * k;
      fa.root.position.z = -3.0 + (HOME_A.z + 3.0) * k;
      fb.root.position.x = 3.4 + (HOME_B.x - 3.4) * k;
      fb.root.position.z = 3.0 + (HOME_B.z - 3.0) * k;
    });
    fa.walking = false;
    fb.walking = false;
    fa.idle = true;
    fb.idle = true;
    await sleep(220);
  }

  function setPose(f, patch) {
    Object.assign(f.pose, patch);
  }

  function resetPose(f) {
    f.pose = makePose();
    f.idle = true;
    f.fast = false;
    f.knocked = false;
  }

  function windupPose(f, kind) {
    f.fast = true;
    f.idle = false;
    const map = {
      jab: { shRX: -0.62, shRZ: -0.55, elRX: -2.1, twist: 0.18, leanX: 0.02 },
      cross: { shLX: -0.62, shLZ: 0.55, elLX: -2.1, twist: -0.22, leanX: 0.02 },
      hook: { shRX: -0.85, shRZ: 0.85, elRX: -1.9, twist: 0.4, leanX: 0.04, bob: -0.02 },
      uppercut: { shLX: -0.55, shLZ: 0.22, elLX: -1.5, twist: -0.18, bob: -0.11, leanX: 0.18, hipLX: -0.3, hipRX: 0.2 },
      body: { shRX: -0.5, shRZ: -0.2, elRX: -1.8, twist: 0.25, bob: -0.07, leanX: 0.2 },
      kick: { hipRX: 0.45, kneeRX: 0.95, leanX: 0.12, bob: -0.02, shLX: -1.3, shRX: -1.25 }
    };
    setPose(f, map[kind] || map.jab);
  }

  function strikePose(f, kind) {
    f.fast = true;
    f.idle = false;
    const map = {
      jab: { shRX: -1.66, shRZ: -0.04, elRX: -0.06, twist: -0.3, leanX: 0.2, hipRX: 0.2, hipLX: -0.26, bob: 0.01 },
      cross: { shLX: -1.66, shLZ: 0.04, elLX: -0.06, twist: 0.34, leanX: 0.22, hipRX: 0.24, hipLX: -0.3, bob: 0.01 },
      hook: { shRX: -1.4, shRZ: -0.6, elRX: -1.35, twist: -0.52, leanX: 0.16, hipLX: -0.3, hipRX: 0.16 },
      uppercut: { shLX: -1.72, shLZ: 0.16, elLX: -0.34, twist: 0.3, leanX: -0.16, bob: 0.06, kneeLX: 0.1, kneeRX: 0.08 },
      body: { shRX: -0.75, shRZ: -0.15, elRX: -0.85, twist: -0.42, leanX: 0.34, bob: -0.1, kneeLX: 0.42, kneeRX: 0.4 },
      kick: { hipRX: -1.22, kneeRX: -0.02, hipLX: 0.12, leanX: -0.24, bob: 0.02, shLX: -1.45, shRX: -1.35, twist: 0.15 }
    };
    setPose(f, map[kind] || map.jab);
  }

  function blockPose(f) {
    f.fast = true;
    f.idle = false;
    setPose(f, {
      shLX: -1.55, shLZ: 0.5, elLX: -2.05,
      shRX: -1.55, shRZ: -0.5, elRX: -2.05,
      headX: 0.14, leanX: 0.1, bob: -0.03, twist: 0
    });
  }

  function dodgePose(f, side) {
    f.fast = true;
    f.idle = false;
    setPose(f, {
      leanZ: side * 0.42, twist: -side * 0.22, headY: side * 0.34, headX: -0.12,
      bob: -0.02, hipLX: -0.05, hipRX: 0.05
    });
  }

  function hurtPose(f) {
    f.fast = true;
    f.idle = false;
    setPose(f, {
      leanX: -0.36, twist: rand(-0.35, 0.35), headX: -0.5, headY: rand(-0.3, 0.3),
      shLX: -0.55, shLZ: 0.5, elLX: -1,
      shRX: -0.5, shRZ: -0.5, elRX: -1,
      bob: -0.05, kneeLX: 0.42, kneeRX: 0.36
    });
  }

  const STRIKE_DMG = {
    jab: [4, 7], cross: [6, 9], hook: [7, 11],
    uppercut: [8, 12], body: [5, 9], kick: [9, 14]
  };

  async function shuffle(f, other, side = 0) {
    const dx = other.root.position.x - f.root.position.x;
    const dz = other.root.position.z - f.root.position.z;
    const dd = Math.hypot(dx, dz) || 1;
    const tx = clamp(other.root.position.x - (dx / dd) * 1.35 - (dz / dd) * side, -2.4, 2.4);
    const tz = clamp(other.root.position.z - (dz / dd) * 1.35 + (dx / dd) * side, -2.4, 2.4);
    await moveTo(f, tx, tz, 300);
  }

  async function exchange(attacker, defender, onHit) {
    const kinds = ["jab", "jab", "cross", "cross", "hook", "uppercut", "body", "kick"];
    const kind = kinds[randInt(0, kinds.length - 1)];
    const range = kind === "kick" ? KICK_RANGE : PUNCH_RANGE;

    await approach(attacker, defender, range, rand(-0.28, 0.28));
    if (!alive || !running) return false;

    const d = dist2(attacker, defender);
    const inRange = d <= range + 0.12;
    lastContact = Number(d.toFixed(3));

    const roll = Math.random();
    const outcome = roll < 0.62 ? "hit" : roll < 0.82 ? "block" : "dodge";
    lastKind = kind;
    lastOutcome = outcome;

    windupPose(attacker, kind);
    await sleep(95);
    if (!alive || !running) return false;

    if (inRange && outcome === "block") blockPose(defender);
    if (outcome === "dodge") dodgePose(defender, Math.random() < 0.5 ? -1 : 1);

    strikePose(attacker, kind);
    await sleep(95);
    if (!alive || !running) return false;

    const landed = inRange && outcome === "hit";
    lastLanded = landed;

    if (landed) {
      const crit = Math.random() < 0.12;
      const [lo, hi] = STRIKE_DMG[kind];
      const dmg = Math.round(randInt(lo, hi) * (crit ? 1.65 : 1));
      hurtPose(defender);
      spawnSparks(defender);
      spawnDamage(defender, dmg, crit);
      sfxHit(crit);
      kickCamera(crit ? 0.16 : 0.08);
      onHit?.(dmg, crit);
      const dx = defender.root.position.x - attacker.root.position.x;
      const dz = defender.root.position.z - attacker.root.position.z;
      const dd = Math.hypot(dx, dz) || 1;
      defender.root.position.x += (dx / dd) * 0.09;
      defender.root.position.z += (dz / dd) * 0.09;
    } else if (inRange && outcome === "block") {
      spawnSparks(defender);
      sfxHit(false);
      kickCamera(0.04);
    }

    await sleep(170);
    resetPose(attacker);
    resetPose(defender);
    await sleep(90);
    return landed;
  }

  async function combo(attacker, defender, maxStrikes, onHit) {
    const total = randInt(1, maxStrikes);
    for (let i = 0; i < total && alive && running; i++) {
      await exchange(attacker, defender, onHit);
      if (!alive || !running) return;
      if (i < total - 1) {
        await shuffle(attacker, defender, rand(-0.25, 0.25));
        await sleep(60);
      }
    }
  }

  async function footwork() {
    const ax = clamp(rand(-2.0, -0.9), -2.4, 2.4);
    const az = rand(-1.0, 1.0);
    const bx = clamp(rand(0.9, 2.0), -2.4, 2.4);
    const bz = rand(-1.0, 1.0);
    await Promise.all([
      moveTo(fa, ax, az, 420),
      moveTo(fb, bx, bz, 420)
    ]);
    await sleep(80);
  }

  async function knockdown(f) {
    f.idle = false;
    f.knocked = true;
    f.walking = false;
    f.fast = true;
    setPose(f, {
      bob: 0,
      fallX: -1.48,
      fallZ: rand(-0.4, 0.4),
      leanX: -0.12,
      twist: rand(-0.3, 0.3),
      headX: -0.18,
      shLX: -0.6, shLZ: 0.62, elLX: -0.85,
      shRX: -0.55, shRZ: -0.62, elRX: -0.85,
      hipLX: -0.1, hipRX: 0.1,
      kneeLX: 0.55, kneeRX: 0.45
    });
    await sleep(950);
    f.fast = false;
  }

  async function celebrate(f) {
    f.idle = false;
    f.fast = false;
    f.knocked = false;
    setPose(f, {
      shLX: -3, shLZ: 0.5, elLX: 0,
      shRX: -3, shRZ: -0.5, elRX: 0,
      headX: -0.16, leanX: 0,
      hipLX: -0.15, hipRX: 0.12,
      kneeLX: 0.12, kneeRX: 0.12
    });
    for (let i = 0; i < 3; i++) {
      f.pose.bob = 0.24;
      await sleep(230);
      f.pose.bob = 0;
      await sleep(210);
    }
    f.idle = true;
  }

  async function endBattle(fast = false) {
    if (finished || ending || !alive) return;
    ending = true;
    running = false;
    hpB = 0;
    updateUI();
    await knockdown(fb);
    if (!alive) return;
    if (!fast) {
      await celebrate(fa);
      if (!alive) return;
    }
    finished = true;
    ending = false;
    showResult();
  }

  function showResult() {
    refs.stage.querySelector(".arena-result")?.remove();
    const result = document.createElement("div");
    result.className = "arena-result";
    result.innerHTML = `
      <div class="ar-kicker">VITÓRIA · ROUND ${round}</div>
      <h4><span>@${escapeHtml(a.handle)}</span> defende o topo</h4>
      <p>${demo
        ? "Simulação concluída. Crie seu link e coloque seu personagem na arena."
        : `Líder em ${weekLabel} com ${formatNumber(a.unlocks)} desbloqueios. ${hits} golpes no total.`}</p>
      <div class="ar-next" aria-live="polite">${icon("clock", 12)} Próxima batalha em <b data-countdown>${Math.round(autoDelay / 1000)}s</b></div>
      <div class="ar-actions">
        <button class="btn btn-gold" data-again>${icon("refresh", 14)} Lutar agora</button>
        <button class="btn btn-ghost" data-goto-rank>${icon("trophy", 14)} Ver ranking</button>
      </div>`;
    refs.stage.appendChild(result);
    result.querySelector("[data-again]").addEventListener("click", () => fight());
    result.querySelector("[data-goto-rank]").addEventListener("click", () => {
      document.querySelector(".podium")?.scrollIntoView({ behavior: "smooth", block: "center" });
    });
    spawnConfetti();
    sfxWin();
    scheduleNext();
  }

  async function fight() {
    if (!alive || running) return;
    stopAuto();
    resetBattle();
    running = true;

    await walkIn();
    if (!alive || !running) return;

    const hitB = (dmg) => {
      hpB = Math.max(0, hpB - dmg);
      hits += 1;
      updateUI();
    };
    const hitA = (dmg) => {
      hpA = Math.max(28, hpA - dmg);
      hits += 1;
      updateUI();
    };

    while (alive && running && hpB > 0 && round < 30) {
      await combo(fa, fb, 3, hitB);
      if (!alive || !running || hpB <= 0) break;

      await sleep(180);
      if (Math.random() < 0.72) {
        await combo(fb, fa, 2, hitA);
        if (!alive || !running) return;
        if (hpB <= 0) break;
      }

      await footwork();
      round += 1;
      updateUI();
    }

    if (!alive || !running) return;
    await endBattle(false);
  }

  function skipBattle() {
    if (!running || finished) return;
    endBattle(true);
  }

  refs.skip.addEventListener("click", skipBattle);
  refs.replay.addEventListener("click", () => fight());
  refs.replayBottom.addEventListener("click", () => fight());

  /* ---------------- loop de renderização ---------------- */
  const clock = new THREE.Clock();
  let raf = 0;
  const tick = () => {
    if (!alive) return;
    raf = requestAnimationFrame(tick);
    const dt = Math.min(0.05, clock.getDelta());
    const t = clock.elapsedTime;
    updateOrbit(dt);
    const face = (f, other) => {
      const dx = other.root.position.x - f.root.position.x;
      const dz = other.root.position.z - f.root.position.z;
      const yaw = Math.atan2(dx, dz);
      let diff = yaw - f.root.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      f.root.rotation.y += diff * (1 - Math.exp(-dt * 12));
    };
    face(fa, fb);
    face(fb, fa);
    applyFighterPose(fa, dt, t);
    applyFighterPose(fb, dt, t);
    updateSparks(dt);
    updateConfetti(dt);
    if (stadium.flashes) {
      stadium.flashes.children.forEach((f) => {
        if (f.material.opacity > 0.01) {
          f.material.opacity = Math.max(0, f.material.opacity - dt * 5);
        } else if (Math.random() < dt * 0.9) {
          f.material.opacity = 1;
        }
      });
    }
    if (stadium.beams) {
      stadium.beams.children.forEach((b, i) => {
        b.material.opacity = 0.055 + Math.abs(Math.sin(t * 0.7 + i * 1.7)) * 0.05;
      });
    }
    if (!document.hidden) renderer.render(scene, camera);
  };
  raf = requestAnimationFrame(tick);

  let started = false;
  const io = new IntersectionObserver((entries) => {
    if (entries.some((e) => e.isIntersecting) && !started && alive) {
      started = true;
      io.disconnect();
      fight();
    }
  }, { threshold: 0.25 });
  io.observe(container);

  return {
    replay: fight,
    skip: skipBattle,
    setView(theta, phi, radius) {
      orbit.theta = orbit.thetaT = theta;
      orbit.phi = orbit.phiT = phi;
      orbit.radius = orbit.radiusT = radius;
      orbit.last = performance.now();
    },
    previewStrike(kind = "jab", who = "a") {
      const f = who === "a" ? fa : fb;
      const o = who === "a" ? fb : fa;
      f.knocked = false;
      f.walking = false;
      f.pose = makePose();
      o.pose = makePose();
      resetPose(o);
      if (kind === "block") blockPose(f);
      else if (kind === "dodge") dodgePose(f, 1);
      else strikePose(f, kind);
      applyFighterPose(f, 1, 0);
      applyFighterPose(o, 1, 0);
      updateOrbit(0);
      renderer.render(scene, camera);
      return { kind, pose: { ...f.pose } };
    },
    renderOnce() {
      updateOrbit(0);
      renderer.render(scene, camera);
      return { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles };
    },
    getState() {
      return {
        round, hits, hpA, hpB, running, finished,
        contact: { last: lastContact, landed: lastLanded, kind: lastKind, outcome: lastOutcome, gap: Number(Math.hypot(fb.root.position.x - fa.root.position.x, fb.root.position.z - fa.root.position.z).toFixed(3)) },
        camera: { theta: Number(orbit.theta.toFixed(3)), phi: Number(orbit.phi.toFixed(3)), radius: Number(orbit.radius.toFixed(2)), thetaT: Number(orbit.thetaT.toFixed(3)), phiT: Number(orbit.phiT.toFixed(3)), radiusT: Number(orbit.radiusT.toFixed(2)), pos: { x: Number(camera.position.x.toFixed(2)), y: Number(camera.position.y.toFixed(2)), z: Number(camera.position.z.toFixed(2)) } },
        fighters: {
          a: { x: fa.root.position.x, y: fa.root.position.y, z: fa.root.position.z, fall: fa.fall.rotation.x },
          b: { x: fb.root.position.x, y: fb.root.position.y, z: fb.root.position.z, fall: fb.fall.rotation.x }
        },
        render: { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles }
      };
    },
    destroy() {
      alive = false;
      stopAuto();
      cancelAnimationFrame(raf);
      input.abort();
      ro.disconnect();
      io.disconnect();
      scene.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose?.();
        if (obj.material) {
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          mats.forEach((m) => {
            m.map?.dispose?.();
            m.dispose?.();
          });
        }
      });
      renderer.dispose();
      renderer.forceContextLoss?.();
    }
  };
}
