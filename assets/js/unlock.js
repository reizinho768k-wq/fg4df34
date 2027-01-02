// ============================================================
// SubNess — página pública de desbloqueio (index3.html)
// ============================================================
import { db, ref, get, push, update, runTransaction } from "./firebase.js";
import { getSessionUid, hashPassword } from "./auth.js";
import {
  $, $$, icon, hydrateIcons, toast, escapeHtml, avatarHTML, formatNumber,
  dayKey, hostOf, sanitizeUrl, copyText, shareUrl, confetti, setLoading
} from "./ui.js";
import { actionMeta, actionLabel, actionSeconds } from "./actions.js";
import { mountAds, injectGlobalAds } from "./ads.js";
import { openSupportChat } from "./chat.js";

const root = $("#unlockRoot");
const shareTop = $("#shareTop");

let link = null;
let linkId = "";
let preview = false;
let gatePassed = false;
let unlocked = false;
let alreadyUnlocked = false;
let done = new Set();
let verifying = new Set();
let timers = new Map();
let lastAllDone = false;

boot();

async function boot() {
  hydrateIcons();
  bindDelegates();
  bindReport();

  const params = new URLSearchParams(location.search);
  linkId = String(params.get("id") || "").trim();
  if (!linkId) {
    renderError("Link inválido", "O endereço não trouxe um identificador de link. Confira se copiou a URL completa.");
    return;
  }

  try {
    const snap = await get(ref(db, `links/${linkId}`));
    if (!snap.exists()) {
      renderError("Link não encontrado", "Este link pode ter sido excluído, pausado ou o endereço está incompleto.");
      return;
    }
    link = { id: linkId, ...snap.val() };

    const sessionUid = getSessionUid();
    const wantsPreview = params.get("preview") === "1";
    preview = Boolean(wantsPreview && sessionUid && link.ownerUid === sessionUid);
    alreadyUnlocked = !preview && Boolean(localStorage.getItem(`subness.unlocked.${linkId}`));
    unlocked = alreadyUnlocked;
    gatePassed = preview || alreadyUnlocked || !link.accessHash;

    const saved = !preview && !alreadyUnlocked ? readProgress() : [];
    done = new Set(alreadyUnlocked ? (link.actions || []).map((_, i) => i) : saved);

    applyTheme();
    bindShare();
    mountAds({ preview });
    injectGlobalAds({ preview });
    if (!link.active && !preview) {
      renderPaused();
      return;
    }
    if (!gatePassed) {
      renderGate();
      return;
    }
    renderContent();
    trackView();
  } catch (err) {
    console.error("Falha ao carregar link:", err);
    renderError("Não foi possível carregar", "Verifique sua conexão e tente novamente em instantes.");
  }
}

/* ---------------- tema / efeitos ---------------- */
function applyTheme() {
  const bgUrl = sanitizeUrl(link.customBackground) || `assets/img/${/^fundo-[1-6]$/.test(link.background || "") ? link.background : "fundo-1"}.jpg`;
  const bg = $("#unlockBg");
  if (bg) bg.style.backgroundImage = `url('${bgUrl}')`;

  document.body.style.setProperty("--bg-blur", `${Math.max(0, Math.min(20, Number(link.blur) || 0))}px`);
  document.body.style.setProperty("--bg-overlay", String(Math.max(0, Math.min(95, Number(link.overlay) || 70)) / 100));
  document.body.style.setProperty("--accent", validColor(link.accent) || "#17b897");
  document.body.style.setProperty("--accent2", validColor(link.accent2) || "#ff7a59");
  document.body.dataset.mode = link.mode || "url";

  const title = link.title || "Conteúdo protegido";
  document.title = `${title} — SubNess`;
  const og = document.querySelector('meta[property="og:title"]');
  if (og) og.setAttribute("content", title);
  const ogDesc = document.querySelector('meta[property="og:description"]');
  if (ogDesc) ogDesc.setAttribute("content", link.description || "Complete as ações para desbloquear este conteúdo.");
  initEffects(link.effects || "none");
}

