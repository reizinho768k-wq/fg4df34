// ============================================================
// SubNess — painel administrativo (adm24.html)
// ============================================================
import {
  db, ref, get, set, update, remove, push, onValue, query, orderByKey, limitToLast, firebaseConfig
} from "./firebase.js";
import {
  getAdminSession, setAdminSession, clearAdminSession,
  hashPassword, makeSalt, emailKey, validEmail, DEFAULT_ADMIN
} from "./auth.js";
import {
  $, $$, icon, hydrateIcons, toast, reportError, escapeHtml, avatarHTML, compact,
  formatNumber, pct, dayKey, lastDays, shortDay, timeAgo, formatDate, formatDateTime,
  planFor, copyText, absoluteLink, confirmDialog, setLoading, downloadFile, toCSV,
  sanitizeUrl, hostOf, initReveal
} from "./ui.js";
import { computeRanking, renderPodium, initArena, weekTotals, weeklyStats } from "./ranking.js";
import { bioHandleKey, normalizeHandle } from "./bio-shared.js";

const VIEWS = ["dashboard", "users", "links", "ranking", "activity", "chats", "settings"];
const CRUMBS = {
  dashboard: "Visão geral",
  users: "Usuários",
  links: "Links",
  ranking: "Ranking & Arena",
  activity: "Atividade",
  chats: "Suporte & denúncias",
  settings: "Configurações"
};
const DEFAULT_LANDING = {
  useRealStats: false,
  marketing: { creators: "899K+", followers: "521M+", uptime: "99.9%" }
};
const MODE_LABEL = { url: "Link direto", anti: "Anti-burla+", protected: "Protegido" };

const state = {
  admin: null,
  config: null,
  view: "dashboard",
  users: [],
  links: [],
  events: [],
  chats: [],
  landing: { ...DEFAULT_LANDING, marketing: { ...DEFAULT_LANDING.marketing } },
  activeChat: "",
  chatMessages: [],
  chatFilter: "all",
  chatMsgUnsub: null,
  chatSending: false,
  landingDirty: false,
  loaded: { users: false, links: false, events: false, chats: false },
  ready: false,
  panelReady: false,
  dataStarted: false,
  shellBound: false,
  userQuery: "",
  userFilter: "all",
  linkQuery: "",
  linkFilter: "all",
  eventQuery: "",
  eventFilter: "all",
  rankingDays: 7,
  arena: null,
  unsubs: [],
  lastSync: 0
};

const el = {
  gate: $("#adminGate"),
  shell: $("#adminShell"),
  gateForm: $("#adminLoginForm"),
  email: $("#adminEmail"),
  password: $("#adminPassword"),
  loginBtn: $("#adminLoginBtn"),
  loginLabel: $("#adminLoginLabel"),
  error: $("#adminError"),
  defaultCreds: $("#defaultCreds"),
  appView: $("#appView"),
  sidebar: $("#sidebar"),
  overlay: $("#sbOverlay")
};

boot();

/* ============================================================
   BOOT / LOGIN
   ============================================================ */
async function boot() {
  hydrateIcons();
  bindGate();
  setGateBusy(true, "Verificando acesso...");

  try {
    state.config = await ensureAdminConfig();
    renderGateDefaults();

    const session = getAdminSession();
    const sameAdmin = session?.email && state.config?.email &&
      String(session.email).toLowerCase() === String(state.config.email).toLowerCase();

    if (sameAdmin) {
      enterPanel(session);
    } else {
      clearAdminSession();
      showGate();
    }
  } catch (err) {
    console.error("Admin boot:", err);
    showGateError("Não foi possível conectar ao banco de dados. Confira a conexão e as regras do Firebase.");
    renderGateDefaults();
  } finally {
    setGateBusy(false);
  }
}

async function ensureAdminConfig() {
  const snap = await get(ref(db, "config/admin"));
  if (snap.exists()) return snap.val();

  const salt = makeSalt();
  const passHash = await hashPassword(DEFAULT_ADMIN.password, salt);
  const cfg = {
    email: DEFAULT_ADMIN.email,
    name: DEFAULT_ADMIN.name,
    salt,
    passHash,
    isDefault: true,
    createdAt: Date.now(),
    updatedAt: Date.now()
  };
  await set(ref(db, "config/admin"), cfg);
  return cfg;
}

function bindGate() {
  el.gateForm?.addEventListener("submit", (e) => {
    e.preventDefault();
    attemptLogin();
  });

  $("#toggleAdminPass")?.addEventListener("click", () => {
    const show = el.password.type === "password";
    el.password.type = show ? "text" : "password";
    const btn = $("#toggleAdminPass");
    if (btn) {
      btn.innerHTML = icon(show ? "eyeOff" : "eye", 16);
      btn.title = show ? "Ocultar senha" : "Mostrar senha";
      btn.setAttribute("aria-label", btn.title);
    }
  });

  $("#fillDefault")?.addEventListener("click", () => {
    if (el.email) el.email.value = DEFAULT_ADMIN.email;
    if (el.password) el.password.value = DEFAULT_ADMIN.password;
    attemptLogin();
  });

  el.email?.addEventListener("input", clearGateError);
  el.password?.addEventListener("input", clearGateError);
}

function setGateBusy(busy, label = "Entrar no painel") {
  if (!el.loginBtn) return;
  el.loginBtn.disabled = Boolean(busy);
  if (el.loginLabel) el.loginLabel.textContent = busy ? label : "Entrar no painel";
}

function showGateError(message) {
  if (!el.error) return;
  el.error.textContent = message;
  el.error.classList.add("show");
}

function clearGateError() {
  el.error?.classList.remove("show");
}

function renderGateDefaults() {
  const cfg = state.config;
  if (!cfg) return;
  const isDefault = Boolean(cfg.isDefault);
  if (el.defaultCreds) el.defaultCreds.hidden = !isDefault;
  const email = $("#defaultEmail");
  const pass = $("#defaultPassword");
  if (email) email.textContent = DEFAULT_ADMIN.email;
  if (pass) pass.textContent = DEFAULT_ADMIN.password;
  if (el.email && !el.email.value && !isDefault) el.email.value = cfg.email || "";
}

async function attemptLogin() {
  clearGateError();
  const email = String(el.email?.value || "").trim().toLowerCase();
  const password = String(el.password?.value || "");

  if (!email || !password) {
    showGateError("Preencha o e-mail e a senha de administrador.");
    return;
  }
  if (!validEmail(email)) {
    showGateError("Digite um e-mail válido.");
    return;
  }

  setGateBusy(true, "Verificando...");
  try {
    const snap = await get(ref(db, "config/admin"));
    state.config = snap.exists() ? snap.val() : await ensureAdminConfig();

    const emailOk = String(state.config.email || "").toLowerCase() === email;
    const hash = await hashPassword(password, state.config.salt || "");

    if (!emailOk || hash !== state.config.passHash) {
      showGateError("E-mail ou senha de administrador incorretos.");
      return;
    }

    setAdminSession({ email: state.config.email, name: state.config.name });
    enterPanel(getAdminSession());
    toast("Bem-vindo, admin", "Acesso liberado ao painel administrativo.", "success", 3000);
  } catch (err) {
    console.error("Admin login:", err);
    showGateError("Falha ao verificar o acesso. Tente novamente em instantes.");
  } finally {
    setGateBusy(false);
  }
}

function enterPanel(session) {
  state.admin = session;
  state.panelReady = true;
  el.gate.hidden = true;
  el.shell.hidden = false;
  document.body.style.overflow = "";

  renderAdminIdentity();
  bindShell();
  startData();

  const initial = location.hash.replace("#", "");
  navigate(VIEWS.includes(initial) ? initial : "dashboard", false);
}

function showGate() {
  state.panelReady = false;
  state.ready = false;
  el.shell.hidden = true;
  el.gate.hidden = false;
  stopData();
  state.users = [];
  state.links = [];
  state.events = [];
  if (location.hash) history.replaceState(null, "", location.pathname + location.search);
  if (el.password) el.password.value = "";
  if (el.email) el.email.value = state.config?.email || "";
  if (el.password) el.password.type = "password";
  clearGateError();
  setGateBusy(false);
}

async function adminLogout() {
  const ok = await confirmDialog({
    title: "Sair do painel admin?",
    message: "A sessão administrativa desta aba será encerrada. Você precisará das credenciais para entrar de novo.",
    confirmText: "Sair",
    cancelText: "Continuar aqui",
    danger: true
  });
  if (!ok) return;
  clearAdminSession();
  showGate();
  toast("Sessão encerrada", "Acesso administrativo bloqueado nesta aba.", "info", 2600);
}

function renderAdminIdentity() {
  const name = state.config?.name || "Administrador";
  const email = state.config?.email || "admin@subness.com";

  const sb = $("#sbAdmin");
  if (sb) {
    sb.innerHTML = `
      ${avatarHTML({ name, email }, 34, "gold")}
      <div class="grow" style="min-width:0">
        <div class="su-name truncate">${escapeHtml(name)}</div>
        <div class="su-handle truncate">${escapeHtml(email)}</div>
      </div>
      <button class="su-btn" data-admin-logout title="Sair" aria-label="Sair">${icon("logout", 14)}</button>`;
  }

  const top = $("#adminAvatar");
  if (top) {
    top.innerHTML = avatarHTML({ name, email }, 32, "gold");
    top.title = `${name} · ${email}`;
  }
}

/* ============================================================
   DADOS EM TEMPO REAL
   ============================================================ */
function startData() {
  if (state.dataStarted) return;
  state.dataStarted = true;

  state.unsubs.push(onValue(ref(db, "users"), (snap) => {
    state.users = toArray(snap.val());
    state.loaded.users = true;
    onSnapshot();
  }, (err) => reportError("Falha ao ouvir usuários", err)));

  state.unsubs.push(onValue(ref(db, "links"), (snap) => {
    state.links = toArray(snap.val());
    state.loaded.links = true;
    onSnapshot();
  }, (err) => reportError("Falha ao ouvir links", err)));

  state.unsubs.push(onValue(
    query(ref(db, "events"), orderByKey(), limitToLast(300)),
    (snap) => {
      state.events = toArray(snap.val()).sort((a, b) => (Number(b.at) || 0) - (Number(a.at) || 0));
      state.loaded.events = true;
      onSnapshot();
    },
    (err) => reportError("Falha ao ouvir eventos", err)
  ));

  state.unsubs.push(onValue(ref(db, "chats"), (snap) => {
    state.chats = toArray(snap.val())
      .map(({ messages, ...meta }) => meta)
      .sort((a, b) => (Number(b.updatedAt) || Number(b.createdAt) || 0) - (Number(a.updatedAt) || Number(a.createdAt) || 0));
    state.loaded.chats = true;
    if (state.activeChat && !state.chats.some((c) => c.id === state.activeChat)) closeAdminChat();
    onSnapshot();
  }, (err) => reportError("Falha ao ouvir conversas", err)));

  state.unsubs.push(onValue(ref(db, "config/landing"), (snap) => {
    state.landing = normalizeLandingConfig(snap.val());
    refreshLandingCard();
  }, (err) => console.warn("Config landing:", err)));
}

function stopData() {
  state.unsubs.forEach((fn) => { try { fn(); } catch { /* noop */ } });
  state.unsubs = [];
  closeAdminChat();
  state.dataStarted = false;
  state.loaded = { users: false, links: false, events: false, chats: false };
}

function normalizeLandingConfig(raw) {
  const cfg = raw && typeof raw === "object" ? raw : {};
  const mk = cfg.marketing && typeof cfg.marketing === "object" ? cfg.marketing : {};
  return {
    useRealStats: Boolean(cfg.useRealStats),
    marketing: {
      creators: String(mk.creators || DEFAULT_LANDING.marketing.creators).slice(0, 16),
      followers: String(mk.followers || DEFAULT_LANDING.marketing.followers).slice(0, 16),
      uptime: String(mk.uptime || DEFAULT_LANDING.marketing.uptime).slice(0, 16)
    }
  };
}

