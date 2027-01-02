// ============================================================
// SubNess — Bio Link (modelo, normalização e render compartilhados)
// ============================================================
import { db, ref, get } from "./firebase.js";
import { icon, escapeHtml, sanitizeUrl } from "./ui.js";
import { ACTION_TYPES, ACTION_MAP, actionMeta, normalizeActions } from "./actions.js";

export const BIO_ACCENTS = [
  { id: "emerald", label: "Esmeralda", color: "#17b897" },
  { id: "mint", label: "Menta", color: "#4be0a6" },
  { id: "coral", label: "Coral", color: "#ff7a59" },
  { id: "gold", label: "Dourado", color: "#f4c35a" },
  { id: "sky", label: "Céu", color: "#5ab8ff" },
  { id: "violet", label: "Violeta", color: "#a78bfa" },
  { id: "rose", label: "Rosa", color: "#ff6f9f" }
];

export const BIO_BACKGROUNDS = [
  { id: "aurora", label: "Aurora SubNess" },
  { id: "fundo-1", label: "Fundo 1" },
  { id: "fundo-2", label: "Fundo 2" },
  { id: "fundo-3", label: "Fundo 3" },
  { id: "fundo-4", label: "Fundo 4" },
  { id: "fundo-5", label: "Fundo 5" },
  { id: "fundo-6", label: "Fundo 6" }
];

export const BIO_ICON_OPTIONS = [
  "link2", "youtube", "instagram", "tiktok", "telegram", "whatsapp", "discord", "twitter",
  "twitch", "kick", "facebook", "spotify", "globe", "play", "heart", "download", "book",
  "gift", "star", "music", "gamepad", "send", "message", "chat", "sparkles", "bolt", "flame"
];

export const BIO_KINDS = [
  { id: "link", label: "Link direto", desc: "O card abre o destino escolhido na hora.", icon: "external" },
  { id: "page", label: "Página de detalhe", desc: "Abre uma página com título, descrição, ações e botão continuar.", icon: "file" }
];

export const BIO_LIMITS = {
  buttons: 24,
  actions: 6,
  extras: 8,
  title: 70,
  subtitle: 110,
  description: 600,
  divider: 40,
  tagline: 140
};

