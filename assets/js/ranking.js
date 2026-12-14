// ============================================================
// SubNess — ranking semanal, pódio e arena "Batalha pelo topo"
// ============================================================
import { icon, escapeHtml, formatNumber, compact, pct, lastDays, planFor, confetti, toast } from "./ui.js";

const ABILITIES = {
  1: 'MONTAGEM GUERREIRO',
  2: 'MONTAGEM PEGADORA',
  3: 'MONTAGEM USELESS'
};

const EMBLEMS = { 1: 'crown', 2: 'bolt', 3: 'flame' };

const MONTAGE_TRACKS = {
  1: { videoId: 'VqKRIkFPWQs', label: 'TOP 1' },
  2: { videoId: 'Uc-GmFEi0Xo', label: 'TOP 2' },
  3: { videoId: '5To61iiTG8U', label: 'TOP 3' }
};

export function weekTotals(links = [], days = 7) {
  const keys = new Set(lastDays(days));
  let views = 0;
  let unlocks = 0;
  links.forEach((l) => {
    Object.entries(l.daily || {}).forEach(([day, val]) => {
      if (!keys.has(day)) return;
      views += Number(val?.views) || 0;
      unlocks += Number(val?.unlocks) || 0;
    });
  });
  return { views, unlocks };
}

export function computeRanking(users = [], links = [], days = 7) {
  const keys = new Set(lastDays(days));
  const creators = users
    .filter((u) => u && u.role !== 'admin')
    .map((u) => {
      const mine = links.filter((l) => l.ownerUid === u.uid && l.active !== false);
      let weekViews = 0;
      let weekUnlocks = 0;
      let totalViews = 0;
      let totalUnlocks = 0;
      mine.forEach((l) => {
        totalViews += Number(l.views) || 0;
        totalUnlocks += Number(l.unlocks) || 0;
        Object.entries(l.daily || {}).forEach(([day, val]) => {
          if (!keys.has(day)) return;
          weekViews += Number(val?.views) || 0;
          weekUnlocks += Number(val?.unlocks) || 0;
        });
      });
      const plan = planFor(totalUnlocks);
      return {
        uid: u.uid,
        name: u.name || u.handle || u.email || 'Criador',
        handle: u.handle || (u.email ? u.email.split('@')[0] : 'criador'),
        avatar: u.avatar || '',
        linkCount: mine.length,
        views: weekViews,
        unlocks: weekUnlocks,
        totalViews,
        totalUnlocks,
        conversion: pct(weekUnlocks, weekViews),
        plan
      };
    })
    .filter((c) => c.linkCount > 0)
    .sort((a, b) => b.unlocks - a.unlocks || b.views - a.views || b.totalUnlocks - a.totalUnlocks);
  creators.forEach((c, i) => { c.pos = i + 1; });
  return creators;
}

const MEDAL = { 1: 'crown', 2: 'bolt', 3: 'flame' };