function toArray(value) {
  if (!value || typeof value !== "object") return [];
  return Object.entries(value)
    .filter(([, v]) => v && typeof v === "object")
    .map(([id, v]) => ({ id, ...v }));
}

function allLoaded() {
  return state.loaded.users && state.loaded.links && state.loaded.events && state.loaded.chats;
}

function onSnapshot() {
  updateSidebarCounts();
  if (!state.panelReady) return;

  if (!state.ready) {
    if (!allLoaded()) return;
    state.ready = true;
    renderView();
    return;
  }

  if (state.view === "dashboard") {
    renderView(false);
  } else if (state.view === "activity") {
    const summary = $("#activitySummary");
    if (summary) summary.innerHTML = activitySummaryHTML();
    refreshEventFeed();
  } else if (state.view === "chats") {
    refreshChatLive();
  } else if (state.view === "settings") {
    refreshLandingCard();
  }
}

function updateSidebarCounts() {
  const creators = state.users.filter((u) => u.role !== "admin").length;
  const userCount = $("#sbUserCount");
  const linkCount = $("#sbLinkCount");
  if (userCount) userCount.textContent = String(creators);
  if (linkCount) linkCount.textContent = String(state.links.length);
  const chatCount = $("#sbChatCount");
  if (chatCount) {
    const pending = state.chats.filter((c) => c.unreadAdmin || c.needsAdmin).length;
    chatCount.textContent = String(pending);
    chatCount.hidden = pending === 0;
  }

  state.lastSync = Date.now();
  const health = $("#sbHealthText");
  if (health) health.textContent = `${state.users.length} conta${state.users.length === 1 ? "" : "s"} · ${state.links.length} link${state.links.length === 1 ? "" : "s"}`;

  updateActivityDot();
}

function updateActivityDot() {
  const dot = $("#activityDot");
  if (!dot) return;
  dot.hidden = state.view === "activity" || state.events.length === 0;
}

async function refreshData(showToast = true) {
  const btn = $("#refreshBtn");
  setLoading(btn, true, "Atualizando...");
  try {
    const [uSnap, lSnap, eSnap, cSnap, lcSnap] = await Promise.all([
      get(ref(db, "users")),
      get(ref(db, "links")),
      get(query(ref(db, "events"), orderByKey(), limitToLast(300))),
      get(ref(db, "chats")),
      get(ref(db, "config/landing"))
    ]);
    state.users = toArray(uSnap.val());
    state.links = toArray(lSnap.val());
    state.events = toArray(eSnap.val()).sort((a, b) => (Number(b.at) || 0) - (Number(a.at) || 0));
    state.chats = toArray(cSnap.val())
      .map(({ messages, ...meta }) => meta)
      .sort((a, b) => (Number(b.updatedAt) || Number(b.createdAt) || 0) - (Number(a.updatedAt) || Number(a.createdAt) || 0));
    state.landing = normalizeLandingConfig(lcSnap.val());
    if (state.activeChat && !state.chats.some((c) => c.id === state.activeChat)) closeAdminChat();
    state.loaded = { users: true, links: true, events: true, chats: true };
    state.ready = true;
    updateSidebarCounts();

    if (state.view === "ranking") renderRanking();
    else renderView(false);

    if (showToast) {
      toast("Dados sincronizados", `${state.users.length} contas, ${state.links.length} links e ${state.events.length} eventos carregados.`, "success", 3200);
    }
  } catch (err) {
    reportError("Não foi possível atualizar os dados", err);
  } finally {
    setLoading(btn, false);
  }
}

/* ============================================================
   NAVEGAÇÃO / EVENTOS GLOBAIS
   ============================================================ */
function bindShell() {
  if (state.shellBound) return;
  state.shellBound = true;

  $("#sbToggle")?.addEventListener("click", () => toggleSidebar(true));
  el.overlay?.addEventListener("click", () => toggleSidebar(false));
  $("#refreshBtn")?.addEventListener("click", () => refreshData(true));
  $("#exportTop")?.addEventListener("click", exportBackup);
  $("#adminLogout")?.addEventListener("click", adminLogout);
  $("#adminAvatar")?.addEventListener("click", () => navigate("settings"));

  document.addEventListener("click", onDocumentClick);
  document.addEventListener("input", onDocumentInput);
  document.addEventListener("change", onDocumentChange);
  document.addEventListener("submit", onDocumentSubmit);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") toggleSidebar(false);
    if (e.key === "Enter" && !e.shiftKey && e.target?.id === "adminChatInput") {
      e.preventDefault();
      sendAdminReply();
    }
  });
  window.addEventListener("hashchange", () => {
    if (!state.panelReady) return;
    const v = location.hash.replace("#", "");
    if (VIEWS.includes(v) && v !== state.view) navigate(v, false);
  });
}

function toggleSidebar(open) {
  el.sidebar?.classList.toggle("open", open);
  el.overlay?.classList.toggle("open", open);
}

