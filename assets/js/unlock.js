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
  document.body.style.setProperty("--accent", validColor(link.accent) || "#2f80ff");
  document.body.style.setProperty("--accent2", validColor(link.accent2) || "#ff3d71");
  document.body.dataset.mode = link.mode || "url";

  const title = link.title || "Conteúdo protegido";
  document.title = `${title} — SubNess`;
  const og = document.querySelector('meta[property="og:title"]');
  if (og) og.setAttribute("content", title);
  const ogDesc = document.querySelector('meta[property="og:description"]');
  if (ogDesc) ogDesc.setAttribute("content", link.description || "Complete as ações para desbloquear este conteúdo.");
  const report = $("#reportLink");
  if (report) report.href = `mailto:suporte@subness.app?subject=${encodeURIComponent("Denúncia de link SubNess")}&body=${encodeURIComponent(`Link: ${location.href}\nCriador: @${link.ownerHandle || "criador"}`)}`;

  initEffects(link.effects || "none");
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

  root.innerHTML = `
    <div class="unlock-screen">
      ${previewRibbon()}
      <article class="unlock-card ${preview ? "preview" : ""}">
        ${creatorHead()}
        <span class="uc-kicker">
          <span class="dot ${allDone ? "" : "pulse"}"></span>
          ${allDone ? "TUDO PRONTO PARA LIBERAR" : (link.mode === "protected" ? "CÓDIGO VERIFICADO · FALTAM AS AÇÕES" : "DESBLOQUEIE O CONTEÚDO")}
        </span>
        <h1 class="uc-title">${escapeHtml(link.title || "Conteúdo exclusivo")}</h1>
        <p class="uc-desc">${escapeHtml(link.description || "Complete as ações abaixo para liberar o endereço final. Leva menos de um minuto.")}</p>

        <div class="uc-meta">
          <span class="pill ${link.mode === "protected" ? "gold" : link.mode === "anti" ? "purple" : "blue"}">${icon(link.mode === "protected" ? "key" : link.mode === "anti" ? "shieldCheck" : "globe", 12)} ${escapeHtml(modeLabel())}</span>
          ${link.security !== false ? `<span class="pill green">${icon("shieldCheck", 12)} Anti-burla ativo</span>` : `<span class="pill muted">${icon("info", 12)} Verificação simples</span>`}
          <span class="pill">${icon("layers", 12)} ${total} ação${total === 1 ? "" : "ões"}</span>
        </div>

        ${statsRow()}

        <div class="ua-progress">
          <div class="uap-top"><b>Progresso do desbloqueio</b><span><i id="actionProgressPct">${pct}%</i> · <i id="actionProgressLabel">${completed}/${total}</i></span></div>
          <div class="progress"><span id="actionProgressBar" style="width:${pct}%"></span></div>
        </div>

        <div class="ua-section-title">
          <h3>${icon("mousePointer", 14)} Ações necessárias</h3>
          <span>Abra e aguarde a verificação</span>
        </div>
        <div class="ua-list" id="actionList">
          ${actions.length ? actions.map((action, i) => actionRow(action, i)).join("") : `<div class="notice warn">${icon("alert", 16)}<div>Este link ainda não tem ações configuradas. Peça ao criador para revisar.</div></div>`}
        </div>

        <div class="ua-cta">
          <button class="btn ${allDone ? "btn-primary" : "btn-ghost"} btn-block btn-lg" id="unlockBtn" type="button" ${allDone ? "" : "disabled"}>
            ${allDone ? `${icon("lock", 18)} ${escapeHtml(link.buttonLabel || "Desbloquear conteúdo")}` : `${icon("clock", 18)} Complete as ações (${completed}/${total})`}
          </button>
          <div class="ua-hint">${icon("shieldCheck", 10)} ${allDone ? "Tudo concluído. Clique para revelar o destino." : "O destino só aparece depois de concluir todas as ações."}</div>
        </div>

        ${destinationCard(allDone)}
      </article>
      <div class="ul-footer-note">${icon("lock", 11)} Conexão verificada · nenhum dado sensível é solicitado.</div>
    </div>`;

  if (!alreadyUnlocked) trackView();
  updateProgress(false);
  lastAllDone = allDone;
}