/* ---------------- denúncia (chat com a administração) ---------------- */
function bindReport() {
  const report = $("#reportLink");
  if (!report) return;
  report.setAttribute("href", "#");
  report.addEventListener("click", (e) => {
    e.preventDefault();
    const owner = link?.ownerHandle ? `@${link.ownerHandle}` : "@criador";
    openSupportChat({
      preset: {
        subject: "Denúncia de link",
        source: "denuncia",
        message: `Olá! Quero denunciar este link:\n\nLink: ${location.href}\nCriador: ${owner}\nMotivo: `
      }
    }).catch((err) => {
      console.error("Denúncia:", err);
      toast("Suporte indisponível", "Tente novamente em instantes.", "error");
    });
  });
}

function validColor(value) {
  return /^#[0-9a-f]{6}$/i.test(value || "") ? value : "";
}

function initEffects(type) {
  const fx = $("#unlockFx");
  if (!fx) return;
  fx.innerHTML = "";
  if (!type || type === "none") return;

  const count = type === "snow" ? 34 : type === "stars" ? 30 : 26;
  for (let i = 0; i < count; i++) {
    const p = document.createElement("span");
    p.className = `fx-p ${type}`;
    if (type === "stars") {
      p.style.left = `${Math.random() * 100}%`;
      p.style.top = `${Math.random() * 100}%`;
      p.style.animationDuration = `${2 + Math.random() * 4}s`;
      p.style.animationDelay = `${-Math.random() * 5}s`;
    } else {
      p.style.left = `${Math.random() * 100}%`;
      p.style.animationDuration = `${type === "snow" ? 11 : 9 + Math.random() * 9}s`;
      p.style.animationDelay = `${-Math.random() * 16}s`;
      p.style.setProperty("--dx", `${Math.random() * 120 - 60}px`);
      p.style.opacity = String(0.35 + Math.random() * 0.5);
      if (type === "petals") p.style.transform = `rotate(${Math.random() * 360}deg)`;
    }
    fx.appendChild(p);
  }
}

/* ---------------- compartilhar ---------------- */
function bindShare() {
  shareTop?.addEventListener("click", () => {
    shareUrl(location.href, link?.title || "Conteúdo SubNess");
  });
}

/* ---------------- telas ---------------- */
function renderError(title, message) {
  root.innerHTML = `
    <div class="unlock-screen">
      <article class="unlock-card empty-screen red">
        <div class="es-ic">${icon("alert", 28)}</div>
        <h2>${escapeHtml(title)}</h2>
        <p>${escapeHtml(message)}</p>
        <div class="es-actions">
          <a class="btn btn-primary" href="index.html">${icon("home", 16)} Ir para o SubNess</a>
          <button class="btn btn-ghost" data-reload>${icon("refresh", 16)} Tentar novamente</button>
        </div>
      </article>
    </div>`;
  $("[data-reload]")?.addEventListener("click", () => location.reload());
}

function renderPaused() {
  root.innerHTML = `
    <div class="unlock-screen">
      <article class="unlock-card empty-screen amber">
        <div class="es-ic">${icon("pause", 28)}</div>
        <h2>Link temporariamente pausado</h2>
        <p>O criador desativou este link por enquanto. Volte mais tarde ou fale com <b>@${escapeHtml(link.ownerHandle || "criador")}</b>.</p>
        <div class="es-actions">
          <a class="btn btn-ghost" href="index.html">${icon("home", 16)} Página inicial</a>
          <a class="btn btn-ghost" href="mailto:suporte@subness.app?subject=Link%20pausado">${icon("mail", 16)} Suporte</a>
        </div>
      </article>
    </div>`;
}