function navigate(view, push = true) {
  if (!VIEWS.includes(view)) view = "dashboard";
  if (state.arena) { state.arena.destroy(); state.arena = null; }
  state.view = view;

  if (push && location.hash !== `#${view}`) history.replaceState(null, "", `#${view}`);
  $$(".sb-item[data-view]").forEach((b) => b.classList.toggle("active", b.dataset.view === view));
  const crumb = $("#crumb");
  if (crumb) crumb.textContent = CRUMBS[view] || "Painel";
  toggleSidebar(false);
  updateActivityDot();

  if (!state.ready) {
    renderLoading();
  } else {
    renderView();
  }
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function renderLoading() {
  el.appView.innerHTML = `
    <div class="view-head">
      <div>
        <div class="skeleton" style="width:290px;height:32px;border-radius:8px"></div>
        <div class="skeleton" style="width:430px;height:13px;border-radius:6px;margin-top:10px"></div>
      </div>
    </div>
    <div class="stat-grid">
      <div class="skeleton" style="height:116px;border-radius:16px"></div>
      <div class="skeleton" style="height:116px;border-radius:16px"></div>
      <div class="skeleton" style="height:116px;border-radius:16px"></div>
      <div class="skeleton" style="height:116px;border-radius:16px"></div>
    </div>
    <div class="grid-2 mt-3">
      <div class="skeleton" style="height:300px;border-radius:16px"></div>
      <div class="skeleton" style="height:300px;border-radius:16px"></div>
    </div>`;
}

function renderView(animate = true) {
  if (!state.ready) { renderLoading(); return; }
  const root = el.appView;

  switch (state.view) {
    case "users":
      root.innerHTML = viewUsers();
      break;
    case "links":
      root.innerHTML = viewLinks();
      break;
    case "ranking":
      renderRanking();
      return;
    case "activity":
      root.innerHTML = viewActivity();
      break;
    case "chats":
      root.innerHTML = viewChats();
      bindChats();
      break;
    case "settings":
      root.innerHTML = viewSettings();
      bindSettings();
      break;
    default:
      root.innerHTML = viewDashboard();
      break;
  }

  hydrateIcons(root);
  initReveal(root);

  if (animate) {
    root.classList.remove("view-fade");
    void root.offsetWidth;
    root.classList.add("view-fade");
  }
}

async function onDocumentClick(e) {
  const nav = e.target.closest("[data-view]");
  if (nav && !nav.closest("#adminGate")) {
    navigate(nav.dataset.view);
    return;
  }

  const goto = e.target.closest("[data-goto]");
  if (goto) {
    navigate(goto.dataset.goto);
    return;
  }

  if (e.target.closest("[data-admin-logout]")) { adminLogout(); return; }
  if (e.target.closest("[data-refresh-admin]")) { refreshData(true); return; }
  if (e.target.closest("[data-backup]")) { exportBackup(); return; }
  if (e.target.closest("[data-export-users]")) { exportUsersCSV(); return; }
  if (e.target.closest("[data-export-links]")) { exportLinksCSV(); return; }
  if (e.target.closest("[data-export-events]")) { exportEventsCSV(); return; }
  if (e.target.closest("[data-clear-events]")) { clearEvents(); return; }

  const clearUserFilter = e.target.closest("[data-clear-user-filter]");
  if (clearUserFilter) {
    state.userQuery = "";
    state.userFilter = "all";
    renderView(false);
    return;
  }
  const clearLinkFilter = e.target.closest("[data-clear-link-filter]");
  if (clearLinkFilter) {
    state.linkQuery = "";
    state.linkFilter = "all";
    renderView(false);
    return;
  }

  const userFilter = e.target.closest("[data-user-filter]");
  if (userFilter) {
    state.userFilter = userFilter.dataset.userFilter;
    $$("[data-user-filter]").forEach((b) => b.classList.toggle("active", b === userFilter));
    refreshUsersTable();
    return;
  }
  const linkFilter = e.target.closest("[data-link-filter]");
  if (linkFilter) {
    state.linkFilter = linkFilter.dataset.linkFilter;
    $$("[data-link-filter]").forEach((b) => b.classList.toggle("active", b === linkFilter));
    refreshLinksTable();
    return;
  }
  const eventFilter = e.target.closest("[data-event-filter]");
  if (eventFilter) {
    state.eventFilter = eventFilter.dataset.eventFilter;
    $$("[data-event-filter]").forEach((b) => b.classList.toggle("active", b === eventFilter));
    refreshEventFeed();
    return;
  }

  const rankDays = e.target.closest("[data-rank-days]");
  if (rankDays) {
    state.rankingDays = Number(rankDays.dataset.rankDays) === 30 ? 30 : 7;
    renderRanking();
    return;
  }
  if (e.target.closest("[data-rank-refresh]")) { renderRanking(); return; }

  const userLinks = e.target.closest("[data-user-links]");
  if (userLinks) {
    const u = state.users.find((x) => x.uid === userLinks.dataset.userLinks);
    state.linkQuery = u?.handle || u?.name || userLinks.dataset.userLinks || "";
    state.linkFilter = "all";
    navigate("links");
    return;
  }

  const userBlock = e.target.closest("[data-user-block]");
  if (userBlock) {
    const u = state.users.find((x) => x.uid === userBlock.dataset.userBlock);
    if (u) await toggleUserBlock(u);
    return;
  }
  const userDel = e.target.closest("[data-user-del]");
  if (userDel) {
    const u = state.users.find((x) => x.uid === userDel.dataset.userDel);
    if (u) await deleteUser(u);
    return;
  }

  const linkOpen = e.target.closest("[data-link-open]");
  if (linkOpen) {
    window.open(absoluteLink(linkOpen.dataset.linkOpen), "_blank", "noopener");
    return;
  }
  const linkCopy = e.target.closest("[data-link-copy]");
  if (linkCopy) {
    await copyText(absoluteLink(linkCopy.dataset.linkCopy));
    toast("Link copiado", "O endereço público está na área de transferência.", "success", 2400);
    return;
  }
  const linkToggle = e.target.closest("[data-link-toggle]");
  if (linkToggle) {
    const l = state.links.find((x) => x.id === linkToggle.dataset.linkToggle);
    if (l) await toggleLinkActive(l);
    return;
  }
  const linkDel = e.target.closest("[data-link-del]");
  if (linkDel) {
    const l = state.links.find((x) => x.id === linkDel.dataset.linkDel);
    if (l) await deleteLink(l);
    return;
  }

  const saveLanding = e.target.closest("[data-save-landing]");
  if (saveLanding) {
    saveLandingStats(saveLanding);
    return;
  }

  const chatOpen = e.target.closest("[data-chat-open]");
  if (chatOpen) {
    openAdminChat(chatOpen.dataset.chatOpen);
    return;
  }
  if (e.target.closest("[data-chat-back]")) {
    closeAdminChat();
    return;
  }
  const chatFilter = e.target.closest("[data-chat-filter]");
  if (chatFilter) {
    state.chatFilter = chatFilter.dataset.chatFilter;
    renderView(false);
  }
}

function onDocumentInput(e) {
  const t = e.target;
  if (t.id === "userSearch") {
    state.userQuery = t.value;
    refreshUsersTable();
  } else if (t.id === "linkSearch") {
    state.linkQuery = t.value;
    refreshLinksTable();
  } else if (t.id === "eventSearch") {
    state.eventQuery = t.value;
    refreshEventFeed();
  } else if (t.id === "adminChatInput") {
    t.style.height = "auto";
    t.style.height = `${Math.min(140, Math.max(44, t.scrollHeight))}px`;
  } else if (t.id === "landingCreators" || t.id === "landingFollowers" || t.id === "landingUptime") {
    state.landingDirty = true;
    updateLandingPreview();
  }
}

function onDocumentChange(e) {
  if (e.target?.id === "landingUseReal") {
    state.landingDirty = true;
    updateLandingPreview();
  }
}

function onDocumentSubmit(e) {
  if (e.target?.id === "adminChatForm") {
    e.preventDefault();
    sendAdminReply();
  }
}

/* ============================================================
   AGREGAÇÕES
   ============================================================ */
function linkTotals(links = state.links) {
  return links.reduce((acc, l) => {
    acc.views += Number(l.views) || 0;
    acc.unlocks += Number(l.unlocks) || 0;
    return acc;
  }, { views: 0, unlocks: 0 });
}

function aggregates() {
  const map = new Map();
  state.users.forEach((u) => map.set(u.uid, { links: 0, views: 0, unlocks: 0 }));
  state.links.forEach((l) => {
    const a = map.get(l.ownerUid) || { links: 0, views: 0, unlocks: 0 };
    a.links += 1;
    a.views += Number(l.views) || 0;
    a.unlocks += Number(l.unlocks) || 0;
    map.set(l.ownerUid, a);
  });
  return map;
}

function userByUid(uid) {
  return state.users.find((u) => u.uid === uid) || null;
}

function ownerLabel(uid) {
  const u = userByUid(uid);
  if (u) return `@${u.handle || u.name || "criador"}`;
  return uid ? "criador removido" : "—";
}

function linkBackground(l) {
  if (l.customBackground) {
    const url = sanitizeUrl(l.customBackground);
    if (url) return url;
  }
  const bg = /^fundo-[1-6]$/.test(l.background || "") ? l.background : "fundo-1";
  return `assets/img/${bg}.jpg`;
}

function planTag(totalUnlocks) {
  const plan = planFor(totalUnlocks);
  return `<span class="tag" style="color:${plan.color};border:1px solid ${plan.color}44;background:${plan.color}12">${escapeHtml(plan.name)}</span>`;
}

/* ============================================================
   VISÃO GERAL
   ============================================================ */
function viewDashboard() {
  const creators = state.users.filter((u) => u.role !== "admin");
  const activeLinks = state.links.filter((l) => l.active !== false);
  const totals = linkTotals();
  const week = weekTotals(state.links, 7);
  const conv = pct(totals.unlocks, totals.views);
  const weekAgo = Date.now() - 7 * 86400000;
  const newUsers = creators.filter((u) => (Number(u.createdAt) || 0) >= weekAgo).length;
  const today = dayKey();
  const todayTotals = state.links.reduce((acc, l) => {
    const d = l.daily?.[today] || {};
    acc.views += Number(d.views) || 0;
    acc.unlocks += Number(d.unlocks) || 0;
    return acc;
  }, { views: 0, unlocks: 0 });
  const ranked = computeRanking(state.users, state.links, 7);
  const topCreators = ranked.slice(0, 5);
  const recent = state.events.slice(0, 6);

  const cards = [
    {
      c: "c-blue", ic: "users", label: "Criadores",
      val: formatNumber(creators.length),
      chip: `+${formatNumber(newUsers)} em 7 dias`,
      foot: `${state.users.length} conta${state.users.length === 1 ? "" : "s"} no total`
    },
    {
      c: "c-gold", ic: "link2", label: "Links ativos",
      val: formatNumber(activeLinks.length),
      chip: `${state.links.length} no total`,
      neutral: true,
      foot: `${state.links.length - activeLinks.length} link(s) pausado(s)`
    },
    {
      c: "c-pink", ic: "eye", label: "Visitas totais",
      val: formatNumber(totals.views),
      chip: `+${formatNumber(week.views)} na semana`,
      foot: `${formatNumber(todayTotals.views)} visita(s) hoje`
    },
    {
      c: "c-green", ic: "lock", label: "Desbloqueios",
      val: formatNumber(totals.unlocks),
      chip: `+${formatNumber(week.unlocks)} na semana`,
      foot: `Conversão de ${conv}%`
    }
  ];

  return `
    <div class="view-head">
      <div>
        <span class="eyebrow">${icon("shieldCheck", 12)} Central de controle</span>
        <h1>Visão geral da plataforma</h1>
        <p class="view-sub">Todos os criadores, links, visitas e desbloqueios do SubNess em um só lugar. Os dados são atualizados em tempo real.</p>
      </div>
      <div class="view-actions">
        <button class="btn btn-ghost btn-sm" data-refresh-admin>${icon("refresh", 14)} Atualizar</button>
        <button class="btn btn-primary btn-sm" data-backup>${icon("download", 14)} Backup completo</button>
      </div>
    </div>

    <div class="stat-grid">
      ${cards.map((c) => `
        <div class="stat-card ${c.c}">
          <div class="sc-top">
            <span class="sc-ic">${icon(c.ic, 17)}</span>
            <span class="sc-chip ${c.neutral ? "neutral" : ""}">${c.neutral ? "" : icon("arrowUpRight", 10)} ${c.chip}</span>
          </div>
          <strong>${c.val}</strong>
          <span class="sc-label">${c.label}</span>
          <div class="sc-foot">${c.foot}</div>
        </div>`).join("")}
    </div>

    <div class="grid-2 mt-3">
      <section class="panel-box chart-panel">
        <div class="pb-head">
          <div><h3>${icon("chart", 15)} Movimento da plataforma</h3><p>Visitas e desbloqueios dos últimos 7 dias</p></div>
          <span class="pill blue">${icon("activity", 11)} 7 dias</span>
        </div>
        <div class="chart-legend" style="margin-bottom:6px">
          <span><i></i> Visitas</span>
          <span><i></i> Desbloqueios</span>
        </div>
        ${renderChart()}
      </section>

      <section class="panel-box">
        <div class="pb-head">
          <div><h3>${icon("activity", 15)} Pulso de hoje</h3><p>Resumo rápido do dia</p></div>
          <span class="pill green"><span class="dot green pulse"></span> ao vivo</span>
        </div>
        <div class="health-grid">
          <div class="health-cell blue"><span>Visitas hoje</span><b>${formatNumber(todayTotals.views)}</b><small>${formatNumber(week.views)} nos 7 dias</small></div>
          <div class="health-cell green"><span>Unlocks hoje</span><b>${formatNumber(todayTotals.unlocks)}</b><small>${formatNumber(week.unlocks)} nos 7 dias</small></div>
          <div class="health-cell gold"><span>Links ativos</span><b>${formatNumber(activeLinks.length)}</b><small>${state.links.length} cadastrados</small></div>
          <div class="health-cell pink"><span>Novos criadores</span><b>${formatNumber(newUsers)}</b><small>nos últimos 7 dias</small></div>
        </div>
        <div class="row between wrap" style="margin-top:13px">
          <span class="tiny dim">${state.users.filter((u) => u.blocked).length} conta(s) bloqueada(s)</span>
          <button class="pb-link" data-goto="users">Gerenciar usuários ${icon("arrowRight", 12)}</button>
        </div>
      </section>
    </div>

    <div class="grid-2 equal mt-3">
      <section class="panel-box">
        <div class="pb-head">
          <div><h3>${icon("trophy", 15)} Top criadores da semana</h3><p>Quem mais desbloqueou nos últimos 7 dias</p></div>
          <button class="pb-link" data-goto="ranking">Ver ranking ${icon("arrowRight", 12)}</button>
        </div>
        ${topCreators.length ? `<div class="mini-list">${topCreators.map((c, i) => `
          <div class="mini-row">
            <span class="mr-medal ${i === 0 ? "gold" : i === 1 ? "silver" : i === 2 ? "bronze" : ""}">${i + 1}</span>
            ${avatarHTML({ name: c.name, handle: c.handle, avatar: c.avatar }, 30)}
            <div class="mr-body"><b>@${escapeHtml(c.handle)}</b><span>${escapeHtml(c.name)} · ${c.linkCount} link(s)</span></div>
            <div class="mr-val"><b>${formatNumber(c.unlocks)}</b><span>unlocks</span></div>
          </div>`).join("")}</div>` : `
          <div class="empty" style="padding:28px 16px">
            <span class="ic">${icon("trophy", 22)}</span>
            <h4>Ainda sem ranking</h4>
            <p>Quando os criadores gerarem desbloqueios nesta semana, o topo aparece aqui.</p>
          </div>`}
      </section>

      <section class="panel-box">
        <div class="pb-head">
          <div><h3>${icon("clock", 15)} Atividade recente</h3><p>Últimos eventos registrados nos links</p></div>
          <button class="pb-link" data-goto="activity">Ver tudo ${icon("arrowRight", 12)}</button>
        </div>
        ${recent.length ? `<div class="event-feed">${recent.map((ev) => eventRowHTML(ev)).join("")}</div>` : `
          <div class="empty" style="padding:28px 16px">
            <span class="ic">${icon("activity", 22)}</span>
            <h4>Sem atividade ainda</h4>
            <p>Visitas e desbloqueios dos links públicos aparecem aqui em tempo real.</p>
          </div>`}
      </section>
    </div>`;
}

function renderChart() {
  const days = lastDays(7);
  const totals = Object.fromEntries(days.map((d) => [d, { views: 0, unlocks: 0 }]));
  state.links.forEach((l) => {
    Object.entries(l.daily || {}).forEach(([day, val]) => {
      if (!totals[day]) return;
      totals[day].views += Number(val?.views) || 0;
      totals[day].unlocks += Number(val?.unlocks) || 0;
    });
  });
  const max = Math.max(1, ...days.map((d) => Math.max(totals[d].views, totals[d].unlocks)));
  const has = days.some((d) => totals[d].views || totals[d].unlocks);
  if (!has) {
    return `<div class="chart-empty"><div><div style="font-size:12px;color:#9bb0ac">Ainda sem movimento esta semana</div><div style="font-size:10px;margin-top:4px">Os dados aparecem quando os links públicos recebem visitas.</div></div></div>`;
  }
  const today = dayKey();
  return `<div class="bar-chart">${days.map((d) => {
    const v = totals[d];
    const hv = v.views ? Math.max(4, Math.round((v.views / max) * 100)) : 2;
    const hu = v.unlocks ? Math.max(4, Math.round((v.unlocks / max) * 100)) : 2;
    return `<div class="bc-col ${d === today ? "today" : ""}">
      <div class="bc-bars">
        <span class="bc-bar views" style="height:${hv}%" data-v="${v.views} visitas"></span>
        <span class="bc-bar unlocks" style="height:${hu}%" data-v="${v.unlocks} unlocks"></span>
      </div>
      <span class="bc-label">${shortDay(d)}</span>
    </div>`;
  }).join("")}</div>`;
}

/* ============================================================
   USUÁRIOS
   ============================================================ */
function filteredUsers() {
  const q = state.userQuery.trim().toLowerCase();
  return state.users
    .filter((u) => {
      if (state.userFilter === "blocked" && !u.blocked) return false;
      if (state.userFilter === "active" && (u.blocked || u.role === "admin")) return false;
      if (!q) return true;
      return `${u.name || ""} ${u.email || ""} ${u.handle || ""} ${u.uid || ""}`.toLowerCase().includes(q);
    })
    .sort((a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0));
}

function viewUsers() {
  const list = filteredUsers();
  const agg = aggregates();
  const totalLinks = state.links.length;
  return `
    <div class="view-head">
      <div>
        <span class="eyebrow">${icon("users", 12)} Comunidade</span>
        <h1>Usuários cadastrados</h1>
        <p class="view-sub">Gerencie criadores, bloqueie contas e acompanhe o volume de links, visitas e desbloqueios de cada pessoa.</p>
      </div>
      <div class="view-actions">
        <button class="btn btn-ghost btn-sm" data-export-users>${icon("download", 14)} Exportar CSV</button>
        <button class="btn btn-primary btn-sm" data-refresh-admin>${icon("refresh", 14)} Atualizar</button>
      </div>
    </div>

    <div class="admin-toolbar">
      <div class="searchbox">${icon("search", 15)}<input id="userSearch" type="search" placeholder="Buscar por nome, e-mail, @handle..." value="${escapeHtml(state.userQuery)}"></div>
      <div class="filter-tabs">
        <button data-user-filter="all" class="${state.userFilter === "all" ? "active" : ""}">Todos</button>
        <button data-user-filter="active" class="${state.userFilter === "active" ? "active" : ""}">Ativos</button>
        <button data-user-filter="blocked" class="${state.userFilter === "blocked" ? "active" : ""}">Bloqueados</button>
      </div>
      <span class="links-meta" id="usersMeta">${list.length} de ${state.users.length} contas · ${totalLinks} links</span>
    </div>

    <div class="admin-table-wrap">
      <table class="table">
        <thead>
          <tr>
            <th>Criador</th><th>@handle</th><th>Plano</th><th>Links</th><th>Visitas</th><th>Unlocks</th><th>Cadastro</th><th>Status</th><th></th>
          </tr>
        </thead>
        <tbody id="usersBody">${userRows(list, agg)}</tbody>
      </table>
    </div>`;
}

function userRows(list, agg = aggregates()) {
  if (!list.length) {
    return `<tr><td colspan="9">
      <div class="empty" style="padding:34px 16px">
        <span class="ic">${icon(state.userQuery || state.userFilter !== "all" ? "search" : "users", 24)}</span>
        <h4>${state.userQuery || state.userFilter !== "all" ? "Nenhuma conta encontrada" : "Nenhum usuário cadastrado"}</h4>
        <p>${state.userQuery || state.userFilter !== "all" ? "Tente outro termo ou mude o filtro." : "Quando alguém criar uma conta no SubNess, ela aparece aqui."}</p>
        ${state.userQuery || state.userFilter !== "all" ? `<button class="btn btn-ghost btn-sm mt-2" data-clear-user-filter>Limpar filtros</button>` : ""}
      </div>
    </td></tr>`;
  }

  return list.map((u) => {
    const a = agg.get(u.uid) || { links: 0, views: 0, unlocks: 0 };
    const isAdmin = u.role === "admin";
    const status = isAdmin
      ? `<span class="tag gold">Admin</span>`
      : u.blocked
        ? `<span class="status-dot blocked"><i></i> Bloqueado</span>`
        : `<span class="status-dot on"><i></i> Ativo</span>`;

    const actions = isAdmin
      ? `<span class="tag gold">protegido</span>`
      : `<div class="row-actions">
          <button class="btn-icon" type="button" data-user-links="${escapeHtml(u.uid)}" title="Ver links deste criador">${icon("link2", 14)}</button>
          <button class="btn-icon ${u.blocked ? "" : "danger"}" type="button" data-user-block="${escapeHtml(u.uid)}" title="${u.blocked ? "Desbloquear conta" : "Bloquear conta"}">${icon(u.blocked ? "checkCircle" : "ban", 14)}</button>
          <button class="btn-icon danger" type="button" data-user-del="${escapeHtml(u.uid)}" title="Excluir usuário">${icon("trash", 14)}</button>
        </div>`;

    return `
      <tr>
        <td>
          <div class="cell-avatar">
            ${avatarHTML(u, 34)}
            <div><b>${escapeHtml(u.name || "Sem nome")}</b><small>${escapeHtml(u.email || "sem e-mail")}</small></div>
          </div>
        </td>
        <td><span class="handle">@${escapeHtml(u.handle || "criador")}</span></td>
        <td>${planTag(a.unlocks)}</td>
        <td class="num">${formatNumber(a.links)}</td>
        <td class="num">${formatNumber(a.views)}</td>
        <td class="num gold">${formatNumber(a.unlocks)}</td>
        <td class="dim">${formatDate(u.createdAt)}</td>
        <td>${status}</td>
        <td>${actions}</td>
      </tr>`;
  }).join("");
}

function refreshUsersTable() {
  const body = $("#usersBody");
  if (!body) return;
  const list = filteredUsers();
  body.innerHTML = userRows(list);
  const meta = $("#usersMeta");
  if (meta) meta.textContent = `${list.length} de ${state.users.length} contas · ${state.links.length} links`;
}

async function toggleUserBlock(u) {
  const next = !u.blocked;
  try {
    await update(ref(db, `users/${u.uid}`), { blocked: next, updatedAt: Date.now() });
    u.blocked = next;
    refreshUsersTable();
    updateSidebarCounts();
    toast(
      next ? "Conta bloqueada" : "Conta desbloqueada",
      next ? `@${u.handle || u.name} não poderá mais entrar no painel.` : `@${u.handle || u.name} pode entrar novamente.`,
      next ? "warn" : "success",
      3000
    );
  } catch (err) {
    reportError("Não foi possível atualizar a conta", err);
  }
}

async function deleteUser(u) {
  const agg = aggregates().get(u.uid) || { links: 0 };
  const ok = await confirmDialog({
    title: "Excluir esta conta?",
    message: `"${u.name || u.email || u.handle}" será removido junto com ${agg.links} link(s), a Bio Link e suas estatísticas. O histórico de eventos será mantido. Esta ação não pode ser desfeita.`,
    confirmText: "Excluir conta",
    danger: true
  });
  if (!ok) return;

  try {
    const mine = state.links.filter((l) => l.ownerUid === u.uid);
    const jobs = [
      remove(ref(db, `users/${u.uid}`)),
      ...mine.map((l) => remove(ref(db, `links/${l.id}`)).catch(() => {}))
    ];
    if (u.email) jobs.push(remove(ref(db, `usersByEmail/${emailKey(u.email)}`)).catch(() => {}));
    jobs.push(remove(ref(db, `bios/${u.uid}`)).catch(() => {}));
    const handle = normalizeHandle(u.handle);
    if (handle) {
      // remove o índice de @ só se ainda apontar para este usuário
      const key = bioHandleKey(handle);
      jobs.push(
        get(ref(db, `bioHandles/${key}`))
          .then((snap) => (snap.exists() && String(snap.val() || "") === u.uid) ? remove(ref(db, `bioHandles/${key}`)) : null)
          .catch(() => {})
      );
    }
    await Promise.all(jobs);

    state.users = state.users.filter((x) => x.uid !== u.uid);
    state.links = state.links.filter((l) => l.ownerUid !== u.uid);
    refreshUsersTable();
    updateSidebarCounts();
    toast("Conta excluída", "O usuário, os links e as estatísticas foram removidos.", "success", 3200);
  } catch (err) {
    reportError("Não foi possível excluir a conta", err);
  }
}

/* ============================================================
   LINKS
   ============================================================ */
function filteredLinks() {
  const q = state.linkQuery.trim().toLowerCase();
  return state.links
    .filter((l) => {
      if (state.linkFilter === "active" && l.active === false) return false;
      if (state.linkFilter === "paused" && l.active !== false) return false;
      if (!q) return true;
      const owner = userByUid(l.ownerUid);
      return `${l.title || ""} ${l.destination || ""} ${l.ownerUid || ""} ${owner?.handle || ""} ${owner?.name || ""} ${owner?.email || ""}`
        .toLowerCase().includes(q);
    })
    .sort((a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0));
}

function viewLinks() {
  const list = filteredLinks();
  const active = state.links.filter((l) => l.active !== false).length;
  return `
    <div class="view-head">
      <div>
        <span class="eyebrow">${icon("link2", 12)} Biblioteca global</span>
        <h1>Todos os links</h1>
        <p class="view-sub">Audite os links públicos da plataforma, pause conteúdos, abra páginas de desbloqueio e remova materiais irregulares.</p>
      </div>
      <div class="view-actions">
        <button class="btn btn-ghost btn-sm" data-export-links>${icon("download", 14)} Exportar CSV</button>
        <button class="btn btn-primary btn-sm" data-refresh-admin>${icon("refresh", 14)} Atualizar</button>
      </div>
    </div>

    <div class="admin-toolbar">
      <div class="searchbox">${icon("search", 15)}<input id="linkSearch" type="search" placeholder="Buscar por título, destino ou criador..." value="${escapeHtml(state.linkQuery)}"></div>
      <div class="filter-tabs">
        <button data-link-filter="all" class="${state.linkFilter === "all" ? "active" : ""}">Todos</button>
        <button data-link-filter="active" class="${state.linkFilter === "active" ? "active" : ""}">Ativos</button>
        <button data-link-filter="paused" class="${state.linkFilter === "paused" ? "active" : ""}">Pausados</button>
      </div>
      <span class="links-meta" id="linksMeta">${list.length} de ${state.links.length} links · ${active} ativos</span>
    </div>

    <div class="admin-table-wrap">
      <table class="table">
        <thead>
          <tr>
            <th>Link</th><th>Criador</th><th>Modo</th><th>Ações</th><th>Visitas</th><th>Unlocks</th><th>Status</th><th></th>
          </tr>
        </thead>
        <tbody id="linksBody">${linkRows(list)}</tbody>
      </table>
    </div>`;
}

function linkRows(list) {
  if (!list.length) {
    return `<tr><td colspan="8">
      <div class="empty" style="padding:34px 16px">
        <span class="ic">${icon(state.linkQuery || state.linkFilter !== "all" ? "search" : "link2", 24)}</span>
        <h4>${state.linkQuery || state.linkFilter !== "all" ? "Nenhum link encontrado" : "Nenhum link publicado"}</h4>
        <p>${state.linkQuery || state.linkFilter !== "all" ? "Tente outro termo ou mude o filtro." : "Quando os criadores publicarem links, eles aparecem aqui."}</p>
        ${state.linkQuery || state.linkFilter !== "all" ? `<button class="btn btn-ghost btn-sm mt-2" data-clear-link-filter>Limpar filtros</button>` : ""}
      </div>
    </td></tr>`;
  }

  return list.map((l) => {
    const owner = userByUid(l.ownerUid);
    const mode = l.mode || (l.accessHash ? "protected" : "url");
    const active = l.active !== false;
    const conv = pct(l.unlocks, l.views);
    return `
      <tr>
        <td>
          <div class="cell-main">
            <span class="mini-thumb" style="background-image:url('${escapeHtml(linkBackground(l))}')">${icon("link2", 14)}</span>
            <div style="min-width:0">
              <div class="cell-title">${escapeHtml(l.title || "Sem título")}</div>
              <div class="cell-dest" title="${escapeHtml(l.destination || "")}">${escapeHtml(hostOf(l.destination) || l.destination || "sem destino")}</div>
            </div>
          </div>
        </td>
        <td>
          ${owner ? `<div class="owner-cell">${avatarHTML(owner, 24)}<div><b>@${escapeHtml(owner.handle || "criador")}</b><div class="cell-sub" style="font-size:9px">${escapeHtml(owner.name || "")}</div></div></div>` : `<span class="muted-cell">Criador removido</span>`}
        </td>
        <td><span class="tag ${mode === "protected" ? "gold" : mode === "anti" ? "blue" : "gray"}">${escapeHtml(MODE_LABEL[mode] || "Direto")}</span></td>
        <td class="num">${(l.actions || []).length}</td>
        <td class="num">${formatNumber(l.views)}</td>
        <td class="num gold">${formatNumber(l.unlocks)}<div class="muted-cell" style="font-size:8.5px;font-weight:400">${conv}%</div></td>
        <td>${active ? `<span class="status-dot on"><i></i> Ativo</span>` : `<span class="status-dot off"><i></i> Pausado</span>`}</td>
        <td>
          <div class="row-actions">
            <button class="btn-icon" type="button" data-link-open="${escapeHtml(l.id)}" title="Abrir link público">${icon("external", 14)}</button>
            <button class="btn-icon" type="button" data-link-copy="${escapeHtml(l.id)}" title="Copiar URL">${icon("copy", 14)}</button>
            <button class="btn-icon" type="button" data-link-toggle="${escapeHtml(l.id)}" title="${active ? "Pausar link" : "Ativar link"}">${icon(active ? "pause" : "play", 14)}</button>
            <button class="btn-icon danger" type="button" data-link-del="${escapeHtml(l.id)}" title="Excluir link">${icon("trash", 14)}</button>
          </div>
        </td>
      </tr>`;
  }).join("");
}

function refreshLinksTable() {
  const body = $("#linksBody");
  if (!body) return;
  const list = filteredLinks();
  body.innerHTML = linkRows(list);
  const meta = $("#linksMeta");
  if (meta) {
    const active = state.links.filter((l) => l.active !== false).length;
    meta.textContent = `${list.length} de ${state.links.length} links · ${active} ativos`;
  }
}

async function toggleLinkActive(l) {
  const next = l.active === false;
  try {
    await update(ref(db, `links/${l.id}`), { active: next, updatedAt: Date.now() });
    l.active = next;
    refreshLinksTable();
    toast(next ? "Link ativado" : "Link pausado", next ? "Visitantes já podem desbloquear." : "A página pública mostra que o link está pausado.", "success", 2600);
  } catch (err) {
    reportError("Não foi possível atualizar o link", err);
  }
}

async function deleteLink(l) {
  const ok = await confirmDialog({
    title: "Excluir este link?",
    message: `"${l.title || "Sem título"}" será removido com visitas e desbloqueios. A URL pública deixa de funcionar. Esta ação não pode ser desfeita.`,
    confirmText: "Excluir link",
    danger: true
  });
  if (!ok) return;

  try {
    await remove(ref(db, `links/${l.id}`));
    state.links = state.links.filter((x) => x.id !== l.id);
    refreshLinksTable();
    updateSidebarCounts();
    toast("Link excluído", "O link e suas estatísticas foram removidos.", "success", 2800);
  } catch (err) {
    reportError("Não foi possível excluir o link", err);
  }
}

/* ============================================================
   RANKING + ARENA
   ============================================================ */
function renderRanking() {
  if (!state.ready) { renderLoading(); return; }
  if (state.arena) { state.arena.destroy(); state.arena = null; }

  const ranked = computeRanking(state.users, state.links, state.rankingDays);
  const stats = weeklyStats(ranked);
  const weekLabel = state.rankingDays === 7 ? "na semana" : "nos últimos 30 dias";
  const topWeekly = topLinksForWeek(state.rankingDays);

  el.appView.innerHTML = `
    <div class="view-head">
      <div>
        <span class="eyebrow">${icon("trophy", 12)} Competição</span>
        <h1>Ranking <span style="color:#f4c35a">${state.rankingDays === 7 ? "semanal" : "do mês"}</span></h1>
        <p class="view-sub">Pódio, classificação completa e a arena "Batalha pelo topo". O Top 1 sempre vence a disputa por ter mais desbloqueios no período.</p>
      </div>
      <div class="view-actions">
        <div class="rank-filter">
          <button data-rank-days="7" class="${state.rankingDays === 7 ? "active" : ""}">7 dias</button>
          <button data-rank-days="30" class="${state.rankingDays === 30 ? "active" : ""}">30 dias</button>
        </div>
        <button class="btn btn-ghost btn-sm" data-rank-refresh>${icon("refresh", 14)} Atualizar arena</button>
      </div>
    </div>

    <div class="rank-summary">
      <div class="rs-item"><span class="rs-ic">${icon("users", 16)}</span><div><div class="rs-val">${formatNumber(stats.creators)}</div><div class="rs-lbl">criadores no ranking</div></div></div>
      <div class="rs-item"><span class="rs-ic">${icon("eye", 16)}</span><div><div class="rs-val">${formatNumber(stats.views)}</div><div class="rs-lbl">visitas ${weekLabel}</div></div></div>
      <div class="rs-item"><span class="rs-ic">${icon("lock", 16)}</span><div><div class="rs-val">${formatNumber(stats.unlocks)}</div><div class="rs-lbl">desbloqueios ${weekLabel}</div></div></div>
    </div>

    <div class="ranking-top">
      <h2>${icon("crown", 18)} Os destaques ${state.rankingDays === 7 ? "da semana" : "do mês"}</h2>
      <span class="muted">TOP 3 · ${state.rankingDays === 7 ? "Últimos 7 dias" : "Últimos 30 dias"}</span>
    </div>
    <div class="podium" id="adminPodium"></div>

    <div class="arena-section-title">
      <div>
        <h2>${icon("swords", 18)} Batalha pelo topo</h2>
        <p>Top 1 contra Top 2 · o vencedor é sempre quem tem mais desbloqueios no período.</p>
      </div>
      <span class="pill gold">${icon("crown", 11)} ${state.rankingDays === 7 ? "Rodada semanal" : "Rodada mensal"}</span>
    </div>
    <div id="adminArena"></div>

    <div class="arena-note">
      ${icon("info", 15)}
      <div><b>Como funciona:</b> o líder entra como TOP 1 e o desafiante como TOP 2. Cada golpe representa a diferença de desbloqueios: quem está na frente vence a batalha e defende o topo. Use "Atualizar arena" para simular novamente.</div>
    </div>

    ${ranked.length ? `
    <section class="panel-box mt-3">
      <div class="pb-head">
        <div><h3>${icon("chart", 15)} Classificação completa</h3><p>Todos os criadores com links ativos ${weekLabel}</p></div>
        <span class="pill blue">${icon("activity", 11)} ${ranked.length} criadores</span>
      </div>
      <div class="table-wrap admin-rank-table">
        <table class="table">
          <thead><tr><th>#</th><th>Criador</th><th>Plano</th><th>Links</th><th>Visitas</th><th>Unlocks</th><th>Conversão</th><th>Total</th></tr></thead>
          <tbody>${ranked.map((c) => `
            <tr>
              <td><span class="rank-pos ${c.pos <= 3 ? "p" + c.pos : ""}">${c.pos}</span></td>
              <td><div class="cell-avatar">${avatarHTML({ name: c.name, handle: c.handle, avatar: c.avatar }, 30)}<div><b>@${escapeHtml(c.handle)}</b><small>${escapeHtml(c.name)}</small></div></div></td>
              <td>${planTag(c.totalUnlocks)}</td>
              <td class="num">${formatNumber(c.linkCount)}</td>
              <td class="num">${formatNumber(c.views)}</td>
              <td class="num gold">${formatNumber(c.unlocks)}</td>
              <td class="num green">${c.conversion}%</td>
              <td class="num">${formatNumber(c.totalUnlocks)}</td>
            </tr>`).join("")}</tbody>
        </table>
      </div>
    </section>` : ""}

    <div class="grid-2 equal mt-3">
      <section class="panel-box">
        <div class="pb-head"><div><h3>${icon("flame", 15)} Links no topo</h3><p>Maiores desbloqueios ${weekLabel}</p></div></div>
        ${topWeekly.length ? `<div class="tl-list">${topWeekly.map((l, i) => `
          <div class="tl-row">
            <span class="tl-rank">${i + 1}</span>
            <span class="tl-thumb" style="background-image:url('${escapeHtml(linkBackground(l))}')">${icon("link2", 15)}</span>
            <div class="tl-info">
              <div class="tl-title">${escapeHtml(l.title || "Sem título")}</div>
              <div class="tl-sub">${escapeHtml(ownerLabel(l.ownerUid))} · ${escapeHtml(hostOf(l.destination) || "sem destino")}</div>
            </div>
            <div class="tl-stats"><div><b>${formatNumber(l.weekUnlocks)}</b><span>unlocks</span></div><div><b>${formatNumber(l.weekViews)}</b><span>visitas</span></div></div>
          </div>`).join("")}</div>` : `
          <div class="empty" style="padding:28px 16px"><span class="ic">${icon("link2", 20)}</span><h4>Nenhum link ativo</h4><p>Ative um link e compartilhe para disputar o topo.</p></div>`}
      </section>

      <section class="panel-box">
        <div class="pb-head"><div><h3>${icon("info", 15)} Resumo do período</h3><p>Indicadores ${weekLabel}</p></div></div>
        <div class="sys-list">
          <div class="sys-row"><span>Líder atual</span><b>${ranked[0] ? "@" + escapeHtml(ranked[0].handle) : "—"}</b></div>
          <div class="sys-row"><span>Desbloqueios do líder</span><b>${ranked[0] ? formatNumber(ranked[0].unlocks) : "0"}</b></div>
          <div class="sys-row"><span>Diferença para o Top 2</span><b>${ranked[1] ? formatNumber(Math.max(0, (ranked[0]?.unlocks || 0) - (ranked[1]?.unlocks || 0))) : "—"}</b></div>
          <div class="sys-row"><span>Conversão média</span><b>${pct(stats.unlocks, stats.views)}%</b></div>
          <div class="sys-row"><span>Links ativos no ranking</span><b>${formatNumber(state.links.filter((l) => l.active !== false).length)}</b></div>
        </div>
      </section>
    </div>`;

  hydrateIcons(el.appView);
  initReveal(el.appView);

  renderPodium($("#adminPodium"), ranked, { weekLabel });
  if (state.arena) { state.arena.destroy(); state.arena = null; }
  state.arena = initArena($("#adminArena"), ranked, { weekLabel });

  el.appView.classList.remove("view-fade");
  void el.appView.offsetWidth;
  el.appView.classList.add("view-fade");
}

function topLinksForWeek(days) {
  const keys = new Set(lastDays(days));
  return state.links
    .filter((l) => l.active !== false)
    .map((l) => {
      let weekViews = 0;
      let weekUnlocks = 0;
      Object.entries(l.daily || {}).forEach(([d, v]) => {
        if (!keys.has(d)) return;
        weekViews += Number(v?.views) || 0;
        weekUnlocks += Number(v?.unlocks) || 0;
      });
      return { ...l, weekViews, weekUnlocks };
    })
    .sort((a, b) => b.weekUnlocks - a.weekUnlocks || b.weekViews - a.weekViews)
    .slice(0, 6);
}

/* ============================================================
   ATIVIDADE
   ============================================================ */
function filteredEvents() {
  const q = state.eventQuery.trim().toLowerCase();
  return state.events.filter((ev) => {
    if (state.eventFilter !== "all" && (ev.type || "view") !== state.eventFilter) return false;
    if (!q) return true;
    const owner = userByUid(ev.ownerUid);
    return `${ev.title || ""} ${ev.linkId || ""} ${ev.ownerUid || ""} ${owner?.handle || ""} ${owner?.name || ""}`
      .toLowerCase().includes(q);
  });
}

function viewActivity() {
  const list = filteredEvents();

  return `
    <div class="view-head">
      <div>
        <span class="eyebrow">${icon("activity", 12)} Auditoria</span>
        <h1>Atividade da plataforma</h1>
        <p class="view-sub">Últimos eventos de visitas e desbloqueios gravados pelos links públicos. Use os filtros para investigar um criador ou link específico.</p>
      </div>
      <div class="view-actions">
        <button class="btn btn-ghost btn-sm" data-export-events>${icon("download", 14)} Exportar CSV</button>
        <button class="btn btn-primary btn-sm" data-refresh-admin>${icon("refresh", 14)} Atualizar</button>
      </div>
    </div>

    <div class="activity-summary" id="activitySummary">${activitySummaryHTML()}</div>

    <div class="admin-toolbar">
      <div class="searchbox">${icon("search", 15)}<input id="eventSearch" type="search" placeholder="Buscar por link ou criador..." value="${escapeHtml(state.eventQuery)}"></div>
      <div class="filter-tabs">
        <button data-event-filter="all" class="${state.eventFilter === "all" ? "active" : ""}">Tudo</button>
        <button data-event-filter="view" class="${state.eventFilter === "view" ? "active" : ""}">Visitas</button>
        <button data-event-filter="unlock" class="${state.eventFilter === "unlock" ? "active" : ""}">Unlocks</button>
      </div>
      <span class="links-meta" id="eventsMeta">${list.length} de ${state.events.length} eventos</span>
    </div>

    <section class="panel-box">
      <div class="pb-head">
        <div><h3>${icon("clock", 15)} Linha do tempo</h3><p>Eventos mais recentes primeiro · janela das últimas 300 ações</p></div>
        <span class="pill green"><span class="dot green pulse"></span> ao vivo</span>
      </div>
      <div class="event-feed" id="eventFeed">${eventRows(list)}</div>
    </section>`;
}

function activitySummaryHTML() {
  const views = state.events.filter((e) => (e.type || "view") === "view").length;
  const unlocks = state.events.filter((e) => e.type === "unlock").length;
  const uniqueLinks = new Set(state.events.map((e) => e.linkId).filter(Boolean)).size;
  return `
    <div class="as-box"><span class="as-ic">${icon("database", 15)}</span><div><b>${formatNumber(state.events.length)}</b><span>eventos carregados</span></div></div>
    <div class="as-box pink"><span class="as-ic">${icon("eye", 15)}</span><div><b>${formatNumber(views)}</b><span>visitas</span></div></div>
    <div class="as-box green"><span class="as-ic">${icon("checkCircle", 15)}</span><div><b>${formatNumber(unlocks)}</b><span>desbloqueios</span></div></div>
    <div class="as-box gold"><span class="as-ic">${icon("link2", 15)}</span><div><b>${formatNumber(uniqueLinks)}</b><span>links envolvidos</span></div></div>`;
}

function eventRows(list) {
  if (!list.length) {
    return `<div class="empty" style="padding:34px 16px">
      <span class="ic">${icon(state.eventQuery || state.eventFilter !== "all" ? "search" : "activity", 24)}</span>
      <h4>${state.eventQuery || state.eventFilter !== "all" ? "Nenhum evento encontrado" : "Nenhuma atividade registrada"}</h4>
      <p>${state.eventQuery || state.eventFilter !== "all" ? "Tente outro termo ou mude o filtro." : "Quando alguém abrir um link público, a visita aparece aqui."}</p>
    </div>`;
  }
  return list.slice(0, 180).map((ev) => eventRowHTML(ev, true)).join("");
}

function eventRowHTML(ev, showType = false) {
  const type = ev.type === "unlock" ? "unlock" : "view";
  const owner = userByUid(ev.ownerUid);
  const label = owner ? `@${owner.handle || owner.name || "criador"}` : (ev.ownerUid ? "criador removido" : "—");
  const when = Number(ev.at) || 0;
  const link = ev.linkId ? String(ev.linkId) : "";

  return `
    <div class="ev-row ${type}" title="${escapeHtml(when ? formatDateTime(when) : "")}">
      ${showType ? `<span class="ev-type ${type}">${type === "unlock" ? "unlock" : "visita"}</span>` : ""}
      <span class="ev-ic">${icon(type === "unlock" ? "checkCircle" : "eye", 15)}</span>
      <div class="ev-body">
        <b>${escapeHtml(ev.title || "Link sem título")}</b>
        <small>${escapeHtml(label)}${link ? ` · ${escapeHtml(link.slice(0, 12))}…` : ""}</small>
      </div>
      <div class="ev-time">
        <b>${when ? timeAgo(when) : "—"}</b>
        <span>${when ? new Date(when).toLocaleDateString("pt-BR") : ""}</span>
      </div>
    </div>`;
}

function refreshEventFeed() {
  const feed = $("#eventFeed");
  if (!feed) return;
  const list = filteredEvents();
  feed.innerHTML = eventRows(list);
  const meta = $("#eventsMeta");
  if (meta) meta.textContent = `${list.length} de ${state.events.length} eventos`;
}

async function clearEvents() {
  const ok = await confirmDialog({
    title: "Limpar histórico de eventos?",
    message: "Todas as visitas e desbloqueios gravados no nó de eventos serão apagados. As estatísticas totais dos links não serão alteradas. Esta ação não pode ser desfeita.",
    confirmText: "Limpar eventos",
    danger: true
  });
  if (!ok) return;

  try {
    await remove(ref(db, "events"));
    state.events = [];
    updateSidebarCounts();
    renderView(false);
    toast("Eventos limpos", "O histórico de atividade foi apagado.", "success", 2800);
  } catch (err) {
    reportError("Não foi possível limpar os eventos", err);
  }
}

/* ============================================================
   SUPORTE / DENÚNCIAS (CHAT PRIVADO)
   ============================================================ */
function viewChats() {
  const pending = state.chats.filter((c) => c.unreadAdmin || c.needsAdmin).length;
  const reports = state.chats.filter(isReportChat).length;
  return `
    <div class="view-head">
      <div>
        <span class="eyebrow">${icon("chat", 12)} Atendimento</span>
        <h1>Suporte <span style="color:#7de3cd">&amp; denúncias</span></h1>
        <p class="view-sub">Conversas privadas abertas pelo site, pelo editor e por criadores logados. Responda por aqui — a mensagem aparece na hora para o visitante.</p>
      </div>
      <div class="view-actions">
        <span class="pill ${pending ? "pink" : "green"}">${icon("message", 11)} ${pending} aguardando</span>
        <button class="btn btn-ghost btn-sm" data-refresh-admin>${icon("refresh", 14)} Atualizar</button>
      </div>
    </div>
    <div class="adm-chat ${state.activeChat ? "has-active" : ""}" id="admChat">
      <aside class="ac-pane">
        <div class="ac-pane-head">
          <div class="ac-filters">
            <button type="button" class="${state.chatFilter === "all" ? "active" : ""}" data-chat-filter="all">Todas <span>${state.chats.length}</span></button>
            <button type="button" class="${state.chatFilter === "unread" ? "active" : ""}" data-chat-filter="unread">Não lidas <span>${pending}</span></button>
            <button type="button" class="${state.chatFilter === "report" ? "active" : ""}" data-chat-filter="report">Denúncias <span>${reports}</span></button>
          </div>
        </div>
        <div class="ac-list" id="admChatList">${chatListHtml()}</div>
      </aside>
      <section class="ac-thread" id="admChatThread">${chatThreadHtml()}</section>
    </div>`;
}

function isReportChat(c) {
  return /den[uú]nci/i.test(c?.subject || "");
}

function markChatRead(id, c) {
  if (!id) return;
  if (c) {
    c.unreadAdmin = false;
    c.needsAdmin = false;
  }
  update(ref(db, `chats/${id}`), { unreadAdmin: false, needsAdmin: false, adminSeenAt: Date.now() }).catch(() => {});
}

function markActiveChatRead() {
  if (!state.activeChat || state.view !== "chats") return;
  const c = state.chats.find((x) => x.id === state.activeChat);
  if (!c || !(c.unreadAdmin || c.needsAdmin)) return;
  markChatRead(state.activeChat, c);
  updateSidebarCounts();
}

function chatListHtml() {
  let list = [...state.chats];
  if (state.chatFilter === "unread") list = list.filter((c) => c.unreadAdmin || c.needsAdmin);
  if (state.chatFilter === "report") list = list.filter(isReportChat);
  if (!list.length) {
    return `<div class="ac-empty">${icon("chat", 24)}<b>Nenhuma conversa por aqui</b><p>${state.chatFilter === "all"
      ? "Quando alguém falar com o suporte ou denunciar um link, a conversa aparece nesta lista."
      : "Nenhuma conversa neste filtro."}</p></div>`;
  }
  return list.map((c) => {
    const name = c.name || "Visitante";
    const unread = c.unreadAdmin || c.needsAdmin;
    const tag = isReportChat(c)
      ? `<span class="ac-tag report">${icon("alert", 9)} denúncia</span>`
      : c.visitor
        ? `<span class="ac-tag">${icon("globe", 9)} visitante</span>`
        : `<span class="ac-tag green">${icon("user", 9)} conta</span>`;
    return `
      <button type="button" class="ac-item ${state.activeChat === c.id ? "active" : ""} ${unread ? "unread" : ""}" data-chat-open="${escapeHtml(c.id)}">
        ${avatarHTML({ name, email: c.email || "" }, 38)}
        <span class="ac-item-main">
          <span class="ac-item-top"><b class="truncate">${escapeHtml(name)}</b><small>${escapeHtml(timeAgo(c.updatedAt || c.createdAt))}</small></span>
          <span class="ac-item-sub truncate">${c.lastFrom === "admin" ? "Você: " : ""}${escapeHtml(c.lastMessage || c.subject || "Nova conversa")}</span>
          <span class="ac-item-tags">${tag}${unread ? `<span class="ac-unread"><i></i> nova</span>` : ""}</span>
        </span>
      </button>`;
  }).join("");
}

function chatThreadHtml() {
  const c = state.chats.find((x) => x.id === state.activeChat);
  if (!c) {
    return `<div class="ac-empty thread-empty">${icon("message", 28)}<b>Selecione uma conversa</b><p>Escolha uma conversa na lista ao lado para ler as mensagens e responder. Tudo em tempo real.</p></div>`;
  }
  const name = c.name || "Visitante";
  const report = isReportChat(c);
  return `
    <header class="ac-thread-head">
      <button type="button" class="ac-back" data-chat-back aria-label="Voltar para a lista">${icon("arrowLeft", 16)}</button>
      ${avatarHTML({ name, email: c.email || "" }, 40)}
      <div class="ac-thread-id">
        <b><span class="truncate">${escapeHtml(name)}</span> ${c.visitor ? `<span class="ac-tag">${icon("globe", 9)} visitante</span>` : `<span class="ac-tag green">${icon("user", 9)} conta</span>`}</b>
        <span class="ac-thread-meta">${icon("mail", 11)} ${escapeHtml(c.email || "sem email")} · ${icon("smartphone", 11)} ${escapeHtml(c.phone || "sem telefone")}</span>
      </div>
      <span class="ac-thread-subject ${report ? "report" : ""}">${icon(report ? "alert" : "chat", 11)} ${escapeHtml(c.subject || "Suporte")}</span>
    </header>
    <div class="ac-msgs" id="admChatMsgs"></div>
    <form class="ac-compose" id="adminChatForm" autocomplete="off">
      <textarea id="adminChatInput" rows="1" maxlength="1500" placeholder="Responder para ${escapeHtml(name)}..." aria-label="Resposta"></textarea>
      <button class="ac-send" id="adminChatSend" type="submit" title="Enviar resposta" aria-label="Enviar resposta">${icon("send", 17)}</button>
    </form>
    <div class="ac-thread-foot">${icon("shieldCheck", 11)} Conversa privada · o visitante recebe a resposta no mesmo chat</div>`;
}

function bindChats() {
  markActiveChatRead();
  const list = $("#admChatList");
  if (list) list.innerHTML = chatListHtml();
  if (state.activeChat) renderChatThread();
}

function refreshChatLive() {
  if (state.view !== "chats") return;
  const exists = state.chats.some((x) => x.id === state.activeChat);
  if (state.activeChat && !exists) {
    closeAdminChat();
    return;
  }
  markActiveChatRead();
  const list = $("#admChatList");
  if (list) list.innerHTML = chatListHtml();
  if (state.activeChat && !$("#admChatMsgs")) {
    renderChatThread();
  }
}

function subscribeActiveChat(id) {
  try { state.chatMsgUnsub?.(); } catch { /* noop */ }
  try {
    state.chatMsgUnsub = onValue(
      query(ref(db, `chats/${id}/messages`), limitToLast(300)),
      (snap) => {
        if (state.activeChat !== id) return;
        const val = snap.val() || {};
        state.chatMessages = Object.entries(val)
          .map(([mid, m]) => ({ id: mid, ...(m || {}) }))
          .sort((a, b) => (Number(a.at) || 0) - (Number(b.at) || 0));
        renderChatMessages();
        markActiveChatRead();
      },
      (err) => {
        reportError("Falha ao ouvir mensagens", err);
        if (state.activeChat === id) {
          const box = $("#admChatMsgs");
          if (box && !box.querySelector(".ac-msg")) {
            box.innerHTML = `<div class="ac-empty">${icon("alert", 22)}<b>Não foi possível carregar as mensagens</b><p>Confira sua conexão e tente novamente.</p></div>`;
          }
        }
      }
    );
  } catch (err) {
    state.chatMsgUnsub = null;
    console.warn("Chat listener:", err);
  }
}

function openAdminChat(id) {
  if (!id) return;
  state.activeChat = id;
  state.chatMessages = [];
  const c = state.chats.find((x) => x.id === id);
  markChatRead(id, c);
  if (c) updateSidebarCounts();
  subscribeActiveChat(id);
  const wrap = $(".adm-chat");
  if (wrap) wrap.classList.add("has-active");
  const list = $("#admChatList");
  if (list) list.innerHTML = chatListHtml();
  renderChatThread();
}

function closeAdminChat() {
  try { state.chatMsgUnsub?.(); } catch { /* noop */ }
  state.chatMsgUnsub = null;
  state.activeChat = "";
  state.chatMessages = [];
  const wrap = $(".adm-chat");
  if (wrap) wrap.classList.remove("has-active");
  const list = $("#admChatList");
  if (list) list.innerHTML = chatListHtml();
  const thread = $("#admChatThread");
  if (thread) {
    thread.innerHTML = chatThreadHtml();
    hydrateIcons(thread);
  }
}

function renderChatThread() {
  const thread = $("#admChatThread");
  if (!thread) return;
  thread.innerHTML = chatThreadHtml();
  hydrateIcons(thread);
  renderChatMessages();
  setTimeout(() => $("#adminChatInput")?.focus({ preventScroll: true }), 80);
}

function timeHM(ts) {
  try {
    return new Date(Number(ts) || Date.now()).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  } catch { return ""; }
}

function renderChatMessages() {
  const box = $("#admChatMsgs");
  if (!box) return;
  const list = state.chatMessages;
  if (!list.length) {
    box.innerHTML = `<div class="ac-empty">${icon("chat", 22)}<b>Nenhuma mensagem ainda</b><p>Envie a primeira resposta abaixo.</p></div>`;
    return;
  }
  let lastDay = "";
  box.innerHTML = list.map((m) => {
    const from = m.from === "admin" ? "admin" : "user";
    const day = dayKey(m.at);
    const sep = day !== lastDay ? `<div class="ac-day"><span>${escapeHtml(formatDate(m.at))}</span></div>` : "";
    lastDay = day;
    return `${sep}
      <div class="ac-msg ${from}">
        <div class="ac-msg-bubble">
          <span class="ac-msg-who">${from === "admin" ? "Você (admin)" : escapeHtml(m.name || "Visitante")}</span>
          <span class="ac-msg-text">${escapeHtml(m.text || "")}</span>
          <span class="ac-msg-time">${escapeHtml(timeHM(m.at))}</span>
        </div>
      </div>`;
  }).join("");
  requestAnimationFrame(() => { box.scrollTop = box.scrollHeight; });
}

async function sendAdminReply() {
  if (state.chatSending) return;
  const id = state.activeChat;
  const input = $("#adminChatInput");
  const text = String(input?.value || "").trim();
  if (!id || !text) { input?.focus(); return; }
  if (text.length > 1500) {
    toast("Mensagem muito longa", "Limite de 1500 caracteres.", "warn");
    return;
  }
  state.chatSending = true;
  const btn = $("#adminChatSend");
  if (btn) btn.disabled = true;
  const now = Date.now();
  try {
    await push(ref(db, `chats/${id}/messages`), {
      from: "admin",
      name: state.config?.name || "Administrador",
      text,
      at: now
    });
    await update(ref(db, `chats/${id}`), {
      lastMessage: text.slice(0, 160),
      lastFrom: "admin",
      updatedAt: now,
      unreadAdmin: false,
      needsAdmin: false,
      adminSeenAt: now,
      unreadUser: true
    });
    if (input && input.value.trim() === text) { input.value = ""; input.style.height = ""; }
  } catch (err) {
    reportError("Não foi possível enviar a resposta", err);
  } finally {
    state.chatSending = false;
    if (btn) btn.disabled = false;
    input?.focus();
  }
}

/* ============================================================
   NÚMEROS DA LANDING (prova social)
   ============================================================ */
function realLandingValues() {
  const creators = state.users.filter((u) => u.role !== "admin").length;
  const unlocks = state.links.reduce((a, l) => a + (Number(l.unlocks) || 0), 0);
  return {
    creators: creators > 0 ? `${compact(creators)}+` : "0",
    followers: unlocks > 0 ? `${compact(unlocks)}+` : "0",
    uptime: "99.9%"
  };
}

function landingPreviewHtml(useReal, mk) {
  const vals = useReal ? realLandingValues() : mk;
  const creators = state.users.filter((u) => u.role !== "admin").length;
  const unlocks = state.links.reduce((a, l) => a + (Number(l.unlocks) || 0), 0);
  return `
    <div class="lp-strip ${useReal ? "is-real" : ""}">
      <div><span class="lp-ic teal">${icon("users", 15)}</span><b data-lp="creators">${escapeHtml(vals.creators)}</b><small>Active Creators</small></div>
      <div><span class="lp-ic coral">${icon("heart", 15)}</span><b data-lp="followers">${escapeHtml(vals.followers)}</b><small>Followers Gained</small></div>
      <div><span class="lp-ic gold">${icon("activity", 15)}</span><b data-lp="uptime">${escapeHtml(vals.uptime)}</b><small>Uptime</small></div>
    </div>
    <span class="lp-note">${useReal
      ? `${icon("activity", 11)} Números reais calculados agora com ${formatNumber(creators)} criadores e ${formatNumber(unlocks)} desbloqueios.`
      : `${icon("sparkles", 11)} Números de marketing personalizados — aparecem iguais para todos os visitantes.`}</span>`;
}

function landingCardHtml() {
  const l = state.landing;
  const mk = l.marketing;
  return `
    <section class="panel-box" id="landingStatsCard">
      <div class="pb-head">
        <div><h3>${icon("chart", 15)} Números da landing</h3><p>Escolha o que aparece na faixa de prova social do site.</p></div>
        <span class="pill ${l.useRealStats ? "green" : "gold"}" id="landingModePill">${icon(l.useRealStats ? "activity" : "sparkles", 11)} ${l.useRealStats ? "números reais" : "marketing"}</span>
      </div>
      <label class="adm-switch-row">
        <input type="checkbox" id="landingUseReal" ${l.useRealStats ? "checked" : ""}>
        <span class="asr-track" aria-hidden="true"></span>
        <span class="asr-txt"><b>Exibir números reais em vez dos números de marketing</b><small>Desligado = a landing mostra os valores personalizados abaixo. Ligado = mostra criadores e desbloqueios reais do Firebase (uptime continua 99.9%).</small></span>
      </label>
      <div class="landing-preview" id="landingPreview">${landingPreviewHtml(l.useRealStats, mk)}</div>
      <div class="form-grid" style="margin-top:14px">
        <div class="field"><label for="landingCreators">Active Creators (marketing)</label><input id="landingCreators" maxlength="16" value="${escapeHtml(mk.creators)}" placeholder="899K+"></div>
        <div class="field"><label for="landingFollowers">Followers Gained (marketing)</label><input id="landingFollowers" maxlength="16" value="${escapeHtml(mk.followers)}" placeholder="521M+"></div>
        <div class="field"><label for="landingUptime">Uptime (marketing)</label><input id="landingUptime" maxlength="16" value="${escapeHtml(mk.uptime)}" placeholder="99.9%"></div>
      </div>
      <div class="form-actions">
        <span class="muted">A alteração aparece no site em tempo real.</span>
        <button class="btn btn-primary" type="button" data-save-landing id="saveLandingBtn">${icon("save", 16)} Salvar números da landing</button>
      </div>
    </section>`;
}

function refreshLandingCard(force = false) {
  if (state.view !== "settings") return;
  const card = $("#landingStatsCard");
  if (!card) return;
  const active = document.activeElement;
  const editing = active && /^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName) && active.type !== "checkbox" && card.contains(active);
  if (!force && (editing || state.landingDirty)) return;
  const html = landingCardHtml();
  card.outerHTML = html;
  const fresh = $("#landingStatsCard");
  if (fresh) hydrateIcons(fresh);
}