let seq = 0;
export function bioId(prefix = "b") {
  seq += 1;
  return `${prefix}_${Date.now().toString(36)}${seq.toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

function clampText(value, max) {
  return String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
}

function clampBlock(value, max) {
  return String(value ?? "").replace(/\r\n/g, "\n").trim().slice(0, max);
}

function validAccent(color) {
  return /^#[0-9a-f]{6}$/i.test(String(color || "")) ? String(color).toLowerCase() : "#17b897";
}

export function normalizeHandle(value) {
  return String(value || "").replace(/^@/, "").trim().toLowerCase();
}

// Chave segura do índice no RTDB (o RTDB não aceita "." em chaves de caminho)
export function bioHandleKey(handle) {
  return encodeURIComponent(normalizeHandle(handle)).replace(/\./g, "%2E");
}

// Avatar aceita http(s) ou a foto de perfil em data URL (gerada pelo painel)
function avatarSrc(value) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  if (/^data:image\/(?:png|jpe?g|webp|gif);base64,[a-z0-9+/=]+$/i.test(raw)) return raw.length <= 400000 ? raw : "";
  return sanitizeUrl(raw).slice(0, 500);
}

function cssUrl(url) {
  // evita quebrar a string/regra CSS dentro do style inline
  return String(url || "").replace(/['"\\()\s]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase().padStart(2, "0"));
}

export function normalizeExtra(raw = {}) {
  const url = sanitizeUrl(raw.url || "");
  return {
    id: String(raw.id || bioId("x")).replace(/[^a-z0-9_]/gi, "").slice(0, 32) || bioId("x"),
    kind: raw.kind === "tutorial" ? "tutorial" : "download",
    title: clampText(raw.title, 60),
    subtitle: clampText(raw.subtitle, 90),
    url
  };
}

export function normalizeBioButton(raw = {}) {
  const kind = raw.kind === "page" ? "page" : "link";
  const meta = ACTION_MAP[raw.actionType] || null;
  const iconName = BIO_ICON_OPTIONS.includes(raw.icon) ? raw.icon : (kind === "page" ? "file" : (meta?.icon || "link2"));
  return {
    id: String(raw.id || bioId("b")).replace(/[^a-z0-9_]/gi, "").slice(0, 32) || bioId("b"),
    kind,
    title: clampText(raw.title, BIO_LIMITS.title),
    subtitle: clampText(raw.subtitle, BIO_LIMITS.subtitle),
    icon: iconName,
    color: validAccent(raw.color || "#17b897"),
    url: sanitizeUrl(raw.url || ""),
    destination: sanitizeUrl(raw.destination || ""),
    description: clampBlock(raw.description, BIO_LIMITS.description),
    continueLabel: clampText(raw.continueLabel, 40),
    actions: normalizeActions(raw.actions).map((a) => ({ ...a, url: sanitizeUrl(a.url) })).slice(0, BIO_LIMITS.actions),
    extras: Array.isArray(raw.extras) ? raw.extras.map(normalizeExtra).filter((x) => x.url).slice(0, BIO_LIMITS.extras) : []
  };
}

export const BIO_DEFAULTS = {
  displayName: "",
  tagline: "",
  divider: "Meus links",
  verified: false,
  avatar: "",
  showContinue: true,
  continueLabel: "Continuar",
  continueMode: "first", // first | url
  continueUrl: "",
  effect: true,
  layout: { profile: "row", buttons: "list" },
  theme: { accent: "#17b897", background: "aurora", customBg: "", radius: 16, dark: true }
};

export function normalizeBio(raw = {}, fallback = {}) {
  const src = raw && typeof raw === "object" ? raw : {};
  const lay = src.layout && typeof src.layout === "object" ? src.layout : {};
  const th = src.theme && typeof src.theme === "object" ? src.theme : {};
  const bgOk = BIO_BACKGROUNDS.some((b) => b.id === th.background) ? th.background : "aurora";
  const radius = Number(th.radius);
  const buttons = Array.isArray(src.buttons)
    ? src.buttons.map(normalizeBioButton)
    : Object.values(src.buttons || {}).map(normalizeBioButton);
  const seen = new Set();
  const uniqueButtons = [];
  buttons.forEach((b) => {
    if (seen.has(b.id)) b.id = bioId("b");
    if (uniqueButtons.length < BIO_LIMITS.buttons) {
      seen.add(b.id);
      uniqueButtons.push(b);
    }
  });
  return {
    uid: String(src.uid || fallback.uid || ""),
    handle: normalizeHandle(src.handle || fallback.handle || ""),
    displayName: clampText(src.displayName || fallback.name || "", 48),
    tagline: clampBlock(src.tagline ?? fallback.bio ?? "", BIO_LIMITS.tagline),
    divider: clampText(src.divider ?? BIO_DEFAULTS.divider, BIO_LIMITS.divider) || BIO_DEFAULTS.divider,
    verified: Boolean(src.verified),
    avatar: avatarSrc(src.avatar) || avatarSrc(fallback.avatar),
    showContinue: src.showContinue !== false,
    continueLabel: clampText(src.continueLabel || BIO_DEFAULTS.continueLabel, 40) || BIO_DEFAULTS.continueLabel,
    continueMode: src.continueMode === "url" ? "url" : "first",
    continueUrl: sanitizeUrl(src.continueUrl || ""),
    effect: src.effect !== false,
    layout: {
      profile: lay.profile === "stack" ? "stack" : "row",
      buttons: lay.buttons === "grid" ? "grid" : "list"
    },
    theme: {
      accent: validAccent(th.accent),
      background: bgOk,
      customBg: sanitizeUrl(th.customBg || ""),
      radius: Number.isFinite(radius) ? Math.min(28, Math.max(6, radius)) : 16
    },
    buttons: uniqueButtons,
    updatedAt: Number(src.updatedAt) || 0
  };
}

export function emptyBio(user = {}) {
  return normalizeBio({
    uid: user.uid || "",
    handle: user.handle || "",
    displayName: user.name || "",
    tagline: user.bio || "",
    avatar: "",
    buttons: []
  }, { ...user, avatar: "" });
}

/* ---------------- URLs públicas ---------------- */
export function bioPublicUrl(handle, buttonId = "") {
  const base = new URL("bio.html", location.href);
  base.search = "";
  base.hash = "";
  const u = normalizeHandle(handle);
  if (u) base.searchParams.set("u", u);
  if (buttonId) base.searchParams.set("b", buttonId);
  return base.toString();
}

export async function resolveBio(slug) {
  const key = normalizeHandle(slug);
  if (!key) return null;
  let uid = "";
  let indexed = false;
  let user = {};
  try {
    const m = await get(ref(db, `bioHandles/${bioHandleKey(key)}`));
    if (m.exists()) {
      uid = String(m.val() || "");
      indexed = Boolean(uid);
    }
  } catch (err) {
    console.warn("bioHandles:", err);
  }
  if (uid) {
    let userRead = false;
    try {
      const us = await get(ref(db, `users/${uid}`));
      userRead = true;
      if (us.exists()) user = us.val() || {};
    } catch { /* noop */ }
    // índice antigo: o criador já trocou de @ ou a conta não existe mais
    if (indexed && userRead && normalizeHandle(user.handle) !== key) uid = "";
  }
  if (!uid) {
    user = {};
    try {
      const usersSnap = await get(ref(db, "users"));
      const users = usersSnap.val() || {};
      const found = Object.entries(users).find(([, u]) => normalizeHandle(u?.handle) === key);
      if (found) {
        uid = String(found[1]?.uid || found[0]);
        user = found[1] || {};
      }
    } catch (err) {
      console.warn("users:", err);
    }
  }
  if (!uid) return null;
  const snap = await get(ref(db, `bios/${uid}`));
  if (!snap.exists()) return null;
  const bio = normalizeBio(snap.val(), { handle: key, ...user, uid });
  // o handle resolvido é a fonte da verdade para a URL pública atual
  bio.handle = key;
  return bio;
}

/* ---------------- helpers de render ---------------- */
export function bioAvatarHtml(bio, size = 96, cls = "") {
  const name = bio.displayName || bio.handle || "Criador";
  const av = avatarSrc(bio.avatar || "");
  const initial = escapeHtml((String(name).trim()[0] || "S").toUpperCase());
  // a inicial fica atrás da imagem: se a foto falhar ao carregar, o avatar não fica vazio
  const img = av ? `<img src="${escapeHtml(av)}" alt="${escapeHtml(name)}" loading="lazy" onerror="this.remove()">` : "";
  return `<span class="bio-avatar ${av ? "" : "bio-avatar-fallback "}${cls}" style="--av-size:${size}px"><span class="bio-avatar-initial">${initial}</span>${img}</span>`;
}

export function bioBgStyle(bio) {
  const { background, customBg } = bio.theme;
  if (customBg) return `background-image:linear-gradient(180deg, rgba(4,10,11,.72), rgba(4,10,11,.9)), url('${cssUrl(customBg)}')`;
  if (/^fundo-[1-6]$/.test(background)) {
    return `background-image:linear-gradient(180deg, rgba(4,10,11,.66), rgba(4,10,11,.9)), url('assets/img/${background}.jpg')`;
  }
  return "";
}

export function bioShellClass(bio) {
  const bg = bio.theme.customBg ? "custom" : bio.theme.background;
  return `bio-shell bio-bg-${bg}`;
}

export function bioButtonHref(bio, btn, { preview = false } = {}) {
  if (preview) return "#";
  if (btn.kind === "page") return bioPublicUrl(bio.handle, btn.id);
  return btn.url || "#";
}

export function renderBioButton(bio, btn, { preview = false, index = 0 } = {}) {
  const href = bioButtonHref(bio, btn, { preview });
  const ext = btn.kind === "link" && btn.url && !preview ? ` target="_blank" rel="noopener noreferrer"` : "";
  const previewAttr = preview ? ` data-bio-preview="${escapeHtml(btn.id)}"` : "";
  const colors = btn.color || bio.theme.accent;
  return `
    <a class="bio-btn ${btn.kind === "page" ? "is-page" : "is-link"}" href="${escapeHtml(href)}"${ext}${previewAttr}
       style="--bb-color:${escapeHtml(colors)}; --bb-delay:${Math.min(index * 45, 500)}ms"
       data-bio-button="${escapeHtml(btn.id)}">
      <span class="bb-icon">${icon(btn.icon || "link2", 20)}</span>
      <span class="bb-text">
        <b>${escapeHtml(btn.title || "Sem título")}</b>
        ${btn.subtitle ? `<small>${escapeHtml(btn.subtitle)}</small>` : ""}
      </span>
      ${btn.kind === "page" ? `<span class="bb-badge">${icon("layers", 11)} <span>detalhes</span></span>` : ""}
      <span class="bb-arrow">${icon("arrowRight", 17)}</span>
    </a>`;
}

export function bioContinueTarget(bio) {
  if (bio.continueMode === "url" && bio.continueUrl) return { href: bio.continueUrl, external: true };
  const first = bio.buttons[0];
  if (!first) return null;
  if (first.kind === "page") return { href: bioPublicUrl(bio.handle, first.id), external: false };
  if (first.url) return { href: first.url, external: true };
  return null;
}

export function renderBioMain(bio, { preview = false } = {}) {
  const accent = bio.theme.accent;
  const radius = bio.theme.radius;
  const buttons = bio.buttons;
  const bgStyle = bioBgStyle(bio);
  const target = bioContinueTarget(bio);
  const continueHref = preview ? "#" : (target?.href || "#");
  const continueExt = target?.external && !preview ? ` target="_blank" rel="noopener noreferrer"` : "";

  return `
    <div class="${bioShellClass(bio)}" data-bio-layout="profile-${bio.layout.profile} buttons-${bio.layout.buttons}"
         style="--bio-accent:${escapeHtml(accent)}; --bio-radius:${radius}px; ${bgStyle}">
      <div class="bio-atmos" aria-hidden="true">
        <span class="ba-orb o1"></span>
        <span class="ba-orb o2"></span>
        <span class="ba-grid"></span>
        ${bio.effect ? `<span class="ba-petals">${Array.from({ length: 9 }, (_, i) => `<i style="--i:${i}"></i>`).join("")}</span>` : ""}
      </div>
      <main class="bio-card">
        <header class="bio-profile">
          <div class="bio-avatar-wrap">
            ${bioAvatarHtml(bio, 92)}
            ${bio.verified ? `<span class="bio-verified" title="Perfil verificado">${icon("seal", 22)}</span>` : ""}
          </div>
          <div class="bio-ident">
            <h1 class="bio-name">
              <span>${escapeHtml(bio.displayName || bio.handle || "Criador")}</span>
              ${bio.verified ? `<span class="bio-name-seal" aria-label="Verificado">${icon("seal", 16)}</span>` : ""}
            </h1>
            <span class="bio-handle">@${escapeHtml(bio.handle || "criador")}</span>
            ${bio.tagline ? `<p class="bio-tagline">${escapeHtml(bio.tagline)}</p>` : ""}
          </div>
        </header>

        <div class="bio-divider"><span></span><b>${escapeHtml(bio.divider || "Meus links")}</b><span></span></div>

        ${buttons.length ? `
        <nav class="bio-buttons" aria-label="Links">
          ${buttons.map((b, i) => renderBioButton(bio, b, { preview, index: i })).join("")}
        </nav>` : `
        <div class="bio-empty">
          <span class="be-ic">${icon("link2", 22)}</span>
          <b>Nenhum link por aqui ainda</b>
          <p>${preview ? "Adicione seu primeiro botão na aba Conteúdo para vê-lo aqui." : "Este criador ainda está montando a página."}</p>
        </div>`}

        ${bio.showContinue && target ? `
        <a class="bio-continue" href="${escapeHtml(continueHref)}"${continueExt} ${preview ? `data-bio-preview="continue"` : ""}>
          <span>${escapeHtml(bio.continueLabel || "Continuar")}</span>
          ${icon("arrowRight", 18)}
        </a>` : ""}

        <footer class="bio-foot">
          <span class="bf-brand">${icon("bolt", 12)} SubNess</span>
          <span class="bf-copy">© 2026 SubNess</span>
        </footer>
      </main>
    </div>`;
}

export function renderBioDetail(bio, btn, { preview = false } = {}) {
  const accent = bio.theme.accent;
  const radius = bio.theme.radius;
  const backHref = preview ? "#" : bioPublicUrl(bio.handle);
  const downloads = btn.extras.filter((x) => x.kind === "download");
  const tutorials = btn.extras.filter((x) => x.kind === "tutorial");
  const renderExtras = (list, title, ic) => list.length ? `
    <section class="bd-extras">
      <h2>${icon(ic, 15)} ${title}</h2>
      <div class="bd-extra-list">
        ${list.map((x) => `
          <a class="bd-extra" href="${escapeHtml(x.url)}" target="_blank" rel="noopener noreferrer"${preview ? ` data-bio-preview="extra"` : ""}>
            <span class="be-ic">${icon(ic === "download" ? "download" : "book", 17)}</span>
            <span class="be-txt"><b>${escapeHtml(x.title || title)}</b>${x.subtitle ? `<small>${escapeHtml(x.subtitle)}</small>` : ""}</span>
            <span class="be-arrow">${icon("arrowRight", 15)}</span>
          </a>`).join("")}
      </div>
    </section>` : "";

  return `
    <div class="${bioShellClass(bio)} bio-detail-shell" data-bio-layout="detail"
         style="--bio-accent:${escapeHtml(accent)}; --bio-radius:${radius}px; ${bioBgStyle(bio)}">
      <div class="bio-atmos" aria-hidden="true">
        <span class="ba-orb o1"></span>
        <span class="ba-orb o2"></span>
        <span class="ba-grid"></span>
        ${bio.effect ? `<span class="ba-petals">${Array.from({ length: 7 }, (_, i) => `<i style="--i:${i}"></i>`).join("")}</span>` : ""}
      </div>
      <div class="bd-card">
        <header class="bd-head">
          <a class="bd-back" href="${escapeHtml(backHref)}" ${preview ? `data-bio-preview="back"` : ""}>${icon("arrowLeft", 17)} <span>Bio</span></a>
          <div class="bd-ident">
            ${bioAvatarHtml(bio, 48, "bd-avatar")}
            <div class="bd-ident-txt">
              <b>${escapeHtml(bio.displayName || bio.handle || "Criador")} ${bio.verified ? `<span class="bd-seal">${icon("seal", 13)}</span>` : ""}</b>
              <span>@${escapeHtml(bio.handle || "criador")}</span>
            </div>
          </div>
          <span class="bd-head-space" aria-hidden="true"></span>
        </header>

        <main class="bd-main">
          <span class="bd-eyebrow" style="--bb-color:${escapeHtml(btn.color || accent)}">${icon(btn.icon || "file", 13)} ${escapeHtml(btn.subtitle || "Conteúdo exclusivo")}</span>
          <h1 class="bd-title">${escapeHtml(btn.title || "Sem título")}</h1>
          ${btn.description ? `<p class="bd-desc">${escapeHtml(btn.description)}</p>` : ""}

          ${btn.actions.length ? `
          <section class="bd-steps" aria-label="Ações necessárias">
            <div class="bd-steps-head">
              <span>${icon("lock", 13)} Complete as ações para liberar</span>
              <b id="bdProgress">0/${btn.actions.length}</b>
            </div>
            <div class="bd-step-list" id="bdStepList">
              ${btn.actions.map((a, i) => {
                const meta = actionMeta(a.type);
                return `
                <div class="bd-step" data-step="${i}" data-url="${escapeHtml(a.url)}" data-seconds="${Number(a.seconds) || meta.seconds}" data-type="${escapeHtml(a.type)}">
                  <span class="bs-ic" style="--sc:${escapeHtml(meta.color)}">${icon(meta.icon, 19)}</span>
                  <span class="bs-txt">
                    <b>${escapeHtml(a.label || meta.label)}</b>
                    <small>${escapeHtml(meta.platform)} · aguarde ${Number(a.seconds) || meta.seconds}s após abrir</small>
                  </span>
                  <button class="bs-go" type="button" data-step-go${preview ? ` data-bio-preview="step"` : ""}>${icon("external", 14)} <span>Abrir</span></button>
                  <span class="bs-timer" aria-hidden="true"></span>
                </div>`;
              }).join("")}
            </div>
          </section>` : ""}

          <div class="bd-cta">
            <a class="bd-continue ${btn.actions.length ? "is-locked" : ""}" id="bdContinue"
               data-destination="${escapeHtml(btn.destination || "")}"
               ${btn.actions.length ? `aria-disabled="true"` : (btn.destination && !preview ? `href="${escapeHtml(btn.destination)}" target="_blank" rel="noopener noreferrer"` : `href="#"`)}
               ${preview ? `data-bio-preview="destination"` : ""}>
              <span class="bdc-label">${icon("lock", 16)} <span>${btn.actions.length ? "Complete as ações acima" : escapeHtml(btn.continueLabel || bio.continueLabel || "Continuar")}</span></span>
              <span class="bdc-arrow">${icon("arrowRight", 18)}</span>
            </a>
            ${btn.actions.length ? `<button class="bd-reveal" id="bdReveal" type="button" hidden>${icon("unlock", 15)} <span>${escapeHtml(btn.continueLabel || bio.continueLabel || "Continuar")}</span> ${icon("arrowRight", 16)}</button>` : ""}
            <p class="bd-cta-note">${icon("shieldCheck", 12)} <span>Link liberado com segurança pelo SubNess</span></p>
          </div>

          ${renderExtras(downloads, "Downloads", "download")}
          ${renderExtras(tutorials, "Tutoriais", "book")}

          <a class="bd-voltar" href="${escapeHtml(backHref)}" ${preview ? `data-bio-preview="back"` : ""}>${icon("arrowLeft", 15)} <span>Voltar para Bio</span></a>

          <footer class="bio-foot">
            <span class="bf-brand">${icon("bolt", 12)} SubNess</span>
            <span class="bf-copy">© 2026 SubNess</span>
          </footer>
        </main>
      </div>
    </div>`;
}

export { ACTION_TYPES };