function renderGate() {
  root.innerHTML = `
    <div class="unlock-screen">
      ${previewRibbon()}
      <article class="unlock-card gate-card">
        <div class="gate-ic">${icon("key", 26)}</div>
        <h2>Código de acesso</h2>
        <p>Este conteúdo é protegido por <b>@${escapeHtml(link.ownerHandle || "criador")}</b>. Digite o código combinado para continuar.</p>
        <form class="gate-form" id="gateForm" novalidate>
          <div class="input-wrap">${icon("key", 17)}<input id="gateCode" type="text" maxlength="32" placeholder="Digite o código" autocomplete="off" autocapitalize="characters" required></div>
          <div class="gate-error" id="gateError"></div>
          <button class="btn btn-primary btn-block" id="gateBtn" type="submit">${icon("lock", 17)} Verificar código</button>
        </form>
        <div class="gate-note">${icon("shieldCheck", 11)} Protegido por código + verificação SubNess</div>
      </article>
      <div class="ul-footer-note">${icon("lock", 11)} Seus dados não são usados para spam.</div>
    </div>`;

  const form = $("#gateForm");
  const input = $("#gateCode");
  const error = $("#gateError");
  input?.focus();
  form?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const code = String(input.value || "").trim();
    error.classList.remove("show");
    if (!code) {
      error.textContent = "Digite o código de acesso.";
      error.classList.add("show");
      return;
    }
    const btn = $("#gateBtn");
    setLoading(btn, true, "Verificando...");
    try {
      const hash = await hashPassword(code, link.ownerUid || "");
      if (hash !== link.accessHash) {
        error.textContent = "Código incorreto. Confira com o criador e tente novamente.";
        error.classList.add("show");
        setLoading(btn, false);
        input.select();
        return;
      }
      gatePassed = true;
      renderContent();
      trackView();
      toast("Código correto", "Agora complete as ações para liberar o destino.", "success", 3000);
    } catch (err) {
      console.error(err);
      error.textContent = "Não foi possível verificar agora. Tente novamente.";
      error.classList.add("show");
      setLoading(btn, false);
    }
  });
}

function previewRibbon() {
  if (!preview) return "";
  return `<div class="preview-ribbon">${icon("monitor", 14)} <div><b>Modo prévia do criador.</b> Nenhuma visita ou desbloqueio será contabilizado.</div></div>`;
}

/* ---------------- conteúdo ---------------- */
function renderContent() {
  const actions = Array.isArray(link.actions) ? link.actions : [];
  const total = actions.length;
  const completed = done.size;
  const pct = total ? Math.round((completed / total) * 100) : 0;
  const allDone = total > 0 && completed >= total;

  const owner = {
    name: link.ownerName || "Criador SubNess",
    handle: link.ownerHandle || "criador",
    avatar: link.ownerAvatar || ""
  };

  root.innerHTML = `
    <div class="unlock-screen ux-screen">
      ${previewRibbon()}
      <header class="ux-head">
        <div class="ux-by">
          <span class="ux-by-avatar">${avatarHTML(owner, 26, "ring")}</span>
          <span>por <b>@${escapeHtml(owner.handle)}</b></span>
          <span class="ux-verified">${icon("checkCircle", 11)} verificado</span>
        </div>
        <h1 class="ux-title">${escapeHtml(link.title || "Conteúdo exclusivo")}</h1>
        <p class="ux-desc">${escapeHtml(link.description || "Complete as tarefas abaixo para liberar o link. Leva menos de um minuto.")}</p>
      </header>

      <article class="unlock-card ux-card ${preview ? "preview" : ""}">
        <div class="ux-progress">
          <div class="ux-progress-top">
            <span class="ux-progress-label">Progresso</span>
            <span class="ux-progress-count"><b id="actionProgressLabel">${completed}/${total}</b><i id="actionProgressPct">· ${pct}%</i></span>
          </div>
          <div class="ux-bar"><span id="actionProgressBar" style="width:${pct}%"></span></div>
        </div>

        <div class="ux-tasks" id="actionList">
          ${actions.length ? actions.map((action, i) => actionRow(action, i)).join("") : `<div class="notice warn">${icon("alert", 16)}<div>Este link ainda não tem ações configuradas. Peça ao criador para revisar.</div></div>`}
        </div>

        <button class="ux-btn ${allDone ? "is-ready" : ""}" id="unlockBtn" type="button" ${allDone ? "" : "disabled"}>
          ${allDone ? `${icon("unlock", 17)} <span>${escapeHtml(link.buttonLabel || "Desbloquear conteúdo")}</span>` : `${icon("lock", 16)} <span>Complete as tarefas (${completed}/${total})</span>`}
        </button>

        ${destinationCard(allDone)}
      </article>
      <div class="ul-footer-note">${icon("shieldCheck", 11)} Protegido pela SubNess · nenhum dado sensível é solicitado.</div>
    </div>`;

  if (!alreadyUnlocked) trackView();
  updateProgress(false);
  lastAllDone = allDone;
}