function updateLandingPreview() {
  const box = $("#landingPreview");
  if (!box) return;
  const useReal = Boolean($("#landingUseReal")?.checked);
  const mk = {
    creators: String($("#landingCreators")?.value || "").trim() || DEFAULT_LANDING.marketing.creators,
    followers: String($("#landingFollowers")?.value || "").trim() || DEFAULT_LANDING.marketing.followers,
    uptime: String($("#landingUptime")?.value || "").trim() || DEFAULT_LANDING.marketing.uptime
  };
  const vals = useReal ? realLandingValues() : mk;
  ["creators", "followers", "uptime"].forEach((k) => {
    const el = box.querySelector(`[data-lp="${k}"]`);
    if (el) el.textContent = vals[k];
  });
  box.querySelector(".lp-strip")?.classList.toggle("is-real", useReal);
  const note = box.querySelector(".lp-note");
  if (note) {
    note.innerHTML = useReal
      ? `${icon("activity", 11)} Números reais calculados em tempo real.`
      : `${icon("sparkles", 11)} Números de marketing personalizados — aparecem iguais para todos os visitantes.`;
  }
  const pill = $("#landingModePill");
  if (pill) {
    pill.className = `pill ${useReal ? "green" : "gold"}`;
    pill.innerHTML = `${icon(useReal ? "activity" : "sparkles", 11)} ${useReal ? "números reais" : "marketing"}`;
  }
}

