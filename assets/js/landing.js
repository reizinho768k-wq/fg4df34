// ============================================================
// SubNess — landing page
// ============================================================
import { db, ref, get, onValue } from "./firebase.js";
import {
  login, register, getSessionUid, getUser, clearSession
} from "./auth.js";
import {
  $, $$, icon, hydrateIcons, toast, setLoading, escapeHtml, avatarHTML,
  formatNumber, compact, planFor, initReveal, firstName
} from "./ui.js";
import { computeRanking, renderPodium, weekTotals } from "./ranking.js";
import { openSupportChat } from "./chat.js";

const DEFAULT_LANDING = {
  useRealStats: false,
  marketing: { creators: "899K+", followers: "521M+", uptime: "99.9%" }
};

let landingConfig = { ...DEFAULT_LANDING, marketing: { ...DEFAULT_LANDING.marketing } };

const els = {
  head: $("#siteHead"),
  headActions: $("#headActions"),
  mobilePanel: $("#mobilePanel"),
  mobileToggle: $("#mobileToggle"),
  mobileActions: $("#mobileActions"),
  podium: $("#podium"),
  authTabs: $("#authTabs"),
  authBody: $("#authBody"),
  loginForm: $("#loginForm"),
  registerForm: $("#registerForm")
};

let currentUser = null;
let allUsers = [];
let allLinks = [];

init();

async function init() {
  hydrateIcons();
  initReveal();
  const yearEl = $("#year");
  if (yearEl) yearEl.textContent = "2026";
  bindHeader();
  bindAuthUI();
  bindTerms();
  bindFaq();
  bindSupport();
  bindHeroSpotlight();
  staggerChips();
  watchLandingConfig();

  await Promise.allSettled([loadStatsAndRanking(), restoreSession()]);
}

/* ---------------- suporte (chat privado) ---------------- */
function bindSupport() {
  // delegação: cobre botões estáticos e qualquer botão de suporte criado dinamicamente
  document.addEventListener("click", async (e) => {
    const btn = e.target.closest?.("[data-open-support]");
    if (!btn) return;
    e.preventDefault();
    els.mobilePanel?.classList.remove("open");
    $("#mobileToggle")?.setAttribute("aria-expanded", "false");
    try {
      await openSupportChat();
    } catch (err) {
      console.error("Suporte:", err);
      toast("Suporte indisponível", "Tente novamente em instantes.", "error");
    }
  });
}

/* ---------------- números da landing (marketing x reais) ---------------- */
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

function watchLandingConfig() {
  try {
    onValue(ref(db, "config/landing"), (snap) => {
      landingConfig = normalizeLandingConfig(snap.val());
      renderLandingStats();
    }, (err) => console.warn("Config da landing:", err));
  } catch (err) {
    console.warn("Config da landing:", err);
  }
}

function renderLandingStats() {
  const real = landingConfig.useRealStats;
  const creators = allUsers.filter((u) => u.role !== "admin").length;
  const unlocks = allLinks.reduce((a, l) => a + (Number(l.unlocks) || 0), 0);
  const values = real
    ? {
        creators: creators > 0 ? `${compact(creators)}+` : "0",
        followers: unlocks > 0 ? `${compact(unlocks)}+` : "0",
        uptime: "99.9%"
      }
    : landingConfig.marketing;

  const strip = $("#proofStrip");
  if (strip) strip.dataset.mode = real ? "real" : "marketing";
  const note = $("#proofModeNote");
  if (note) note.hidden = !real;

  ["creators", "followers", "uptime"].forEach((key) => {
    $$(`[data-landing-stat="${key}"]`).forEach((el) => {
      const next = String(values[key] ?? "—");
      if (el.textContent === next) return;
      el.textContent = next;
      el.classList.remove("stat-pop");
      void el.offsetWidth;
      el.classList.add("stat-pop");
    });
  });
}

/* ---------------- microinterações ---------------- */
function bindHeroSpotlight() {
  const hero = $(".hero");
  if (!hero || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  let raf = 0;
  hero.addEventListener("pointermove", (e) => {
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      const rect = hero.getBoundingClientRect();
      hero.style.setProperty("--mx", `${((e.clientX - rect.left) / rect.width) * 100}%`);
      hero.style.setProperty("--my", `${((e.clientY - rect.top) / rect.height) * 100}%`);
    });
  }, { passive: true });
}