function actionRow(action, i) {
  const meta = actionMeta(action.type);
  const isDone = done.has(i);
  const seconds = actionSeconds(action);
  const label = actionLabel(action.type, action.label);
  return `
    <div class="ux-task ${isDone ? "done" : ""}" data-index="${i}" style="--ac:${meta.color}">
      <span class="ux-task-ic">${icon(meta.icon, 17)}</span>
      <div class="ux-task-info">
        <b>${escapeHtml(label)}</b>
        <small>${escapeHtml(meta.platform)} <i>·</i> ${seconds}s</small>
        <div class="ux-status"></div>
      </div>
      <button class="ux-task-btn" type="button" data-open="${i}" ${isDone ? "hidden" : ""} aria-label="Abrir ${escapeHtml(label)}">${icon("external", 13)} <span>Abrir</span></button>
      <span class="ux-task-check">${icon("check", 15)}</span>
    </div>`;
}

function destinationCard(allDone) {
  if (unlocked) {
    const dest = sanitizeUrl(link.destination) || link.destination || "";
    return `
      <div class="destination-card revealed" id="destinationCard">
        <div class="dc-revealed-head">
          <span class="dc-ok">${icon("unlock", 17)}</span>
          <div><b>Destino liberado</b><span>Aproveite! Você concluiu todas as etapas.</span></div>
        </div>
        <div class="dc-url">${icon("globe", 13)}<span>${escapeHtml(dest)}</span></div>
        <div class="dc-actions">
          <a class="btn btn-primary" href="${escapeHtml(safeHref(dest))}" target="_blank" rel="noopener noreferrer">${icon("external", 16)} ${escapeHtml(link.buttonLabel || "Abrir conteúdo")}</a>
          <button class="btn-icon" type="button" data-copy-dest title="Copiar link">${icon("copy", 16)}</button>
          <button class="btn-icon" type="button" data-share-dest title="Compartilhar">${icon("share", 16)}</button>
        </div>
      </div>`;
  }
  return `
    <div class="destination-card ${allDone ? "pulse" : ""}" id="destinationCard">
      <span class="dc-lock">${icon(allDone ? "unlock" : "lock", 15)}</span>
      <div class="dc-lock-text">
        <b>${allDone ? "Destino pronto" : "Destino bloqueado"}</b>
        <span>${allDone ? "Clique no botão acima para revelar o link." : "Complete as tarefas para revelar o link."}</span>
      </div>
    </div>`;
}

function safeHref(url) {
  return sanitizeUrl(url) || "#";
}