async function saveLandingStats(btn) {
  const useRealStats = Boolean($("#landingUseReal")?.checked);
  const marketing = {
    creators: String($("#landingCreators")?.value || "").trim().slice(0, 16) || DEFAULT_LANDING.marketing.creators,
    followers: String($("#landingFollowers")?.value || "").trim().slice(0, 16) || DEFAULT_LANDING.marketing.followers,
    uptime: String($("#landingUptime")?.value || "").trim().slice(0, 16) || DEFAULT_LANDING.marketing.uptime
  };
  const payload = { useRealStats, marketing, updatedAt: Date.now() };
  const original = btn?.innerHTML;
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = `<span class="spin"></span><span>Salvando...</span>`;
  }
  try {
    await set(ref(db, "config/landing"), payload);
    state.landing = payload;
    state.landingDirty = false;
    toast(
      useRealStats ? "Números reais ativados" : "Números de marketing ativados",
      useRealStats ? "A landing agora mostra os dados reais da comunidade." : "A landing voltou a exibir os números personalizados.",
      "success",
      3200
    );
    refreshLandingCard(true);
  } catch (err) {
    reportError("Não foi possível salvar os números da landing", err);
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = original || `${icon("save", 16)} Salvar números da landing`;
    }
  }
}

/* ============================================================
   CONFIGURAÇÕES
   ============================================================ */