function creatorHead() {
  const owner = {
    name: link.ownerName || "Criador SubNess",
    handle: link.ownerHandle || "criador",
    avatar: link.ownerAvatar || ""
  };
  return `
    <div class="uc-head">
      <div class="uc-avatar">${avatarHTML(owner, 44, "ring")}<span class="online-dot"></span></div>
      <div class="uc-info">
        <b>${escapeHtml(owner.name)}</b>
        <span>@${escapeHtml(owner.handle)} · criador SubNess</span>
        <div class="uc-badges">
          <span class="tag ${link.mode === "protected" ? "gold" : "blue"}">${escapeHtml(modeLabel())}</span>
          <span class="uc-verified">${icon("checkCircle", 10)} verificado</span>
        </div>
      </div>
    </div>`;
}

function modeLabel() {
  return link.mode === "protected" ? "Código + ações" : link.mode === "anti" ? "Anti-burla+" : "Link direto";
}

function statsRow() {
  return `
    <div class="uc-stats">
      <div class="uc-stat"><span class="us-ic">${icon("eye", 13)}</span><div><b data-stat-views>${formatNumber(link.views)}</b><span>visitas</span></div></div>
      <div class="uc-stat"><span class="us-ic">${icon("lock", 13)}</span><div><b data-stat-unlocks>${formatNumber(link.unlocks)}</b><span>desbloqueios</span></div></div>
      <div class="uc-stat"><span class="us-ic">${icon("layers", 13)}</span><div><b>${(link.actions || []).length}</b><span>ações</span></div></div>
    </div>`;
}

function actionRow(action, i) {
  const meta = actionMeta(action.type);
  const isDone = done.has(i);
  const seconds = actionSeconds(action);
  return `
    <div class="ua-item ${isDone ? "done" : ""}" data-index="${i}" style="--ac:${meta.color}">
      <span class="ua-ic">${icon(meta.icon, 18)}</span>
      <div class="ua-info">
        <b>${escapeHtml(actionLabel(action.type, action.label))}</b>
        <small>${icon("clock", 10)} ${seconds}s de verificação · ${escapeHtml(meta.platform)}</small>
        <div class="ua-status">${isDone ? `${icon("checkCircle", 11)} Concluído` : ""}</div>
      </div>
      <button class="ua-btn" type="button" data-open="${i}" ${isDone ? "hidden" : ""}>${icon("external", 13)} Abrir</button>
      <span class="ua-check">${icon("check", 14)}</span>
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
      <div class="dc-lock">${icon(allDone ? "unlock" : "lock", 19)}</div>
      <b>${allDone ? "Destino pronto para ser revelado" : "Destino bloqueado"}</b>
      <p>${allDone ? "Clique no botão acima para abrir o endereço final." : "Conclua as ações para revelar o endereço final."}</p>
      <div class="dc-mask">••••••••••••••••</div>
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
  if (pctEl) pctEl.textContent = `${pct}%`;
  const label = $("#actionProgressLabel");
  if (label) label.textContent = `${completed}/${total}`;

  const btn = $("#unlockBtn");
  if (btn) {
    if (allDone) {
      btn.disabled = false;
      btn.className = "btn btn-primary btn-block btn-lg";
      btn.innerHTML = `${icon("lock", 18)} ${escapeHtml(link.buttonLabel || "Desbloquear conteúdo")}`;
      btn.onclick = unlockDestination;
    } else {
      btn.disabled = true;
      btn.className = "btn btn-ghost btn-block btn-lg";
      btn.innerHTML = `${icon("clock", 18)} Complete as ações (${completed}/${total})`;
      btn.onclick = null;
    }
  }

  const card = $("#destinationCard");
  if (card && !unlocked) {
    card.classList.toggle("pulse", allDone);
    const b = card.querySelector("b");
    const p = card.querySelector("p");
    const lock = card.querySelector(".dc-lock");
    if (b) b.textContent = allDone ? "Destino pronto para ser revelado" : "Destino bloqueado";
    if (p) p.textContent = allDone ? "Clique no botão acima para abrir o endereço final." : "Conclua as ações para revelar o endereço final.";
    if (lock) lock.innerHTML = icon(allDone ? "unlock" : "lock", 19);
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

  const row = document.querySelector(`.ua-item[data-index="${index}"]`);
  if (!row) return;
  const btn = row.querySelector(".ua-btn");
  const status = row.querySelector(".ua-status");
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
  if (status) status.innerHTML = `${icon("external", 11)} Verificando ${escapeHtml(meta.platform)}...`;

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

  const row = document.querySelector(`.ua-item[data-index="${index}"]`);
  if (row) {
    row.classList.remove("verifying");
    row.classList.add("done");
    row.style.removeProperty("--vp");
    const status = row.querySelector(".ua-status");
    if (status) status.innerHTML = `${icon("checkCircle", 11)} Concluído`;
    row.querySelector(".ua-btn")?.remove();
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