export function renderPodium(container, ranked = [], opts = {}) {
  if (!container) return;
  const { myUid = null, limit = 3, emptyCta = true } = opts;
  const top = ranked.slice(0, limit);
  if (!top.length) {
    container.innerHTML = `
      <div class="empty" style="grid-column:1/-1">
        <span class="ic">${icon('trophy', 24)}</span>
        <h4>A arena está vazia</h4>
        <p>Crie seu primeiro link e comece a acumular desbloqueios. O Top 1 defende o cinturão na batalha.</p>
        ${emptyCta ? `<a class="btn btn-primary btn-sm mt-2" href="${opts.ctaHref || 'index.html'}">${icon('plus', 15)} Entrar na arena</a>` : ''}
      </div>`;
    return;
  }

  const order = top.length >= 3 ? [top[1], top[0], top[2]] : top.length === 2 ? [top[1], top[0]] : [top[0]];
  const cards = order.map((u) => {
    const pos = u.pos;
    const leader = ranked[0];
    const gap = Math.max(0, (leader?.unlocks || 0) - (u.unlocks || 0));
    const isMe = myUid && u.uid === myUid;
    const plan = u.plan || planFor(u.totalUnlocks);
    const behind = pos === 1 ? 'Defendendo o topo' : `${formatNumber(gap)} desbloqueios atrás do líder`;
    return `
      <article class="rank-card pos-${pos}" style="--pc:${plan.color}">
        <div class="rank-head">
          <span class="rank-top">${icon(MEDAL[pos] || 'star', 15)} TOP ${pos}${isMe ? ' · VOCÊ' : ''}</span>
          <span class="ext">${icon('arrowUpRight', 15)}</span>
        </div>
        <div class="rank-emblem">
          ${icon(EMBLEMS[pos] || 'star', 38)}
          <span class="rank-num">${pos}</span>
        </div>
        <h3>@${escapeHtml(u.handle)}</h3>
        <p class="rank-name">${escapeHtml(u.name)}</p>
        <div class="rank-tier"><span>${icon(plan.icon || 'medal', 12)} ${escapeHtml(plan.name)}</span></div>
        <div class="rank-main-stat">
          <strong>${formatNumber(u.unlocks)}</strong>
          <span>desbloqueios ${opts.weekLabel || 'na semana'}</span>
        </div>
        <div class="rank-lines">
          <div class="rank-line"><span class="lbl">${icon('eye', 13)} Visitas</span><span class="val">${formatNumber(u.views)} <span class="muted" style="font-weight:400">· ${u.conversion}% conv.</span></span></div>
          <div class="rank-line"><span class="lbl">${icon('lock', 13)} Desbloqueios</span><span class="val gold">${formatNumber(u.unlocks)}</span></div>
          <div class="rank-line"><span class="lbl">${icon('link2', 13)} Links ativos</span><span class="val">${formatNumber(u.linkCount)}</span></div>
          <div class="rank-line"><span class="lbl">${icon(pos === 1 ? 'shieldCheck' : 'activity', 13)} Status</span><span class="val ${pos === 1 ? 'green' : 'pink'}">${behind}</span></div>
        </div>
        <div class="rank-footer">
          <div class="abl">
            <b>${ABILITIES[pos] || 'MONTAGEM'}</b>
            <span>${pos === 1 ? 'Líder da semana' : 'Desafiante'}</span>
          </div>
          <div class="montage-tools" data-montage-tools>
            <span class="eq" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>
            <button class="montage-play" data-montage-play="${escapeHtml(u.handle)}" data-montage-pos="${pos}" title="Tocar montagem de @${escapeHtml(u.handle)}" aria-label="Tocar montagem">${icon('play', 14)}</button>
          </div>
        </div>
      </article>`;
  }).join('');

  container.innerHTML = cards;
  attachMontageButtons(container);
}

export function attachMontageButtons(scope = document) {
  scope.querySelectorAll('[data-montage-play]').forEach((btn) => {
    if (btn.dataset.bound) return;
    btn.dataset.bound = '1';
    btn.addEventListener('click', () => {
      const handle = btn.dataset.montagePlay;
      const pos = Number(btn.dataset.montagePos) || 1;
      const wrap = btn.closest('[data-montage-tools]') || btn.parentElement;
      playMontage(handle, wrap, pos);
    });
  });
}

/* ---------------- áudio ---------------- */
let audioCtx = null;
function getAudio() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  if (!audioCtx) audioCtx = new AC();
  if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
  return audioCtx;
}