function viewSettings() {
  const cfg = state.config || {};
  return `
    <div class="view-head">
      <div>
        <span class="eyebrow">${icon("settings", 12)} Sistema</span>
        <h1>Configurações</h1>
        <p class="view-sub">Credenciais do administrador, backups, informações do Firebase e limpeza de dados. Use senhas fortes e troque o acesso padrão.</p>
      </div>
      <div class="view-actions">
        <button class="btn btn-ghost btn-sm" data-refresh-admin>${icon("refresh", 14)} Sincronizar</button>
        <button class="btn btn-primary btn-sm" data-backup>${icon("download", 14)} Backup JSON</button>
      </div>
    </div>

    <div class="settings-grid">
      <div class="settings-stack">
        <section class="panel-box">
          <div class="pb-head">
            <div><h3>${icon("key", 15)} Credenciais do administrador</h3><p>Confirme a senha atual para salvar qualquer alteração.</p></div>
            <span class="pill ${cfg.isDefault ? "gold" : "green"}">${icon(cfg.isDefault ? "alert" : "shieldCheck", 11)} ${cfg.isDefault ? "senha padrão" : "personalizada"}</span>
          </div>
          <form id="adminSettingsForm" autocomplete="off" novalidate>
            <div class="form-grid">
              <div class="field"><label for="adminName">Nome do administrador</label><input id="adminName" maxlength="40" value="${escapeHtml(cfg.name || "")}" placeholder="Administrador" required></div>
              <div class="field"><label for="adminEmailInput">E-mail de acesso</label><input id="adminEmailInput" type="email" maxlength="120" value="${escapeHtml(cfg.email || "")}" placeholder="admin@subness.com" required></div>
              <div class="field full"><label for="adminCurrentPass">Senha atual <span class="req">*</span></label><input id="adminCurrentPass" type="password" autocomplete="current-password" placeholder="Digite a senha atual para confirmar" required><span class="hint">Obrigatória para alterar nome, e-mail ou senha.</span></div>
              <div class="field"><label for="adminNewPass">Nova senha</label><input id="adminNewPass" type="password" autocomplete="new-password" placeholder="Mínimo 6 caracteres"><span class="hint">Deixe em branco para manter a atual.</span></div>
              <div class="field"><label for="adminNewPass2">Confirmar nova senha</label><input id="adminNewPass2" type="password" autocomplete="new-password" placeholder="Repita a nova senha"></div>
            </div>
            <div class="form-actions">
              <span class="muted">Sessão atual: ${escapeHtml(state.admin?.email || cfg.email || "")}</span>
              <button class="btn btn-primary" id="saveAdminBtn" type="submit">${icon("save", 16)} Salvar configurações</button>
            </div>
          </form>
        </section>

        ${landingCardHtml()}

        <section class="panel-box danger-zone">
          <div class="pb-head"><div><h3>${icon("alert", 15)} Zona de risco</h3><p>Ações destrutivas sobre o histórico.</p></div></div>
          <div class="row between wrap" style="gap:10px">
            <span class="small muted" style="max-width:420px">Apagar o nó <code>events</code> remove a linha do tempo administrativa, mas mantém os contadores totais de visitas e desbloqueios dos links.</span>
            <button class="btn btn-danger btn-sm" data-clear-events>${icon("trash", 14)} Limpar eventos</button>
          </div>
        </section>
      </div>

      <div class="settings-stack">
        <section class="panel-box">
          <div class="pb-head"><div><h3>${icon("database", 15)} Dados e backup</h3><p>Exporte tudo o que o painel enxerga.</p></div><span class="pill blue">${icon("download", 11)} exportar</span></div>
          <div class="backup-grid">
            <button class="btn btn-ghost btn-sm" data-backup>${icon("database", 14)} Backup JSON</button>
            <button class="btn btn-ghost btn-sm" data-export-users>${icon("users", 14)} Usuários CSV</button>
            <button class="btn btn-ghost btn-sm" data-export-links>${icon("link2", 14)} Links CSV</button>
            <button class="btn btn-ghost btn-sm" data-export-events>${icon("activity", 14)} Eventos CSV</button>
          </div>
          <p class="settings-note">O backup JSON inclui usuários sem hashes de senha, links completos e os últimos 500 eventos. Ideal para auditoria e migração.</p>
        </section>

        <section class="panel-box">
          <div class="pb-head"><div><h3>${icon("globe", 15)} Sistema</h3><p>Conexão e ambiente atual.</p></div><span class="pill green"><span class="dot green"></span> online</span></div>
          <div class="sys-list">
            <div class="sys-row"><span>Projeto Firebase</span><b>${escapeHtml(firebaseConfig.projectId || "—")}</b></div>
            <div class="sys-row"><span>Database URL</span><b>${escapeHtml(firebaseConfig.databaseURL || "—")}</b></div>
            <div class="sys-row"><span>SDK</span><b>10.12.5 (modular)</b></div>
            <div class="sys-row"><span>Autenticação</span><b>personalizada · RTDB</b></div>
            <div class="sys-row"><span>Sessão admin</span><b>sessionStorage</b></div>
            <div class="sys-row"><span>Contas carregadas</span><b>${formatNumber(state.users.length)}</b></div>
            <div class="sys-row"><span>Links carregados</span><b>${formatNumber(state.links.length)}</b></div>
            <div class="sys-row"><span>Última sincronização</span><b>${state.lastSync ? formatDateTime(state.lastSync) : "—"}</b></div>
          </div>
        </section>

        <section class="panel-box">
          <div class="pb-head"><div><h3>${icon("shieldCheck", 15)} Segurança</h3><p>Checklist do modo demonstração.</p></div></div>
          <div class="permission-list">
            <div class="permission-row">${icon("checkCircle", 13)} Senhas de criadores com SHA-256 + salt individual.</div>
            <div class="permission-row">${icon("checkCircle", 13)} Sessão administrativa isolada em sessionStorage.</div>
            <div class="permission-row">${icon("checkCircle", 13)} Painel protegido por credenciais em <code>config/admin</code>.</div>
            <div class="permission-row warn">${icon("alert", 13)} Regras abertas do Realtime Database são apenas para demonstração.</div>
            <div class="permission-row warn">${icon("alert", 13)} Não há Firebase Auth: a validação é feita no cliente.</div>
          </div>
          <p class="settings-note">Para produção, feche as regras, use Firebase Auth/Cloud Functions e nunca mantenha a senha padrão ativa.</p>
        </section>
      </div>
    </div>`;
}

