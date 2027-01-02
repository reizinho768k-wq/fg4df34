// ============================================================
// SubNess — chat privado de suporte / denúncias com o admin
// ============================================================
import { db, ref, update, push, onValue, query, limitToLast } from "./firebase.js";
import { getSession, getUser } from "./auth.js";
import { $, icon, toast, escapeHtml, firstName, randomId } from "./ui.js";

const VISITOR_KEY = "subness.chat.visitor";
const CHAT_KEY = "subness.chat.id";
const MAX_LEN = 1500;

let root = null;
let unsubMessages = null;
let unsubMeta = null;
let activeChatId = "";
let activeProfile = null;
let activePreset = null;
let lastCount = 0;
let lastSeenAdminAt = 0;
let sending = false;
let busyOpening = false;
let openToken = 0;
let lastFocused = null;

/* ---------------- identidade do visitante ---------------- */
function readVisitor() {
  try {
    const data = JSON.parse(localStorage.getItem(VISITOR_KEY) || "null");
    if (data && data.name && data.email && data.phone) return data;
  } catch { /* noop */ }
  return null;
}

function saveVisitor(profile) {
  try { localStorage.setItem(VISITOR_KEY, JSON.stringify(profile)); } catch { /* noop */ }
}

function visitorChatId() {
  let id = "";
  try { id = localStorage.getItem(CHAT_KEY) || ""; } catch { id = ""; }
  if (!/^c_[a-z0-9]{8,}$/i.test(id)) {
    id = `c_${randomId(16)}`;
    try { localStorage.setItem(CHAT_KEY, id); } catch { /* noop */ }
  }
  return id;
}

function onlyDigits(value = "") {
  return String(value).replace(/\D+/g, "");
}

function validPhone(value = "") {
  const digits = onlyDigits(value);
  return digits.length >= 10 && digits.length <= 15;
}

export function normalizePhone(value = "") {
  const d = onlyDigits(value).slice(0, 15);
  if (!d) return "";
  if (d.length <= 2) return `(${d}`;
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, d.length - 4)}-${d.slice(d.length - 4)}`;
  if (d.length <= 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7, 11)}`;
  return `+${d.slice(0, 2)} ${d.slice(2, 4)} ${d.slice(4, 9)}-${d.slice(9)}`;
}

/* ---------------- estrutura do modal ---------------- */
function ensureRoot() {
  if (root && document.body.contains(root)) return root;
  root = document.createElement("div");
  root.className = "chat-root";
  root.id = "snChatRoot";
  root.hidden = true;
  root.innerHTML = `
    <div class="chat-backdrop" data-chat-close></div>
    <section class="chat-panel" role="dialog" aria-modal="true" aria-labelledby="chatTitle">
      <header class="chat-head">
        <span class="chat-admin-avatar">${icon("shieldCheck", 18)}<i class="dot online"></i></span>
        <div class="chat-head-info">
          <h3 id="chatTitle">Suporte SubNess</h3>
          <span class="chat-status"><i class="dot pulse"></i> Conversa privada com a administração</span>
        </div>
        <button class="chat-close" type="button" data-chat-close aria-label="Fechar chat">${icon("close", 17)}</button>
      </header>
      <div class="chat-body" id="chatBody"></div>
    </section>`;
  document.body.appendChild(root);
  root.addEventListener("click", (e) => {
    if (e.target.closest("[data-chat-close]")) closeSupportChat();
  });
  return root;
}

function closeListeners() {
  try { unsubMessages?.(); } catch { /* noop */ }
  try { unsubMeta?.(); } catch { /* noop */ }
  unsubMessages = null;
  unsubMeta = null;
}

export function closeSupportChat() {
  openToken++;
  closeListeners();
  if (root) root.hidden = true;
  document.body.classList.remove("chat-open");
  activeChatId = "";
  activeProfile = null;
  lastCount = 0;
  const back = lastFocused;
  lastFocused = null;
  if (back && document.contains(back) && typeof back.focus === "function") {
    try { back.focus({ preventScroll: true }); } catch { /* noop */ }
  }
}