function staggerChips() {
  $$("[data-chip]").forEach((chip, i) => {
    chip.style.setProperty("--chip-delay", `${Math.min(i * 40, 680)}ms`);
  });
}

/* ---------------- header / navegação ---------------- */
function bindHeader() {
  const onScroll = () => els.head.classList.toggle("scrolled", window.scrollY > 12);
  onScroll();
  window.addEventListener("scroll", onScroll, { passive: true });

  els.mobileToggle?.addEventListener("click", () => {
    const open = els.mobilePanel.classList.toggle("open");
    els.mobileToggle.setAttribute("aria-expanded", String(open));
  });
  els.mobilePanel.addEventListener("click", (e) => {
    if (e.target.closest("a")) els.mobilePanel.classList.remove("open");
  });
  document.addEventListener("click", (e) => {
    if (!els.mobilePanel.classList.contains("open")) return;
    if (e.target.closest("#mobilePanel") || e.target.closest("#mobileToggle")) return;
    els.mobilePanel.classList.remove("open");
  });

  $$("[data-goto-login]").forEach((a) => a.addEventListener("click", (e) => {
    e.preventDefault();
    switchTab("login");
    document.getElementById("auth").scrollIntoView({ behavior: "smooth", block: "center" });
  }));
  $$("[data-goto-register]").forEach((a) => a.addEventListener("click", (e) => {
    e.preventDefault();
    switchTab("register");
    document.getElementById("auth").scrollIntoView({ behavior: "smooth", block: "center" });
  }));
}

function bindMobileToggleIn(scope) {
  const btn = scope.querySelector("#mobileToggle, .mobile-toggle");
  btn?.addEventListener("click", () => {
    const open = els.mobilePanel.classList.toggle("open");
    btn.setAttribute("aria-expanded", String(open));
  });
}

/* ---------------- auth ---------------- */
function bindAuthUI() {
  els.authTabs?.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-auth-tab]");
    if (!btn) return;
    switchTab(btn.dataset.authTab);
  });

  $$("[data-toggle-pass]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const input = btn.closest(".input-wrap").querySelector("input");
      const show = input.type === "password";
      input.type = show ? "text" : "password";
      btn.innerHTML = icon(show ? "eyeOff" : "eye", 17);
      btn.setAttribute("aria-label", show ? "Ocultar senha" : "Mostrar senha");
    });
  });

  els.loginForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = $("#loginEmail").value;
    const password = $("#loginPass").value;
    const btn = $("#loginBtn");
    const err = els.loginForm.querySelector("[data-error]");
    err.classList.remove("show");

    if (!email || !password) {
      err.textContent = "Preencha e-mail e senha para continuar.";
      err.classList.add("show");
      return;
    }
    setLoading(btn, true, "Entrando...");
    try {
      const user = await login({ email, password });
      toast(`Bem-vindo, ${firstName(user.name)}!`, "Redirecionando para o seu painel...", "success");
      setTimeout(() => goNext("inicio.html"), 650);
    } catch (ex) {
      err.textContent = ex.message || "Não foi possível entrar.";
      err.classList.add("show");
      setLoading(btn, false);
    }
  });

  els.registerForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = $("#registerBtn");
    const err = els.registerForm.querySelector("[data-error]");
    const name = $("#regName").value.trim();
    const email = $("#regEmail").value.trim();
    const password = $("#regPass").value;
    const password2 = $("#regPass2").value;
    const terms = $("#regTerms").checked;
    err.classList.remove("show");

    const fail = (msg) => { err.textContent = msg; err.classList.add("show"); toast("Confira os dados", msg, "warn"); };
    if (name.length < 2) return fail("Digite seu nome completo.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return fail("Digite um e-mail válido.");
    if (password.length < 6) return fail("A senha precisa ter pelo menos 6 caracteres.");
    if (password !== password2) return fail("As senhas não conferem.");
    if (!terms) return fail("Você precisa aceitar os termos para criar a conta.");

    setLoading(btn, true, "Criando conta...");
    try {
      const user = await register({ name, email, password });
      toast("Conta criada!", `Bem-vindo ao SubNess, ${firstName(user.name)}.`, "success");
      setTimeout(() => goNext("inicio.html"), 750);
    } catch (ex) {
      err.textContent = ex.message || "Não foi possível criar a conta.";
      err.classList.add("show");
      setLoading(btn, false);
    }
  });

  $$("[data-forgot]").forEach((btn) => btn.addEventListener("click", () => {
    toast(
      "Recuperação de senha",
      "Envie um e-mail para suporte@subness.app informando o e-mail da sua conta. Respondemos em até 24h.",
      "info",
      9000
    );
  }));
}