function bindSettings() {
  state.landingDirty = false;
  $("#adminSettingsForm")?.addEventListener("submit", saveAdminSettings);
}

async function saveAdminSettings(e) {
  e.preventDefault();
  const name = String($("#adminName")?.value || "").trim();
  const email = String($("#adminEmailInput")?.value || "").trim().toLowerCase();
  const current = String($("#adminCurrentPass")?.value || "");
  const next = String($("#adminNewPass")?.value || "");
  const next2 = String($("#adminNewPass2")?.value || "");

  if (name.length < 2) return toast("Nome inválido", "Digite pelo menos 2 caracteres.", "warn");
  if (!validEmail(email)) return toast("E-mail inválido", "Digite um e-mail válido para o administrador.", "warn");
  if (!current) return toast("Senha atual obrigatória", "Confirme a senha atual para salvar.", "warn");
  if (next && next.length < 6) return toast("Senha curta", "A nova senha precisa ter 6 ou mais caracteres.", "warn");
  if (next && next !== next2) return toast("Senhas diferentes", "A confirmação da nova senha não confere.", "warn");

  const btn = $("#saveAdminBtn");
  setLoading(btn, true, "Salvando...");
  try {
    const snap = await get(ref(db, "config/admin"));
    const cfg = snap.exists() ? snap.val() : state.config;
    const currentHash = await hashPassword(current, cfg.salt || "");
    if (currentHash !== cfg.passHash) {
      toast("Senha atual incorreta", "Confira a senha e tente novamente.", "error");
      return;
    }

    const patch = {
      name,
      email,
      isDefault: false,
      updatedAt: Date.now()
    };
    if (next) {
      const salt = makeSalt();
      patch.salt = salt;
      patch.passHash = await hashPassword(next, salt);
    }

    await update(ref(db, "config/admin"), patch);
    state.config = { ...cfg, ...patch };
    setAdminSession({ email: state.config.email, name: state.config.name });
    state.admin = getAdminSession();
    renderAdminIdentity();
    toast("Configurações salvas", next ? "A senha administrativa foi atualizada." : "Os dados do administrador foram atualizados.", "success", 3200);
    renderView(false);
  } catch (err) {
    reportError("Não foi possível salvar as configurações", err);
  } finally {
    setLoading(btn, false);
  }
}