/* ---------------- progresso ---------------- */
function updateProgress(showToast = true) {
  const actions = Array.isArray(link.actions) ? link.actions : [];
  const total = actions.length;
  const completed = done.size;
  const pct = total ? Math.round((completed / total) * 100) : 0;
  const allDone = total > 0 && completed >= total;

  const bar = $("#actionProgressBar");
  if (bar) bar.style.width = `${pct}%`;
  const pctEl = $("#actionProgressPct");
  if (pctEl) pctEl.textContent = `· ${pct}%`;
  const label = $("#actionProgressLabel");
  if (label) label.textContent = `${completed}/${total}`;

  const btn = $("#unlockBtn");
  if (btn) {
    if (allDone) {
      btn.disabled = false;
      btn.classList.add("is-ready");
      btn.innerHTML = `${icon("unlock", 17)} <span>${escapeHtml(link.buttonLabel || "Desbloquear conteúdo")}</span>`;
      btn.onclick = unlockDestination;
    } else {
      btn.disabled = true;
      btn.classList.remove("is-ready");
      btn.innerHTML = `${icon("lock", 16)} <span>Complete as tarefas (${completed}/${total})</span>`;
      btn.onclick = null;
    }
  }

  const card = $("#destinationCard");
  if (card && !unlocked) {
    card.classList.toggle("pulse", allDone);
    const b = card.querySelector(".dc-lock-text b");
    const p = card.querySelector(".dc-lock-text span");
    const lock = card.querySelector(".dc-lock");
    if (b) b.textContent = allDone ? "Destino pronto" : "Destino bloqueado";
    if (p) p.textContent = allDone ? "Clique no botão acima para revelar o link." : "Complete as tarefas para revelar o link.";
    if (lock) lock.innerHTML = icon(allDone ? "unlock" : "lock", 15);
  }

  if (allDone && !lastAllDone && showToast) {
    toast("Ações concluídas!", "Agora clique em desbloquear para revelar o destino.", "success", 3800);
  }
  lastAllDone = allDone;
}

/* ---------------- ações ---------------- */
function startVerify(index) {
  const actions = Array.isArray(link.actions) ? link.actions : [];
  const action = actions[index];
  if (!action || done.has(index) || verifying.has(index)) return;

  const url = sanitizeUrl(action.url);
  if (!url) {
    toast("Ação sem link", "O criador precisa configurar esta ação. Avise pelo suporte.", "warn", 5000);
    return;
  }

  const row = document.querySelector(`.ux-task[data-index="${index}"]`);
  if (!row) return;
  const btn = row.querySelector(".ux-task-btn");
  const status = row.querySelector(".ux-status");
  const meta = actionMeta(action.type);
  const duration = link.security === false ? 2 : actionSeconds(action);

  try {
    window.open(url, "_blank", "noopener");
  } catch {
    toast("Não foi possível abrir", "O navegador bloqueou a nova aba. Permita pop-ups e tente novamente.", "warn", 5000);
    return;
  }

  verifying.add(index);
  row.classList.add("verifying");
  if (btn) btn.disabled = true;
  if (status) status.innerHTML = `${icon("external", 11)} Verificando ${escapeHtml(meta.platform)}…`;

  const started = Date.now();
  const timer = setInterval(() => {
    const elapsed = Date.now() - started;
    const left = Math.max(0, duration - elapsed / 1000);
    const progress = Math.min(100, Math.round((elapsed / (duration * 1000)) * 100));
    row.style.setProperty("--vp", `${progress}%`);
    if (btn) btn.innerHTML = `<span class="ua-spin"></span> ${left.toFixed(1)}s`;
    if (elapsed >= duration * 1000) {
      clearInterval(timer);
      timers.delete(index);
      completeAction(index);
    }
  }, 100);
  timers.set(index, timer);
}

function completeAction(index) {
  verifying.delete(index);
  done.add(index);
  saveProgress();

  const row = document.querySelector(`.ux-task[data-index="${index}"]`);
  if (row) {
    row.classList.remove("verifying");
    row.classList.add("done");
    row.style.removeProperty("--vp");
    const status = row.querySelector(".ux-status");
    if (status) status.innerHTML = `${icon("checkCircle", 11)} Concluído`;
    row.querySelector(".ux-task-btn")?.remove();
  }

  updateProgress(true);
}