document.addEventListener("keydown", (e) => {
  if (!root || root.hidden) return;
  if (e.key === "Escape") { closeSupportChat(); return; }
  if (e.key !== "Tab") return;
  const focusables = [...root.querySelectorAll('button:not([disabled]), input:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])')]
    .filter((el) => el.getClientRects().length > 0);
  if (!focusables.length) return;
  const first = focusables[0];
  const last = focusables[focusables.length - 1];
  if (!root.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
  else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
});

/* ---------------- abertura pública ---------------- */
function renderOpenError() {
  const body = $("#chatBody");
  if (!body) return;
  body.innerHTML = `<div class="chat-empty">${icon("alert", 24)}<b>Não foi possível abrir a conversa</b><p>Confira sua conexão e tente novamente.</p></div>`;
}

export async function openSupportChat({ preset = null, user = null } = {}) {
  if (busyOpening) return;
  busyOpening = true;
  const token = ++openToken;
  try {
    activePreset = preset && typeof preset === "object" ? preset : null;
    activeProfile = null;
    closeListeners();
    ensureRoot();
    if (root.hidden) {
      const current = document.activeElement;
      lastFocused = current && current !== document.body ? current : null;
    }
    root.hidden = false;
    document.body.classList.add("chat-open");

    // usuário logado (ou sessão salva no navegador)
    let profileUser = user && typeof user === "object" && user.uid ? user : null;
    if (!profileUser) {
      const session = getSession();
      if (session?.uid) {
        try {
          const loaded = await getUser(session.uid);
          if (token !== openToken) return;
          if (loaded && !loaded.blocked) profileUser = loaded;
        } catch { /* segue como visitante */ }
      }
    }
    if (token !== openToken) return;

    try {
      if (profileUser?.uid) {
        activeProfile = {
          uid: profileUser.uid,
          name: profileUser.name || "Criador",
          email: profileUser.email || "",
          phone: profileUser.phone || ""
        };
        const chatId = `u_${profileUser.uid}`;
        await openThread(chatId, activeProfile, { logged: true });
      } else {
        const visitor = readVisitor();
        if (visitor) {
          // visitante que já se identificou antes volta direto para a conversa dele
          activeProfile = visitor;
          await openThread(visitorChatId(), visitor, { logged: false });
        } else {
          renderIdentity(null);
        }
      }
    } catch (err) {
      console.warn("Chat:", err);
      if (token === openToken) renderOpenError();
    }
  } finally {
    busyOpening = false;
  }
}

/* ---------------- etapa 1: identificação ---------------- */
function renderIdentity(saved) {
  const body = $("#chatBody");
  if (!body) return;
  const subject = activePreset?.subject || "";
  body.innerHTML = `
    <div class="chat-identity">
      <div class="ci-intro">
        <span class="ci-ic">${icon("chat", 22)}</span>
        <div>
          <b>${subject ? escapeHtml(subject) : "Fale com a administração"}</b>
          <p>Para abrir uma conversa privada e receber a resposta por aqui, informe seu nome, Gmail e número de telefone.</p>
        </div>
      </div>
      <form class="chat-id-form" id="chatIdForm" novalidate autocomplete="on">
        <div class="field">
          <label for="chatName">Seu nome</label>
          <div class="input-wrap">${icon("user", 16)}<input id="chatName" name="name" type="text" maxlength="60" placeholder="Como podemos te chamar?" value="${escapeHtml(saved?.name || "")}" required></div>
        </div>
        <div class="field">
          <label for="chatEmail">Gmail</label>
          <div class="input-wrap">${icon("mail", 16)}<input id="chatEmail" name="email" type="email" maxlength="120" placeholder="seuemail@gmail.com" value="${escapeHtml(saved?.email || "")}" required></div>
        </div>
        <div class="field">
          <label for="chatPhone">Número de telefone</label>
          <div class="input-wrap">${icon("smartphone", 16)}<input id="chatPhone" name="phone" type="tel" inputmode="tel" maxlength="19" placeholder="(11) 91234-5678" value="${escapeHtml(saved?.phone || "")}" required></div>
        </div>
        <div class="chat-error" id="chatIdError" role="alert"></div>
        <button class="btn btn-primary btn-block" id="chatIdSubmit" type="submit">${icon("message", 17)} Iniciar conversa privada</button>
        <p class="chat-privacy">${icon("lock", 12)} Seus dados são usados apenas para identificar o atendimento. Nada é exibido publicamente.</p>
      </form>
    </div>`;

  const form = $("#chatIdForm");
  const nameEl = $("#chatName");
  const emailEl = $("#chatEmail");
  const phoneEl = $("#chatPhone");
  const errorEl = $("#chatIdError");

  phoneEl?.addEventListener("input", () => {
    const pos = phoneEl.selectionStart === phoneEl.value.length;
    phoneEl.value = normalizePhone(phoneEl.value);
    if (pos) phoneEl.setSelectionRange(phoneEl.value.length, phoneEl.value.length);
  });

  [nameEl, emailEl, phoneEl].forEach((el) => el?.addEventListener("input", () => errorEl?.classList.remove("show")));
  setTimeout(() => (saved ? form?.querySelector("button[type=submit]") : nameEl)?.focus(), 80);

  form?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = String(nameEl.value || "").trim();
    const email = String(emailEl.value || "").trim().toLowerCase();
    const phone = normalizePhone(phoneEl.value);
    const fail = (msg) => {
      if (errorEl) { errorEl.textContent = msg; errorEl.classList.add("show"); }
    };
    if (name.length < 2) return fail("Digite seu nome (pelo menos 2 caracteres).");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return fail("Digite um Gmail válido, ex.: seuemail@gmail.com.");
    if (!validPhone(phone)) return fail("Digite um número de telefone com DDD.");

    const btn = $("#chatIdSubmit");
    if (btn) { btn.disabled = true; btn.innerHTML = `<span class="spin"></span><span>Abrindo conversa...</span>`; }
    const profile = { name, email, phone, visitor: true };
    saveVisitor(profile);
    activeProfile = profile;
    try {
      await openThread(visitorChatId(), profile, { logged: false });
    } catch (err) {
      console.error("Chat:", err);
      if (btn) { btn.disabled = false; btn.innerHTML = `${icon("message", 17)} Iniciar conversa privada`; }
      fail("Não foi possível abrir a conversa agora. Verifique sua conexão e tente novamente.");
    }
  });
}