function switchTab(tab) {
  if (!els.authTabs || els.authTabs.hidden) return;
  $$("[data-auth-tab]", els.authTabs).forEach((b) => {
    const active = b.dataset.authTab === tab;
    b.classList.toggle("active", active);
    b.setAttribute("aria-selected", String(active));
  });
  els.loginForm.hidden = tab !== "login";
  els.registerForm.hidden = tab !== "register";
  $$(".auth-error", els.authBody).forEach((e) => e.classList.remove("show"));
  setTimeout(() => {
    const first = (tab === "login" ? els.loginForm : els.registerForm).querySelector("input");
    first?.focus({ preventScroll: true });
  }, 60);
}

function goNext(fallback) {
  const raw = new URLSearchParams(location.search).get("next");
  if (raw && /^[a-zA-Z0-9_-]+\.html(?:\?[^#]*)?(?:#.*)?$/.test(raw)) {
    location.href = raw;
  } else {
    location.href = fallback;
  }
}

async function restoreSession() {
  const uid = getSessionUid();
  if (!uid) return;
  const user = await getUser(uid);
  if (!user) { clearSession(); return; }
  currentUser = user;
  renderLoggedIn(user);
}

function renderLoggedIn(user) {
  const links = allLinks.filter((l) => l.ownerUid === user.uid);
  const views = links.reduce((a, l) => a + (Number(l.views) || 0), 0);
  const unlocks = links.reduce((a, l) => a + (Number(l.unlocks) || 0), 0);
  const plan = planFor(unlocks);

  els.headActions.innerHTML = `
    <a class="head-user" href="inicio.html" title="Abrir meu painel">
      ${avatarHTML(user, 28)}
      <span class="hu-name">${escapeHtml(firstName(user.name))}</span>
    </a>
    <a class="btn btn-primary btn-sm" href="inicio.html">${icon("layout", 15)} Painel</a>
    <button class="mobile-toggle" id="mobileToggle" aria-label="Abrir menu" aria-expanded="false">${icon("menu", 19)}</button>`;
  bindMobileToggleIn(els.headActions);

  if (els.mobileActions) {
    els.mobileActions.innerHTML = `
      <a class="btn btn-primary btn-sm" href="inicio.html">${icon("layout", 15)} Meu painel</a>
      <button class="btn btn-ghost btn-sm" id="mobileLogout">${icon("logout", 15)} Sair</button>`;
    $("#mobileLogout")?.addEventListener("click", doLogout);
  }

  if (!els.authTabs || !els.authBody) return;
  els.authTabs.hidden = true;
  els.authBody.innerHTML = `
    <div class="auth-welcome">
      ${avatarHTML(user, 66, "ring")}
      <h2>Olá, ${escapeHtml(firstName(user.name))}</h2>
      <span class="aw-handle">@${escapeHtml(user.handle || "criador")}</span>
      <span class="aw-plan" style="color:${plan.color};border:1px solid ${plan.color}55;background:${plan.color}14">${icon(plan.icon, 12)} ${plan.name}</span>
      <div class="aw-stats">
        <div><strong>${formatNumber(links.length)}</strong><span>links</span></div>
        <div><strong>${formatNumber(views)}</strong><span>visitas</span></div>
        <div><strong>${formatNumber(unlocks)}</strong><span>unlocks</span></div>
      </div>
      <div class="aw-actions">
        <a class="btn btn-primary btn-block" href="inicio.html">${icon("layout", 18)} Abrir meu painel</a>
        <a class="btn btn-ghost btn-block" href="etapa.html">${icon("plus", 17)} Criar novo link</a>
        <button class="btn btn-ghost btn-block" id="logoutBtn" style="color:#ff9c9c;border-color:rgba(255,71,87,.25)">${icon("logout", 17)} Sair da conta</button>
      </div>
      <div class="auth-foot">${icon("shieldCheck", 12)} Sessão ativa · ${escapeHtml(user.email || "")}</div>
    </div>`;
  $("#logoutBtn")?.addEventListener("click", doLogout);
}

function doLogout() {
  clearSession();
  toast("Sessão encerrada", "Até a próxima!", "success", 2000);
  setTimeout(() => location.reload(), 500);
}

/* ---------------- dados públicos / ranking ---------------- */
async function loadStatsAndRanking() {
  try {
    const [usersSnap, linksSnap] = await Promise.all([
      get(ref(db, "users")),
      get(ref(db, "links"))
    ]);
    allUsers = Object.values(usersSnap.val() || {});
    const rawLinks = linksSnap.val() || {};
    allLinks = Object.entries(rawLinks).map(([id, l]) => ({ id, ...l }));

    const creators = allUsers.filter((u) => u.role !== "admin");
    const totalViews = allLinks.reduce((a, l) => a + (Number(l.views) || 0), 0);
    const totalUnlocks = allLinks.reduce((a, l) => a + (Number(l.unlocks) || 0), 0);
    setStat("creators", creators.length);
    setStat("links", allLinks.length);
    setStat("views", totalViews);
    setStat("unlocks", totalUnlocks);
    renderLandingStats();

    const wait = weekTotals(allLinks);
    const ranked = computeRanking(allUsers, allLinks, 7);
    setWeek("creators", ranked.length);
    setWeek("views", wait.views);
    setWeek("unlocks", wait.unlocks);
    renderPodium(els.podium, ranked, { myUid: getSessionUid(), ctaHref: "#auth" });

    if (currentUser) renderLoggedIn(currentUser);
  } catch (err) {
    console.warn("Falha ao carregar dados públicos:", err);
    renderPodium(els.podium, [], { ctaHref: "#auth" });
    renderLandingStats();
  }
}

function setStat(key, value) {
  $$(`[data-stat="${key}"]`).forEach((el) => {
    el.textContent = key === "creators" && value >= 1000 ? formatNumber(value) : formatNumber(value);
  });
}
function setWeek(key, value) {
  $$(`[data-week="${key}"]`).forEach((el) => { el.textContent = formatNumber(value); });
}

/* ---------------- modais / FAQ ---------------- */
function bindTerms() {
  const terms = $("#termsModal");
  const privacy = $("#privacyModal");
  $$("[data-terms]").forEach((a) => a.addEventListener("click", (e) => {
    e.preventDefault();
    terms.hidden = false;
    document.body.style.overflow = "hidden";
  }));
  $$("[data-privacy]").forEach((a) => a.addEventListener("click", (e) => {
    e.preventDefault();
    privacy.hidden = false;
    document.body.style.overflow = "hidden";
  }));
  [terms, privacy].forEach((modal) => {
    if (!modal) return;
    modal.querySelectorAll("[data-close-modal]").forEach((btn) => btn.addEventListener("click", () => {
      modal.hidden = true;
      document.body.style.overflow = "";
    }));
    modal.addEventListener("click", (e) => {
      if (e.target === modal) { modal.hidden = true; document.body.style.overflow = ""; }
    });
  });
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    [terms, privacy].forEach((m) => { if (m && !m.hidden) m.hidden = true; });
    document.body.style.overflow = "";
  });
}

function bindFaq() {
  $$(".faq-item").forEach((item) => {
    item.querySelector(".faq-q").addEventListener("click", () => {
      const open = item.classList.contains("open");
      $$(".faq-item").forEach((i) => i.classList.remove("open"));
      if (!open) item.classList.add("open");
    });
  });
}