/* ============================================================
   EXPORTAÇÕES
   ============================================================ */
function sanitizeUser(u) {
  return {
    uid: u.uid,
    name: u.name || "",
    email: u.email || "",
    handle: u.handle || "",
    role: u.role || "creator",
    plan: u.plan || "",
    bio: u.bio || "",
    avatar: u.avatar || "",
    blocked: Boolean(u.blocked),
    createdAt: u.createdAt || 0,
    lastLogin: u.lastLogin || 0
  };
}

function exportBackup() {
  const totals = linkTotals();
  const creators = state.users.filter((u) => u.role !== "admin");
  const payload = {
    app: "SubNess",
    project: firebaseConfig.projectId,
    database: firebaseConfig.databaseURL,
    exportedAt: new Date().toISOString(),
    admin: {
      email: state.config?.email || "",
      name: state.config?.name || "",
      isDefault: Boolean(state.config?.isDefault)
    },
    summary: {
      users: state.users.length,
      creators: creators.length,
      blocked: state.users.filter((u) => u.blocked).length,
      links: state.links.length,
      activeLinks: state.links.filter((l) => l.active !== false).length,
      views: totals.views,
      unlocks: totals.unlocks,
      weekly: weekTotals(state.links, 7),
      eventsLoaded: state.events.length
    },
    users: state.users.map(sanitizeUser),
    links: state.links,
    events: state.events.slice(0, 500)
  };

  downloadFile(`subness-backup-${dayKey()}.json`, JSON.stringify(payload, null, 2), "application/json");
  toast("Backup gerado", "O JSON completo foi baixado.", "success", 2800);
}

function exportUsersCSV() {
  const agg = aggregates();
  const rows = [
    ["Nome", "Email", "Handle", "Plano", "Links", "Visitas", "Unlocks", "Status", "Criado em"],
    ...state.users.map((u) => {
      const a = agg.get(u.uid) || { links: 0, views: 0, unlocks: 0 };
      const plan = planFor(a.unlocks);
      return [
        u.name || "",
        u.email || "",
        u.handle || "",
        plan.name,
        a.links,
        a.views,
        a.unlocks,
        u.role === "admin" ? "Admin" : u.blocked ? "Bloqueado" : "Ativo",
        formatDate(u.createdAt)
      ];
    })
  ];
  downloadFile(`subness-usuarios-${dayKey()}.csv`, "\uFEFF" + toCSV(rows), "text/csv;charset=utf-8");
  toast("Usuários exportados", "O CSV foi baixado com todas as contas.", "success", 2600);
}

function exportLinksCSV() {
  const rows = [
    ["Título", "Criador", "Handle", "Destino", "Modo", "Ações", "Visitas", "Unlocks", "Conversão (%)", "Status", "Criado em", "URL pública"],
    ...state.links.map((l) => {
      const owner = userByUid(l.ownerUid);
      return [
        l.title || "Sem título",
        owner?.name || "Criador removido",
        owner ? `@${owner.handle || ""}` : "",
        l.destination || "",
        MODE_LABEL[l.mode || "url"] || "Link direto",
        (l.actions || []).length,
        Number(l.views) || 0,
        Number(l.unlocks) || 0,
        pct(l.unlocks, l.views),
        l.active === false ? "Pausado" : "Ativo",
        formatDate(l.createdAt),
        absoluteLink(l.id)
      ];
    })
  ];
  downloadFile(`subness-links-${dayKey()}.csv`, "\uFEFF" + toCSV(rows), "text/csv;charset=utf-8");
  toast("Links exportados", "O CSV foi baixado com todos os links.", "success", 2600);
}

function exportEventsCSV() {
  const rows = [
    ["Tipo", "Link", "Link ID", "Criador", "Handle", "Data"],
    ...state.events.map((ev) => {
      const owner = userByUid(ev.ownerUid);
      return [
        (ev.type || "view") === "unlock" ? "Desbloqueio" : "Visita",
        ev.title || "Sem título",
        ev.linkId || "",
        owner?.name || "Criador removido",
        owner ? `@${owner.handle || ""}` : "",
        formatDateTime(ev.at)
      ];
    })
  ];
  downloadFile(`subness-eventos-${dayKey()}.csv`, "\uFEFF" + toCSV(rows), "text/csv;charset=utf-8");
  toast("Eventos exportados", "O CSV foi baixado com o histórico carregado.", "success", 2600);
}