function tone(ac, { freq = 220, type = 'sine', start = 0, dur = 0.2, gain = 0.08, slideTo = null }) {
  const t = ac.currentTime + start;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(ac.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

let montagePlayer = null;
let montageWrap = null;

function closeMontagePlayer() {
  if (montageWrap) montageWrap.classList.remove('playing');
  montageWrap = null;
  if (montagePlayer) {
    const frame = montagePlayer.querySelector('[data-mp-frame]');
    if (frame) frame.innerHTML = '';
    montagePlayer.remove();
    montagePlayer = null;
  }
}

function buildMontagePlayer() {
  if (montagePlayer && document.body.contains(montagePlayer)) return montagePlayer;
  montagePlayer = document.createElement('div');
  montagePlayer.className = 'montage-player';
  montagePlayer.innerHTML = `
    <div class="mp-head">
      <span class="mp-eq" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>
      <div class="mp-meta">
        <b data-mp-title>Montagem TOP 1</b>
        <span data-mp-sub>SubNess</span>
      </div>
      <button class="mp-close" type="button" data-mp-close aria-label="Fechar player">${icon('x', 14)}</button>
    </div>
    <div class="mp-frame" data-mp-frame></div>`;
  document.body.appendChild(montagePlayer);
  montagePlayer.querySelector('[data-mp-close]').addEventListener('click', closeMontagePlayer);
  return montagePlayer;
}

export function playMontage(handle = '', wrap = null, pos = 1) {
  const track = MONTAGE_TRACKS[pos] || MONTAGE_TRACKS[1];
  const player = buildMontagePlayer();
  const titleEl = player.querySelector('[data-mp-title]');
  const subEl = player.querySelector('[data-mp-sub]');
  if (titleEl) titleEl.textContent = `Montagem ${track.label}`;
  if (subEl) subEl.textContent = handle ? `@${handle} · SubNess` : 'Ranking SubNess';

  if (montageWrap && montageWrap !== wrap) montageWrap.classList.remove('playing');
  montageWrap = wrap || null;
  if (wrap) wrap.classList.add('playing');

  const frame = player.querySelector('[data-mp-frame]');
  frame.innerHTML = `<iframe
    src="https://www.youtube.com/embed/${track.videoId}?autoplay=1&rel=0&modestbranding=1&playsinline=1"
    title="${escapeHtml(`Montagem ${track.label} — @${handle || 'SubNess'}`)}"
    allow="autoplay; encrypted-media; picture-in-picture"
    referrerpolicy="strict-origin-when-cross-origin"
    allowfullscreen></iframe>`;

  player.classList.add('show');
  if (handle) toast(`Montagem de @${handle}`, `${track.label} · tocando agora`, 'success', 1800);
}

function sfxHit(crit = false) {
  return (ac) => {
    tone(ac, { freq: crit ? 220 : 160, slideTo: 44, type: 'sine', start: 0, dur: crit ? 0.28 : 0.18, gain: crit ? 0.2 : 0.11 });
    tone(ac, { freq: crit ? 1200 : 900, slideTo: 300, type: 'square', start: 0, dur: 0.06, gain: 0.03 });
  };
}

function sfxWin() {
  return (ac) => {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      tone(ac, { freq: f, type: 'triangle', start: 0.1 + i * 0.13, dur: 0.36, gain: 0.07 });
    });
    tone(ac, { freq: 130, slideTo: 60, type: 'sine', start: 0, dur: 0.3, gain: 0.08 });
  };
}

/* ---------------- arena ---------------- */
function waitFactory(register) {
  return (ms) => new Promise((res) => {
    const id = setTimeout(res, ms);
    register(id);
  });
}

function supportsWebGL() {
  try {
    const canvas = document.createElement("canvas");
    return !!(window.WebGLRenderingContext && (canvas.getContext("webgl2") || canvas.getContext("webgl")));
  } catch {
    return false;
  }
}

/**
 * Arena principal: tenta a versão 3D (Three.js) e cai para a 2D em CSS
 * se o navegador não tiver WebGL ou se o CDN do Three.js falhar.
 */
export function initArena(container, ranked = [], opts = {}) {
  if (!container) return { destroy() {} };
  if (opts.force2D || !supportsWebGL()) return initArena2D(container, ranked, opts);

  let dead = false;
  let inner = null;
  const proxy = {
    destroy() {
      dead = true;
      try { inner?.destroy?.(); } catch { /* ignore */ }
      inner = null;
    }
  };

  import("./arena3d.js").then(({ initArena3D }) => {
    if (dead) return;
    try {
      inner = initArena3D(container, ranked, {
        ...opts,
        on3DFail: (err) => {
          if (dead) return;
          console.warn("Arena 3D indisponível, usando a arena 2D.", err);
          try { inner?.destroy?.(); } catch { /* ignore */ }
          inner = initArena2D(container, ranked, opts);
        }
      });
    } catch (err) {
      if (dead) return;
      console.warn("Falha ao iniciar a arena 3D, usando a 2D.", err);
      inner = initArena2D(container, ranked, opts);
    }
  }).catch((err) => {
    if (dead) return;
    console.warn("Falha ao carregar o módulo 3D, usando a arena 2D.", err);
    inner = initArena2D(container, ranked, opts);
  });

  return proxy;
}