/* ---------------- etapa 2: conversa ---------------- */
async function openThread(chatId, profile, { logged }) {
  activeChatId = chatId;
  lastCount = 0;
  lastSeenAdminAt = 0;
  closeListeners();
  renderThreadShell(profile, logged);

  const showLoadError = () => {
    const box = $("#chatMsgs");
    if (box && !box.querySelector(".chat-row, .chat-empty")) {
      box.innerHTML = `<div class="chat-empty">${icon("alert", 22)}<b>Não foi possível carregar as mensagens</b><p>Confira sua conexão e tente novamente.</p></div>`;
    }
  };

  try {
    const metaRef = ref(db, `chats/${chatId}/messages`);
    unsubMessages = onValue(query(metaRef, limitToLast(250)), (snap) => {
      const val = snap.val() || {};
      const list = Object.entries(val)
        .map(([id, m]) => ({ id, ...(m || {}) }))
        .sort((a, b) => (Number(a.at) || 0) - (Number(b.at) || 0));
      renderMessages(list, profile);
      let lastAdminAt = 0;
      list.forEach((m) => { if (m.from === "admin" && (Number(m.at) || 0) > lastAdminAt) lastAdminAt = Number(m.at) || 0; });
      if (lastAdminAt > lastSeenAdminAt) {
        lastSeenAdminAt = lastAdminAt;
        update(ref(db, `chats/${chatId}`), { unreadUser: false, userSeenAt: Date.now() }).catch(() => {});
      }
    }, (err) => {
      console.warn("Chat listener:", err);
      showLoadError();
    });
  } catch (err) {
    console.warn("Chat listener:", err);
    showLoadError();
  }

  const form = $("#chatForm");
  const input = $("#chatInput");
  const text = activePreset?.message || "";
  if (input && text) {
    input.value = text;
    autosize(input);
    setTimeout(() => input.focus(), 120);
  } else {
    setTimeout(() => input?.focus({ preventScroll: true }), 100);
  }
  if (input) {
    input.addEventListener("input", () => autosize(input));
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        form?.requestSubmit();
      }
    });
  }
  form?.addEventListener("submit", (e) => {
    e.preventDefault();
    sendMessage(profile, logged);
  });
}

function renderThreadShell(profile, logged) {
  const body = $("#chatBody");
  if (!body) return;
  const subject = activePreset?.subject || "";
  const label = logged ? `Conectado como ${escapeHtml(firstName(profile.name))}` : `Atendimento de ${escapeHtml(firstName(profile.name))}`;
  body.innerHTML = `
    <div class="chat-thread">
      ${subject ? `<div class="chat-subject">${icon("alert", 13)} <span>${escapeHtml(subject)}</span></div>` : ""}
      <div class="chat-msgs" id="chatMsgs" aria-live="polite">
        <div class="chat-intro-note">
          <span class="cin-ic">${icon("shieldCheck", 15)}</span>
          <div><b>${label}</b><p>Envie sua mensagem abaixo. A administração responde por este mesmo chat — mantenha esta página salva para acompanhar.</p></div>
        </div>
      </div>
      <form class="chat-compose" id="chatForm" novalidate>
        <textarea id="chatInput" rows="1" maxlength="${MAX_LEN}" placeholder="Escreva sua mensagem..." aria-label="Mensagem"></textarea>
        <button class="chat-send" id="chatSend" type="submit" aria-label="Enviar mensagem">${icon("send", 17)}</button>
      </form>
      <div class="chat-foot-note">${icon("lock", 11)} Conversa privada · respostas da administração SubNess</div>
    </div>`;
}