function readProgress() {
  try {
    const raw = sessionStorage.getItem(`subness.done.${linkId}`);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr.filter((n) => Number.isInteger(n)) : [];
  } catch {
    return [];
  }
}

function saveProgress() {
  try {
    sessionStorage.setItem(`subness.done.${linkId}`, JSON.stringify([...done]));
  } catch { /* armazenamento indisponível */ }
}

/* ---------------- desbloquear / métricas ---------------- */
async function unlockDestination() {
  if (!unlocked) {
    const firstUnlock = !preview && !alreadyUnlocked;
    const btn = $("#unlockBtn");
    setLoading(btn, true, "Liberando...");

    if (firstUnlock) {
      const day = dayKey();
      const tasks = [
        bump(`links/${linkId}/unlocks`),
        bump(`links/${linkId}/daily/${day}/unlocks`)
      ];
      await Promise.allSettled(tasks);
      try {
        await push(ref(db, "events"), {
          type: "unlock",
          linkId,
          ownerUid: link.ownerUid || "",
          title: link.title || "",
          at: Date.now(),
          day
        });
      } catch (err) {
        console.warn("Evento de desbloqueio não registrado:", err);
      }
      link.unlocks = (Number(link.unlocks) || 0) + 1;
      try { localStorage.setItem(`subness.unlocked.${linkId}`, String(Date.now())); } catch { /* noop */ }
      alreadyUnlocked = true;
    }

    unlocked = true;
    if (preview) {
      toast("Prévia liberada", "O destino apareceu, mas nenhuma métrica foi registrada.", "info", 3800);
    } else if (firstUnlock) {
      toast("Conteúdo desbloqueado!", "O destino foi liberado. Bom proveito!", "success", 4200);
    }
    if (!preview) confetti(44);
    renderContent();
    setTimeout(() => $("#destinationCard")?.scrollIntoView({ behavior: "smooth", block: "center" }), 300);
  }
}

async function bump(path) {
  return runTransaction(ref(db, path), (current) => (Number(current) || 0) + 1);
}

let viewLock = false;
async function trackView() {
  if (preview || viewLock) return;
  viewLock = true;
  try {
    const key = `subness.view.${linkId}`;
    const last = Number(localStorage.getItem(key) || 0);
    if (Date.now() - last < 20 * 60 * 1000) {
      refreshStats();
      return;
    }
    localStorage.setItem(key, String(Date.now()));
    const day = dayKey();
    await Promise.allSettled([
      bump(`links/${linkId}/views`),
      bump(`links/${linkId}/daily/${day}/views`)
    ]);
    try {
      await push(ref(db, "events"), {
        type: "view",
        linkId,
        ownerUid: link.ownerUid || "",
        title: link.title || "",
        at: Date.now(),
        day
      });
    } catch (err) {
      console.warn("Evento de visita não registrado:", err);
    }
    link.views = (Number(link.views) || 0) + 1;
    refreshStats();
  } catch (err) {
    console.warn("Falha ao registrar visita:", err);
  } finally {
    viewLock = false;
  }
}

function refreshStats() {
  $$("[data-stat-views]").forEach((el) => { el.textContent = formatNumber(link.views); });
  $$("[data-stat-unlocks]").forEach((el) => { el.textContent = formatNumber(link.unlocks); });
}

/* ---------------- delegação global ---------------- */
function bindDelegates() {
  root.addEventListener("click", async (e) => {
    const open = e.target.closest("[data-open]");
    if (open) {
      startVerify(Number(open.dataset.open));
      return;
    }
    if (e.target.closest("[data-copy-dest]")) {
      await copyText(sanitizeUrl(link.destination) || link.destination || "");
      toast("Link copiado", "O destino está na área de transferência.", "success");
      return;
    }
    if (e.target.closest("[data-share-dest]")) {
      await shareUrl(sanitizeUrl(link.destination) || link.destination || "", link.title || "Conteúdo SubNess");
    }
  });
}