function initArena2D(container, ranked = [], opts = {}) {
  if (!container) return { destroy() {} };
  let alive = true;
  const timers = new Set();
  const wait = waitFactory((id) => timers.add(id));
  const { myUid = null } = opts;

  const realBattle = ranked.length >= 2;
  const demo = !realBattle;
  const a = ranked[0] || {
    uid: 'demo-a', name: 'Você', handle: 'seu_link', unlocks: 0, views: 0, linkCount: 0, pos: 1, plan: planFor(0)
  };
  const b = ranked[1] || {
    uid: 'demo-b', name: 'Desafiante', handle: 'rival', unlocks: 0, views: 0, linkCount: 0, pos: 2, plan: planFor(0)
  };
  const weekLabel = opts.weekLabel || 'na semana';
  const gap = Math.max(0, (a.unlocks || 0) - (b.unlocks || 0));
  const autoDelay = Math.max(1000, Number(opts.autoDelay) || 20000);

  const fighterTag = (u, pos) => {
    const plan = u.plan || planFor(u.totalUnlocks);
    const isMe = myUid && u.uid === myUid;
    return `
      <div class="fighter-tag" data-tag="${pos}">
        <div class="ft-line">
          <span class="ft-rank">TOP ${pos}</span>
          <span class="ft-name">@${escapeHtml(u.handle)}${isMe ? ' <span class="you">VOCÊ</span>' : ''}</span>
          <span class="ft-hp" data-hp-text>100 HP</span>
        </div>
        <div class="ft-bar"><i data-hp-bar></i></div>
      </div>`;
  };

  container.innerHTML = `
    <div class="arena" data-arena>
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
      <div class="arena-scene" data-scene>
        <div class="arena-sky"></div>
        <div class="arena-city"></div>
        <div class="arena-vignette"></div>
        <div class="arena-hud">
          <span class="arena-brandline">ARENA <span>SUBNESS</span></span>
          <div class="round-box"><strong data-round>1</strong><span>ROUND</span></div>
          <div class="hits-box"><strong data-hits>0</strong><span>HITS</span></div>
        </div>
        <div class="arena-ring">
          <div class="ring-floor"></div>
          <div class="rope r1"></div><div class="rope r2"></div><div class="rope r3"></div>
          <div class="post left"></div><div class="post right"></div>
        </div>
        <div class="fight-stage">
          <div class="fighter a" data-fighter="a" style="--kit:#2f80ff;--kit2:#37e6ff;--skin:#e8bd96">
            ${fighterTag(a, 1)}
            <div class="doll-wrap">
              <div class="doll">
                <span class="aura"></span>
                <span class="leg leg-l"></span><span class="leg leg-r"></span>
                <span class="arm arm-l"></span><span class="arm arm-r"></span>
                <span class="torso"><span class="emblem">S</span></span>
                <span class="head"><span class="band"></span></span>
              </div>
            </div>
            <span class="f-shadow"></span>
          </div>
          <div class="fighter b" data-fighter="b" style="--kit:#ff3d71;--kit2:#ffa02e;--skin:#d8a077">
            ${fighterTag(b, 2)}
            <div class="doll-wrap">
              <div class="doll">
                <span class="aura"></span>
                <span class="leg leg-l"></span><span class="leg leg-r"></span>
                <span class="arm arm-l"></span><span class="arm arm-r"></span>
                <span class="torso"><span class="emblem">N</span></span>
                <span class="head"><span class="band"></span></span>
              </div>
            </div>
            <span class="f-shadow"></span>
          </div>
        </div>
        <div data-effects></div>
      </div>
      <div class="arena-foot">
        <div class="arena-legend">
          <span class="dot ${demo ? 'yellow' : 'green'} pulse"></span>
          <span>${demo
            ? 'Modo demonstração — crie e divulgue links para entrar na arena real.'
            : `<b>@${escapeHtml(a.handle)}</b> lidera por ${formatNumber(gap)} desbloqueio${gap === 1 ? '' : 's'} ${weekLabel}.`}</span>
        </div>
        <div class="row gap-1">
          <span class="pill ${realBattle ? 'gold' : 'muted'}">${icon(realBattle ? 'trophy' : 'info', 12)} ${realBattle ? 'Disputa real' : 'Demonstração'}</span>
          <button class="btn btn-ghost" data-replay-bottom>${icon('refresh', 14)} Lutar novamente</button>
        </div>
      </div>
    </div>`;

  const scene = container.querySelector('[data-scene]');
  const fx = container.querySelector('[data-effects]');
  const fa = container.querySelector('[data-fighter="a"]');
  const fb = container.querySelector('[data-fighter="b"]');
  const barA = fa.querySelector('[data-hp-bar]');
  const barB = fb.querySelector('[data-hp-bar]');
  const txtA = fa.querySelector('[data-hp-text]');
  const txtB = fb.querySelector('[data-hp-text]');
  const roundEl = container.querySelector('[data-round]');
  const roundChipEl = container.querySelector('[data-round-chip]');
  const hitsEl = container.querySelector('[data-hits]');
  const soundBtn = container.querySelector('[data-sound]');
  const skipBtn = container.querySelector('[data-skip]');
  const replayBtns = [container.querySelector('[data-replay]'), container.querySelector('[data-replay-bottom]')];
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let soundOn = false;
  let hpA = 100;
  let hpB = 100;
  let round = 1;
  let hits = 0;
  let running = false;
  let finished = false;
  let autoTimer = null;
  let tickTimer = null;
  let nextBattleAt = 0;

  function setSoundUI() {
    soundBtn.classList.toggle('on', soundOn);
    soundBtn.innerHTML = icon(soundOn ? 'volume' : 'volumeX', 15);
    soundBtn.title = soundOn ? 'Desativar som' : 'Ativar som';
  }

  function updateHp() {
    const set = (el, txt, hp) => {
      const v = Math.max(0, Math.min(100, Math.round(hp)));
      el.style.width = `${v}%`;
      txt.textContent = `${v} HP`;
      const f = el.closest('.fighter');
      f.dataset.low = v <= 20 ? '2' : v <= 45 ? '1' : '0';
    };
    set(barA, txtA, hpA);
    set(barB, txtB, hpB);
  }

  function spawnDamage(side, dmg, crit) {
    const left = side === 'b' ? 63 : 37;
    const d = document.createElement('div');
    d.className = `dmg${crit ? ' crit' : ''}`;
    d.textContent = `-${dmg}`;
    d.style.left = `${left + (Math.random() * 8 - 4)}%`;
    d.style.top = `${30 + Math.random() * 16}%`;
    fx.appendChild(d);
    setTimeout(() => d.remove(), 1050);

    if (crit) {
      const c = document.createElement('div');
      c.className = 'crit-label';
      c.textContent = `CRÍTICO -${dmg}`;
      fx.appendChild(c);
      setTimeout(() => c.remove(), 900);
    }

    const s = document.createElement('div');
    s.className = 'spark';
    s.style.left = `${left}%`;
    s.style.top = `${38 + Math.random() * 10}%`;
    fx.appendChild(s);
    setTimeout(() => s.remove(), 500);
  }

  function hit(side, dmg = 10, crit = false) {
    const attacker = side === 'a' ? fa : fb;
    const defender = side === 'a' ? fb : fa;
    const targetSide = side === 'a' ? 'b' : 'a';
    hits++;
    hitsEl.textContent = String(hits);
    attacker.classList.remove('attack');
    defender.classList.remove('hurt');
    void attacker.offsetWidth;
    attacker.classList.add('attack');
    defender.classList.add('hurt');
    setTimeout(() => attacker.classList.remove('attack'), 440);
    setTimeout(() => defender.classList.remove('hurt'), 380);
    spawnDamage(targetSide, dmg, crit);
    if (soundOn) {
      const ac = getAudio();
      if (ac) sfxHit(crit)(ac);
    }
    updateHp();
  }

  function finishBattle() {
    if (finished) return;
    finished = true;
    running = false;
    hpB = 0;
    updateHp();
    fb.classList.add('down');
    fb.classList.remove('hurt', 'attack');
    fa.classList.remove('attack', 'hurt');
    skipBtn.disabled = true;

    if (soundOn) {
      const ac = getAudio();
      if (ac) sfxWin()(ac);
    }
    if (!reduced) confetti(26);

    const result = document.createElement('div');
    result.className = 'arena-result';
    result.innerHTML = `
      <div class="ar-kicker">VITÓRIA · ROUND ${round}</div>
      <h4><span>@${escapeHtml(a.handle)}</span> defende o topo</h4>
      <p>${demo
        ? 'Simulação concluída. Crie seu link e coloque seu personagem na arena.'
        : `Líder em ${weekLabel} com ${formatNumber(a.unlocks)} desbloqueios. ${hits} golpes no total.`}</p>
      <div class="ar-next" aria-live="polite">${icon('clock', 12)} Próxima batalha em <b data-countdown>${Math.round(autoDelay / 1000)}s</b></div>
      <div class="ar-actions">
        <button class="btn btn-gold" data-again>${icon('refresh', 14)} Lutar agora</button>
        <button class="btn btn-ghost" data-goto-rank>${icon('trophy', 14)} Ver ranking</button>
      </div>`;
    scene.appendChild(result);
    result.querySelector('[data-again]').addEventListener('click', () => startBattle());
    result.querySelector('[data-goto-rank]').addEventListener('click', () => {
      document.querySelector('.podium')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
    scheduleNextBattle();
  }

  function stopAuto() {
    if (autoTimer) { clearTimeout(autoTimer); autoTimer = null; }
    if (tickTimer) { clearInterval(tickTimer); tickTimer = null; }
    nextBattleAt = 0;
  }

  function scheduleNextBattle() {
    if (!alive) return;
    stopAuto();
    nextBattleAt = Date.now() + autoDelay;
    const label = scene.querySelector('[data-countdown]');
    const update = () => {
      const left = Math.max(0, nextBattleAt - Date.now());
      if (label) label.textContent = `${Math.ceil(left / 1000)}s`;
      if (left <= 0) {
        stopAuto();
        startBattle();
      }
    };
    update();
    tickTimer = setInterval(update, 250);
    autoTimer = setTimeout(() => {
      stopAuto();
      if (alive && !running) startBattle();
    }, autoDelay + 50);
  }

  function reset() {
    timers.forEach((t) => clearTimeout(t));
    timers.clear();
    hpA = 100;
    hpB = 100;
    round = 1;
    hits = 0;
    finished = false;
    if (roundEl) roundEl.textContent = '1';
    if (roundChipEl) roundChipEl.textContent = '1';
    if (hitsEl) hitsEl.textContent = '0';
    updateHp();
    fa.classList.remove('attack', 'hurt', 'down');
    fb.classList.remove('attack', 'hurt', 'down');
    skipBtn.disabled = false;
    scene.querySelector('.arena-result')?.remove();
    fx.innerHTML = '';
  }

  async function startBattle() {
    if (!alive) return;
    stopAuto();
    reset();
    running = true;

    const rand = (min, max) => Math.floor(min + Math.random() * (max - min + 1));
    await wait(450);
    let turn = 0;

    while (alive && running && hpB > 0 && turn < 24) {
      turn++;
      round = turn;
      if (roundEl) roundEl.textContent = String(round);
      if (roundChipEl) roundChipEl.textContent = String(round);

      const crit = turn % 4 === 0;
      const dmg = crit ? rand(21, 29) : rand(9, 16);
      hpB = Math.max(0, hpB - dmg);
      hit('a', dmg, crit);
      await wait(crit ? 900 : 720);
      if (!alive || hpB <= 0) break;

      if (turn % 3 === 0 || turn === 2) {
        const counter = rand(4, 9);
        hpA = Math.max(28, hpA - counter);
        hit('b', counter, false);
        await wait(620);
      }
    }

    if (!alive) return;
    hpB = 0;
    await wait(260);
    if (!alive) return;
    finishBattle();
  }

  soundBtn.addEventListener('click', () => {
    soundOn = !soundOn;
    if (soundOn) getAudio();
    setSoundUI();
  });
  skipBtn.addEventListener('click', () => {
    if (!running || finished) return;
    timers.forEach((t) => clearTimeout(t));
    timers.clear();
    round = Math.max(round, 7);
    hpA = Math.max(34, hpA);
    hits = Math.max(hits, 11);
    if (roundEl) roundEl.textContent = String(round);
    if (roundChipEl) roundChipEl.textContent = String(round);
    if (hitsEl) hitsEl.textContent = String(hits);
    finishBattle();
  });
  replayBtns.forEach((btn) => btn?.addEventListener('click', startBattle));
  setSoundUI();
  updateHp();

  const io = new IntersectionObserver((entries) => {
    if (entries.some((e) => e.isIntersecting) && !running && !finished) {
      startBattle();
      io.disconnect();
    }
  }, { threshold: 0.25 });
  io.observe(container);

  return {
    destroy() {
      alive = false;
      running = false;
      stopAuto();
      timers.forEach((t) => clearTimeout(t));
      timers.clear();
      io.disconnect();
    }
  };
}

export function weeklyStats(ranked = []) {
  return ranked.reduce((acc, u) => {
    acc.creators += 1;
    acc.views += Number(u.views) || 0;
    acc.unlocks += Number(u.unlocks) || 0;
    return acc;
  }, { creators: 0, views: 0, unlocks: 0 });
}