function timeOf(ts) {
  try {
    return new Date(Number(ts) || Date.now()).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  } catch { return ""; }
}

function dayOf(ts) {
  try {
    return new Date(Number(ts) || Date.now()).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });
  } catch { return ""; }
}

function renderMessages(list, profile) {
  const box = $("#chatMsgs");
  if (!box) return;
  const nearBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 140;
  const html = [];
  let lastDay = "";
  list.forEach((m) => {
    const from = m.from === "admin" ? "admin" : "user";
    const day = dayOf(m.at);
    if (day !== lastDay) {
      html.push(`<div class="chat-day"><span>${escapeHtml(day)}</span></div>`);
      lastDay = day;
    }
    html.push(`
      <div class="chat-row ${from}">
        ${from === "admin" ? `<span class="chat-bubble-ic">${icon("shieldCheck", 13)}</span>` : ""}
        <div class="chat-bubble">
          <div class="chat-bubble-text">${escapeHtml(m.text || "")}</div>
          <span class="chat-bubble-time">${from === "admin" ? "Suporte · " : ""}${escapeHtml(timeOf(m.at))}</span>
        </div>
      </div>`);
  });
  const changed = list.length !== lastCount;
  lastCount = list.length;
  const intro = box.querySelector(".chat-intro-note");
  const introHtml = intro
    ? intro.outerHTML
    : `<div class="chat-intro-note"><span class="cin-ic">${icon("shieldCheck", 15)}</span><div><b>${profile?.name ? `Atendimento de ${escapeHtml(firstName(profile.name))}` : "Suporte SubNess"}</b><p>Esta conversa é privada entre você e a administração.</p></div></div>`;
  box.innerHTML = introHtml + html.join("");
  if (nearBottom || changed) {
    requestAnimationFrame(() => { box.scrollTop = box.scrollHeight; });
  }
}

async function sendMessage(profile, logged) {
  if (sending || !activeChatId) return;
  const input = $("#chatInput");
  const btn = $("#chatSend");
  const text = String(input?.value || "").trim();
  if (!text) { input?.focus(); return; }
  if (text.length > MAX_LEN) { toast("Mensagem muito longa", `Limite de ${MAX_LEN} caracteres.`, "warn"); return; }

  sending = true;
  if (btn) btn.disabled = true;
  const chatId = activeChatId;
  const now = Date.now();
  try {
    const isFirst = lastCount === 0;
    if (isFirst) {
      const meta = {
        id: chatId,
        uid: logged ? (profile.uid || "") : "",
        name: profile.name || "Visitante",
        email: profile.email || "",
        phone: profile.phone || "",
        visitor: !logged,
        subject: activePreset?.subject || "Suporte",
        source: activePreset?.source || (logged ? "painel" : "site"),
        createdAt: now,
        needsAdmin: true
      };
      await update(ref(db, `chats/${chatId}`), meta);
    }
    await push(ref(db, `chats/${chatId}/messages`), {
      from: "user",
      name: profile.name || "Visitante",
      text,
      at: now
    });
    await update(ref(db, `chats/${chatId}`), {
      lastMessage: text.slice(0, 160),
      lastFrom: "user",
      updatedAt: now,
      needsAdmin: true,
      unreadAdmin: true,
      ...(activePreset?.subject ? { subject: activePreset.subject, source: activePreset.source || "site" } : {})
    });
    if (input && input.value.trim() === text) { input.value = ""; autosize(input); }
  } catch (err) {
    console.error("Chat send:", err);
    toast("Não foi possível enviar", "Verifique sua conexão e tente novamente.", "error");
  } finally {
    sending = false;
    if (btn) btn.disabled = false;
    input?.focus();
  }
}

function autosize(el) {
  el.style.height = "auto";
  el.style.height = `${Math.min(120, Math.max(42, el.scrollHeight))}px`;
}
