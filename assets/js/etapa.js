// ============================================================
// SubNess — editor de link (etapa.html)
// ============================================================
import { db, ref, get, set, update, push } from "./firebase.js";
import { requireUser, hashPassword } from "./auth.js";
import {
  $, $$, icon, hydrateIcons, toast, reportError, escapeHtml, firstName,
  sanitizeUrl, hostOf, absoluteLink, copyText, setLoading, formatNumber
} from "./ui.js";
import { ACTION_TYPES, actionMeta, actionLabel, normalizeActions } from "./actions.js";
import { openSupportChat } from "./chat.js";

/* ---------------- templates ---------------- */
const TEMPLATES = [
  {
    id: "youtube", name: "YouTube Pro", tag: "Mais usado", icon: "youtube", color: "#ff8d6f",
    accent: "#ff2b3d", accent2: "#ff9d5c", background: "fundo-2", effects: "none",
    buttonLabel: "Desbloquear conteúdo", desc: "Inscrever, curtir e comentar",
    actions: ["youtube_sub", "youtube_like", "youtube_comment"]
  },
  {
    id: "gamer", name: "Gamer Neon", tag: "Gamers", icon: "gamepad", color: "#f0c37a",
    accent: "#d69a45", accent2: "#4be0a6", background: "fundo-4", effects: "sparks",
    buttonLabel: "Entrar no lobby", desc: "Canal, Discord e TikTok",
    actions: ["youtube_sub", "discord_join", "tiktok_follow"]
  },
  {
    id: "anime", name: "Anime Night", tag: "Anime", icon: "sparkles", color: "#ff9ec7",
    accent: "#ff3d8f", accent2: "#d69a45", background: "fundo-1", effects: "petals",
    buttonLabel: "Liberar episódio", desc: "YouTube, Instagram e TikTok",
    actions: ["youtube_sub", "instagram_follow", "tiktok_follow"]
  },
  {
    id: "samurai", name: "Samurai Gold", tag: "Premium", icon: "crown", color: "#ffdf9a",
    accent: "#f4c35a", accent2: "#ff9d5c", background: "fundo-5", effects: "petals",
    buttonLabel: "Abrir recompensa", desc: "Visual dourado e exclusivo",
    actions: ["youtube_sub", "youtube_like", "web_visit"]
  },
  {
    id: "influencer", name: "Influencer", tag: "Redes sociais", icon: "instagram", color: "#ff9d5c",
    accent: "#ff7a5c", accent2: "#ff7a59", background: "fundo-6", effects: "none",
    buttonLabel: "Desbloquear agora", desc: "Instagram, TikTok e X",
    actions: ["instagram_follow", "tiktok_follow", "twitter_follow"]
  }
];

const STEPS = [
  { id: "content", label: "Conteúdo" },
  { id: "actions", label: "Ações" },
  { id: "templates", label: "Templates" },
  { id: "style", label: "Estilo" },
  { id: "background", label: "Fundo" },
  { id: "review", label: "Revisar" }
];

const MODE_LABEL = { url: "Link direto", anti: "Anti-burla+", protected: "Protegido" };

/* ---------------- estado ---------------- */
const state = {
  id: null,
  createdAt: null,
  title: "",
  destination: "",
  description: "",
  buttonLabel: "Desbloquear conteúdo",
  mode: "url",
  accessHash: "",
  accessCode: "",
  security: true,
  autoNewVideo: true,
  template: "youtube",
  background: "fundo-2",
  customBackground: "",
  blur: 8,
  overlay: 70,
  accent: "#17b897",
  accent2: "#ff7a59",
  effects: "none",
  active: true,
  actions: []
};

let user = null;
let stepIndex = 0;
let dirty = false;
let saving = false;

const els = {
  form: $("#wizardForm"),
  steps: $("#wizardSteps"),
  bar: $("#wizardBar"),
  stepLabel: $("#stepLabel"),
  stepPct: $("#stepPct"),
  footStep: $("#footStep"),
  prev: $("#prevStep"),
  next: $("#nextStep"),
  publish: $("#publishBtn"),
  status: $("#saveStatus"),
  statusText: $("#saveStatusText"),
  phone: $("#phoneScreen"),
  success: $("#successModal")
};

boot();

async function boot() {
  hydrateIcons();
  $("#reportUserBtn")?.addEventListener("click", () => {
    openSupportChat({
      preset: {
        subject: "Denunciar usuário",
        source: "editor",
        message: "Olá! Quero denunciar um usuário:\n\nUsuário: \nMotivo: "
      }
    }).catch((err) => {
      console.error("Denúncia:", err);
      toast("Suporte indisponível", "Tente novamente em instantes.", "error");
    });
  });
  bindStatic();
  renderCatalog();
  renderTemplates();
  renderActions();
  syncForm();

  user = await requireUser();
  if (!user) return;

  const id = new URLSearchParams(location.search).get("id");
  if (id) {
    await loadLink(id);
  } else {
    setStatus("saved", "Rascunho");
    renderPreview();
    renderReview();
  }
  goStep(0, false);
}

/* ---------------- carregar link existente ---------------- */
async function loadLink(id) {
  try {
    const snap = await get(ref(db, `links/${id}`));
    if (!snap.exists()) {
      toast("Link não encontrado", "Ele pode ter sido excluído. Criando um novo link.", "warn");
      return;
    }
    const link = snap.val();
    if (link.ownerUid !== user.uid && user.role !== "admin") {
      toast("Acesso negado", "Este link pertence a outro criador.", "error");
      setTimeout(() => { location.href = "inicio.html"; }, 1100);
      return;
    }

    state.id = id;
    state.createdAt = link.createdAt || null;
    state.title = link.title || "";
    state.destination = link.destination || "";
    state.description = link.description || "";
    state.buttonLabel = link.buttonLabel || "Desbloquear conteúdo";
    state.mode = link.mode || (link.accessHash ? "protected" : "url");
    state.accessHash = link.accessHash || "";
    state.security = link.security !== false;
    state.autoNewVideo = link.autoNewVideo !== false;
    state.template = link.template || "youtube";
    state.background = /^fundo-[1-6]$/.test(link.background || "") ? link.background : "fundo-2";
    state.customBackground = link.customBackground || "";
    state.blur = Number.isFinite(Number(link.blur)) ? Number(link.blur) : 8;
    state.overlay = Number.isFinite(Number(link.overlay)) ? Number(link.overlay) : 70;
    state.accent = /^#[0-9a-f]{6}$/i.test(link.accent || "") ? link.accent : "#17b897";
    state.accent2 = /^#[0-9a-f]{6}$/i.test(link.accent2 || "") ? link.accent2 : "#ff7a59";
    state.effects = link.effects || "none";
    state.active = link.active !== false;
    state.actions = normalizeActions(link.actions);

    syncForm();
    renderCatalog();
    renderTemplates();
    renderActions();
    renderPreview();
    renderReview();
    setStatus("saved", "Link carregado");
    dirty = false;
  } catch (err) {
    reportError("Não foi possível carregar o link", err);
  }
}

/* ---------------- bindings ---------------- */
function bindStatic() {
  const onInput = (el, fn) => el?.addEventListener("input", () => { fn(el); markDirty(); });
  const onChange = (el, fn) => el?.addEventListener("change", () => { fn(el); markDirty(); });

  onInput($("#titleInput"), (el) => {
    state.title = el.value;
    $("#titleCount").textContent = `${el.value.length}/80`;
    renderPreview();
  });
  onInput($("#destinationInput"), (el) => { state.destination = el.value; renderPreview(); });
  onInput($("#descriptionInput"), (el) => {
    state.description = el.value;
    $("#descCount").textContent = `${el.value.length}/220`;
    renderPreview();
  });

  const setButtonLabel = (value, except) => {
    state.buttonLabel = value.slice(0, 32);
    [$("#buttonLabelInput"), $("#buttonLabelStyle")].forEach((input) => {
      if (input && input !== except) input.value = state.buttonLabel;
    });
    renderPreview();
  };
  onInput($("#buttonLabelInput"), (el) => setButtonLabel(el.value, el));
  onInput($("#buttonLabelStyle"), (el) => setButtonLabel(el.value, el));

  onChange($("#autoVideoInput"), (el) => { state.autoNewVideo = el.checked; });
  onChange($("#securityInput"), (el) => { state.security = el.checked; renderPreview(); });
  onChange($("#effectsInput"), (el) => { state.effects = el.value; renderPreview(); });
  onChange($("#activeInput"), (el) => { state.active = el.checked; renderPreview(); });

  $$("input[name='mode']").forEach((radio) => radio.addEventListener("change", () => {
    state.mode = radio.value;
    updateModeUI();
    renderPreview();
    markDirty();
  }));

  onInput($("#accessCodeInput"), (el) => { state.accessCode = el.value; });

  const range = (id, key, suffix) => {
    const el = $(id);
    el?.addEventListener("input", () => {
      state[key] = Number(el.value);
      $(`${id}Val`).textContent = `${el.value}${suffix}`;
      renderPreview();
      markDirty();
    });
  };
  range("#overlayInput", "overlay", "%");
  range("#blurInput", "blur", "px");

  const color = (id, textId, key) => {
    const picker = $(id);
    const text = $(textId);
    const apply = (value) => {
      if (!/^#[0-9a-f]{6}$/i.test(value)) return;
      state[key] = value.toLowerCase();
      picker.value = state[key];
      text.value = state[key];
      renderPreview();
      markDirty();
    };
    picker?.addEventListener("input", () => apply(picker.value));
    text?.addEventListener("input", () => {
      if (/^#[0-9a-f]{6}$/i.test(text.value)) apply(text.value);
    });
    text?.addEventListener("blur", () => { text.value = state[key]; });
  };
  color("#accentInput", "#accentText", "accent");
  color("#accent2Input", "#accent2Text", "accent2");

  $("#paletteRow")?.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-accent]");
    if (!btn) return;
    state.accent = btn.dataset.accent;
    state.accent2 = btn.dataset.accent2;
    $("#accentInput").value = state.accent;
    $("#accentText").value = state.accent;
    $("#accent2Input").value = state.accent2;
    $("#accent2Text").value = state.accent2;
    renderPreview();
    markDirty();
  });

  $("#backgroundGrid")?.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-bg]");
    if (!btn) return;
    state.background = btn.dataset.bg;
    state.customBackground = "";
    $("#customBgInput").value = "";
    updateBackgroundUI();
    renderPreview();
    markDirty();
  });
  onInput($("#customBgInput"), (el) => {
    state.customBackground = sanitizeUrl(el.value) || el.value;
    renderPreview();
  });

  $("#templateGrid")?.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-template]");
    if (!btn) return;
    applyTemplate(btn.dataset.template);
  });

  $("#actionCatalog")?.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-add-action]");
    if (!btn) return;
    addAction(btn.dataset.addAction);
  });

  $("#selectedActions")?.addEventListener("click", (e) => {
    const row = e.target.closest("[data-index]");
    if (!row) return;
    const i = Number(row.dataset.index);
    if (e.target.closest("[data-remove]")) {
      state.actions.splice(i, 1);
      afterActionsChange(`Ação removida`);
      return;
    }
    if (e.target.closest("[data-move]")) {
      const dir = Number(e.target.closest("[data-move]").dataset.move);
      const j = i + dir;
      if (j < 0 || j >= state.actions.length) return;
      [state.actions[i], state.actions[j]] = [state.actions[j], state.actions[i]];
      afterActionsChange();
    }
  });

  const onActionField = (e) => {
    const input = e.target.closest("[data-field]");
    if (!input) return;
    const row = input.closest("[data-index]");
    if (!row) return;
    const i = Number(row.dataset.index);
    const action = state.actions[i];
    if (!action) return;
    if (input.dataset.field === "url") action.url = input.value;
    if (input.dataset.field === "seconds") action.seconds = Math.min(30, Math.max(3, Number(input.value) || actionMeta(action.type).seconds));
    markDirty();
    renderPreview();
  };
  $("#selectedActions")?.addEventListener("input", onActionField);
  $("#selectedActions")?.addEventListener("change", onActionField);

  $("#clearActions")?.addEventListener("click", () => {
    if (!state.actions.length) return;
    state.actions = [];
    afterActionsChange("Fluxo limpo");
  });

  els.steps?.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-goto-step]");
    if (!btn) return;
    const idx = STEPS.findIndex((s) => s.id === btn.dataset.gotoStep);
    if (idx >= 0) goStep(idx);
  });
  els.prev?.addEventListener("click", () => goStep(stepIndex - 1));
  els.next?.addEventListener("click", nextStep);
  els.publish?.addEventListener("click", publish);
  $("#previewBtn")?.addEventListener("click", openRealPreview);
  $("#previewRealBtn")?.addEventListener("click", openRealPreview);

  $("#copySuccess")?.addEventListener("click", async () => {
    if (!state.id) return;
    await copyText(absoluteLink(state.id));
    toast("Link copiado", "Cole onde quiser para compartilhar.", "success");
  });
  $$("[data-close-success]").forEach((el) => el.addEventListener("click", () => closeSuccess()));
  els.success?.addEventListener("click", (e) => { if (e.target === els.success) closeSuccess(); });
  $("#createAnother")?.addEventListener("click", () => {
    location.href = "etapa.html";
  });

  window.addEventListener("beforeunload", (e) => {
    if (!dirty) return;
    e.preventDefault();
    e.returnValue = "";
  });
}

function markDirty() {
  dirty = true;
  setStatus("dirty", "Alterações não salvas");
  if (STEPS[stepIndex]?.id === "review") renderReview();
}

function setStatus(type, label) {
  if (!els.status) return;
  els.status.classList.remove("dirty", "saved");
  els.status.classList.add(type);
  els.statusText.textContent = label;
}

/* ---------------- etapas ---------------- */
function goStep(index, scroll = true) {
  stepIndex = Math.max(0, Math.min(STEPS.length - 1, index));
  const current = STEPS[stepIndex];
  $$(".step-panel").forEach((p) => p.classList.toggle("active", p.dataset.step === current.id));
  $$(".wstep").forEach((b) => {
    const idx = STEPS.findIndex((s) => s.id === b.dataset.gotoStep);
    b.classList.toggle("active", idx === stepIndex);
    b.classList.toggle("done", idx < stepIndex);
  });
  const pct = Math.round(((stepIndex + 1) / STEPS.length) * 100);
  if (els.bar) els.bar.style.width = `${pct}%`;
  if (els.stepLabel) els.stepLabel.textContent = `Etapa ${stepIndex + 1} de ${STEPS.length} · ${current.label}`;
  if (els.stepPct) els.stepPct.textContent = `${pct}%`;
  if (els.footStep) els.footStep.textContent = `Etapa ${stepIndex + 1} de ${STEPS.length}`;
  if (els.prev) els.prev.disabled = stepIndex === 0;
  if (els.next) {
    els.next.innerHTML = stepIndex === STEPS.length - 1
      ? `${icon("upload", 16)} Publicar link`
      : `Continuar ${icon("arrowRight", 16)}`;
  }
  if (current.id === "review") renderReview();
  if (scroll) window.scrollTo({ top: 0, behavior: "smooth" });
}

function nextStep() {
  if (stepIndex === STEPS.length - 1) { publish(); return; }
  if (stepIndex === 0 && !validateContent()) return;
  if (stepIndex === 1 && !state.actions.length) {
    toast("Adicione uma ação", "O visitante precisa de pelo menos uma ação para desbloquear o link.", "warn");
    return;
  }
  goStep(stepIndex + 1);
}

/* ---------------- validação ---------------- */
function validateContent() {
  if (String(state.title).trim().length < 3) {
    toast("Título muito curto", "Digite um título com pelo menos 3 caracteres.", "warn");
    $("#titleInput")?.focus();
    return false;
  }
  if (!sanitizeUrl(state.destination)) {
    toast("Link de destino inválido", "Cole uma URL pública começando com https://.", "warn");
    $("#destinationInput")?.focus();
    return false;
  }
  return true;
}

function validateAll() {
  if (!validateContent()) { goStep(0); return false; }
  if (!state.actions.length) {
    toast("Nenhuma ação adicionada", "Adicione pelo menos uma ação social ao fluxo.", "warn");
    goStep(1);
    return false;
  }
  const badIndex = state.actions.findIndex((a) => !sanitizeUrl(a.url));
  if (badIndex >= 0) {
    const meta = actionMeta(state.actions[badIndex].type);
    toast("Ação sem link", `Cole o link de "${meta.label}" para continuar.`, "warn");
    goStep(1);
    setTimeout(() => {
      const input = document.querySelector(`.sel-action[data-index="${badIndex}"] [data-field="url"]`);
      input?.focus();
      input?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 180);
    return false;
  }
  if (state.mode === "protected" && !state.accessCode.trim() && !state.accessHash) {
    toast("Código obrigatório", "No modo protegido, defina um código de acesso.", "warn");
    goStep(0);
    setTimeout(() => $("#accessCodeInput")?.focus(), 180);
    return false;
  }
  return true;
}

/* ---------------- catálogo de ações ---------------- */
function renderCatalog() {
  const host = $("#actionCatalog");
  if (!host) return;
  host.innerHTML = ACTION_TYPES.map((a) => {
    const count = state.actions.filter((x) => x.type === a.type).length;
    return `
      <button type="button" class="action-pick ${count ? "has-items" : ""}" data-add-action="${a.type}" style="--ac:${a.color}" title="Adicionar ${escapeHtml(a.label)}">
        <span class="ap-ic">${icon(a.icon, 14)}</span>
        <span class="ap-label">${escapeHtml(a.label)}</span>
        ${count
          ? `<span class="ap-count" aria-label="${count} no fluxo">${count}</span>`
          : `<span class="ap-plus">${icon("plus", 13)}</span>`}
      </button>`;
  }).join("");
}

function addAction(type) {
  const meta = actionMeta(type);
  const previousCount = state.actions.filter((a) => a.type === type).length;
  state.actions.push({ type, url: "", label: "", seconds: meta.seconds });
  const totalSame = previousCount + 1;
  afterActionsChange(totalSame > 1
    ? `"${meta.label}" adicionada novamente (${totalSame}×)`
    : `"${meta.label}" adicionada`);
  setTimeout(() => {
    const row = document.querySelector(`.sel-action[data-index="${state.actions.length - 1}"]`);
    const input = row?.querySelector('[data-field="url"]');
    input?.focus();
    row?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, 120);
}

function afterActionsChange(message = "") {
  renderActions();
  renderCatalog();
  renderPreview();
  markDirty();
  if (message) toast("Fluxo atualizado", message, "success", 2000);
}

function renderActions() {
  const host = $("#selectedActions");
  const counter = $("#actionCounter");
  if (counter) counter.textContent = `${state.actions.length} ${state.actions.length === 1 ? "ação" : "ações"}`;
  if (!host) return;

  if (!state.actions.length) {
    host.innerHTML = `
      <div class="sel-empty">
        <span style="color:#70746e">${icon("layers", 20)}</span>
        <b>Nenhuma ação ainda</b>
        <p>Clique em uma ação acima para começar o fluxo.</p>
      </div>`;
    return;
  }

  host.innerHTML = state.actions.map((action, i) => {
    const meta = actionMeta(action.type);
    return `
      <div class="sel-action" data-index="${i}">
        <div class="sel-head">
          <span class="sel-ic" style="--ac:${meta.color}">${icon(meta.icon, 16)}</span>
          <div class="sel-name">
            <b>${escapeHtml(actionLabel(action.type, action.label))}</b>
            <small>${escapeHtml(meta.platform)} · verificação de ${action.seconds || meta.seconds}s</small>
          </div>
          <div class="sel-tools">
            <button type="button" class="btn-icon" data-move="-1" title="Mover para cima" aria-label="Mover para cima" ${i === 0 ? "disabled" : ""}>${icon("chevronLeft", 13)}</button>
            <button type="button" class="btn-icon" data-move="1" title="Mover para baixo" aria-label="Mover para baixo" ${i === state.actions.length - 1 ? "disabled" : ""}>${icon("chevronRight", 13)}</button>
            <button type="button" class="btn-icon danger" data-remove title="Remover ação" aria-label="Remover ação">${icon("trash", 13)}</button>
          </div>
        </div>
        <div class="sel-url">
          <div class="input-wrap">
            ${icon("globe", 15)}
            <input data-field="url" type="url" maxlength="800" value="${escapeHtml(action.url || "")}" placeholder="${escapeHtml(meta.placeholder)}">
          </div>
          <div class="sel-seconds">
            <label>Segundos</label>
            <input data-field="seconds" type="number" min="3" max="30" value="${action.seconds || meta.seconds}">
          </div>
        </div>
      </div>`;
  }).join("");
}

/* ---------------- templates ---------------- */
function renderTemplates() {
  const host = $("#templateGrid");
  if (!host) return;
  host.innerHTML = TEMPLATES.map((t) => `
    <button type="button" class="tpl-opt ${state.template === t.id ? "selected" : ""}" data-template="${t.id}">
      <span class="to-bg" style="background-image:url('assets/img/${t.background}.jpg')"></span>
      <span class="to-tag">${escapeHtml(t.tag)}</span>
      <span class="to-sel">${icon("check", 13)}</span>
      <span class="to-content">
        <span class="to-emblem" style="color:${t.color}">${icon(t.icon, 14)}</span>
        <h4>${escapeHtml(t.name)}</h4>
        <p>${escapeHtml(t.desc)}</p>
        <span class="to-pills">
          ${t.actions.map((type) => {
            const meta = actionMeta(type);
            return `<span style="--tc:${meta.color}">${icon(meta.icon, 8)}</span>`;
          }).join("")}
        </span>
      </span>
    </button>`).join("");
}

function applyTemplate(id) {
  const t = TEMPLATES.find((x) => x.id === id);
  if (!t) return;
  state.template = t.id;
  state.accent = t.accent;
  state.accent2 = t.accent2;
  state.background = t.background;
  state.effects = t.effects;
  state.buttonLabel = t.buttonLabel;

  if (!state.actions.length) {
    state.actions = t.actions.map((type) => ({
      type,
      url: "",
      label: "",
      seconds: actionMeta(type).seconds
    }));
  }

  syncForm();
  renderTemplates();
  renderCatalog();
  renderActions();
  renderPreview();
  renderReview();
  markDirty();
  toast("Template aplicado", `${t.name} — personalize nas próximas etapas.`, "success", 2600);
}

/* ---------------- sincronizar formulário ---------------- */
function syncForm() {
  const setVal = (sel, val) => { const el = $(sel); if (el) el.value = val; };
  setVal("#titleInput", state.title);
  setVal("#destinationInput", state.destination);
  setVal("#descriptionInput", state.description);
  setVal("#buttonLabelInput", state.buttonLabel);
  setVal("#buttonLabelStyle", state.buttonLabel);
  setVal("#accessCodeInput", state.accessCode);
  setVal("#effectsInput", state.effects);
  setVal("#overlayInput", state.overlay);
  setVal("#blurInput", state.blur);
  setVal("#customBgInput", state.customBackground);
  setVal("#accentInput", state.accent);
  setVal("#accentText", state.accent);
  setVal("#accent2Input", state.accent2);
  setVal("#accent2Text", state.accent2);

  const title = $("#titleInput");
  if (title) $("#titleCount").textContent = `${title.value.length}/80`;
  const desc = $("#descriptionInput");
  if (desc) $("#descCount").textContent = `${desc.value.length}/220`;
  const overlayVal = $("#overlayVal");
  if (overlayVal) overlayVal.textContent = `${state.overlay}%`;
  const blurVal = $("#blurVal");
  if (blurVal) blurVal.textContent = `${state.blur}px`;

  $("#autoVideoInput") && ($("#autoVideoInput").checked = state.autoNewVideo);
  $("#securityInput") && ($("#securityInput").checked = state.security);
  $("#activeInput") && ($("#activeInput").checked = state.active);

  $$("input[name='mode']").forEach((r) => { r.checked = r.value === state.mode; });
  updateModeUI();
  updateBackgroundUI();
  renderPreview();
}

function updateModeUI() {
  $$(".mode-card").forEach((card) => {
    const radio = card.querySelector("input");
    card.classList.toggle("selected", radio?.value === state.mode);
  });
  const field = $("#accessField");
  if (field) field.hidden = state.mode !== "protected";
  const hint = $("#accessHint");
  if (hint) {
    hint.textContent = state.accessHash
      ? "Já existe um código definido. Deixe em branco para manter ou digite outro para trocar."
      : "O visitante precisa digitar este código depois de concluir as ações.";
  }
  renderPreview();
}

function updateBackgroundUI() {
  $$(".bg-option").forEach((b) => b.classList.toggle("selected", !state.customBackground && b.dataset.bg === state.background));
  const preview = $("#miniBgPreview");
  if (preview) preview.style.backgroundImage = `url('${backgroundUrl()}')`;
}

/* ---------------- prévia ---------------- */
function backgroundUrl() {
  const custom = sanitizeUrl(state.customBackground);
  if (custom) return custom;
  return `assets/img/${state.background}.jpg`;
}

function renderPreview() {
  if (!els.phone) return;
  els.phone.style.setProperty("--pv-accent", state.accent);
  els.phone.style.setProperty("--pv-accent2", state.accent2);

  const bg = $("#pvBg");
  if (bg) {
    bg.style.backgroundImage = `url('${backgroundUrl()}')`;
    bg.style.filter = `blur(${state.blur}px)`;
    bg.style.transform = `scale(${1.04 + state.blur / 120})`;
  }
  const shade = $("#pvShade");
  if (shade) {
    const o = state.overlay / 100;
    shade.style.background = `linear-gradient(180deg, rgba(4,8,16,${(0.5 + o * 0.28).toFixed(2)}), rgba(4,8,16,${(0.55 + o * 0.4).toFixed(2)}))`;
  }
  const fx = $("#pvFx");
  if (fx) fx.className = `pv-fx ${state.effects === "none" ? "" : state.effects}`;
  const creator = $("#pvCreator");
  if (creator) creator.textContent = user ? `@${user.handle || "criador"}` : "@criador";
  const title = $("#pvTitle");
  if (title) title.textContent = state.title.trim() || "Seu título aqui";
  const desc = $("#pvDesc");
  if (desc) desc.textContent = state.description.trim() || "Adicione uma descrição curta para explicar o que a pessoa vai receber.";
  const lock = $("#pvLock");
  if (lock) lock.innerHTML = `${icon(state.mode === "protected" ? "key" : "lock", 12)} ${state.mode === "protected" ? "CÓDIGO + AÇÕES" : "CONTEÚDO PROTEGIDO"}`;

  const chips = $("#pvChips");
  if (chips) {
    const modeChip = state.mode === "protected" ? "Código" : state.mode === "anti" ? "Anti-burla+" : "Direto";
    chips.innerHTML = `
      <span>${icon("shieldCheck", 8)} ${modeChip}</span>
      <span>${icon("layers", 8)} ${state.actions.length} ação${state.actions.length === 1 ? "" : "ões"}</span>
      <span>${icon("globe", 8)} ${escapeHtml(hostOf(state.destination) || "destino")}</span>`;
  }

  const actions = $("#pvActions");
  if (actions) {
    if (state.actions.length) {
      actions.innerHTML = state.actions.slice(0, 3).map((a) => {
        const meta = actionMeta(a.type);
        return `<div class="pv-action" style="--pc:${meta.color}">
          <span class="pa-ic">${icon(meta.icon, 10)}</span>
          <span>${escapeHtml(actionLabel(a.type, a.label))}</span>
          <span class="pa-done"></span>
        </div>`;
      }).join("") + (state.actions.length > 3
        ? `<div class="pv-action"><span class="pa-ic">${icon("plus", 10)}</span><span>+${state.actions.length - 3} ações</span><span class="pa-done"></span></div>`
        : "");
    } else {
      actions.innerHTML = `
        <div class="pv-action"><span class="pa-ic">${icon("youtube", 10)}</span><span>Inscrever no canal</span><span class="pa-done"></span></div>
        <div class="pv-action"><span class="pa-ic">${icon("play", 10)}</span><span>Curtir vídeo</span><span class="pa-done"></span></div>`;
    }
  }

  const btnText = $("#pvBtnText");
  if (btnText) btnText.textContent = state.buttonLabel || "Desbloquear conteúdo";
  const btn = $("#pvBtn");
  if (btn) btn.innerHTML = `${icon(state.mode === "protected" ? "key" : "lock", 14)} <span id="pvBtnText">${escapeHtml(state.buttonLabel || "Desbloquear conteúdo")}</span>`;
  if (btnText) { /* referência antiga, o texto já foi recriado */ }

  const pvMode = $("#pvMode");
  if (pvMode) pvMode.textContent = MODE_LABEL[state.mode] || "Link direto";
  const pvActionCount = $("#pvActionCount");
  if (pvActionCount) pvActionCount.textContent = String(state.actions.length);
  const pvBgName = $("#pvBgName");
  if (pvBgName) pvBgName.textContent = state.customBackground ? "personalizado" : state.background;
  const pvHost = $("#pvHost");
  if (pvHost) pvHost.textContent = hostOf(state.destination) || "—";
}

/* ---------------- revisão ---------------- */
function renderReview() {
  const host = $("#reviewGrid");
  if (!host) return;
  const dest = sanitizeUrl(state.destination);
  const actionsOk = state.actions.length > 0 && state.actions.every((a) => sanitizeUrl(a.url));
  const contentOk = state.title.trim().length >= 3 && Boolean(dest);
  const protectedOk = state.mode !== "protected" || Boolean(state.accessCode.trim() || state.accessHash);
  const ready = contentOk && actionsOk && protectedOk;

  const protection = state.mode === "protected"
    ? "Código de acesso + ações"
    : state.security ? "Anti-burla verificado" : "Apenas ações";

  host.innerHTML = `
    <div class="review-card">
      <h3>${icon("file", 15)} Resumo do conteúdo</h3>
      <div class="rv-row"><span>Título</span><b>${escapeHtml(state.title || "—")}</b></div>
      <div class="rv-row"><span>Botão</span><b>${escapeHtml(state.buttonLabel || "—")}</b></div>
      <div class="rv-row"><span>Modo</span><b>${escapeHtml(MODE_LABEL[state.mode])}</b></div>
      <div class="rv-row"><span>Proteção</span><b>${escapeHtml(protection)}</b></div>
      <div class="rv-row"><span>Fundo</span><b>${escapeHtml(state.customBackground ? "Personalizado" : state.background)}</b></div>
      <div class="rv-row"><span>Status</span><b style="color:${state.active ? "#8df0cf" : "#ffdf9a"}">${state.active ? "Ativo" : "Pausado"}</b></div>
      <div class="rv-dest">${icon("globe", 14)} ${escapeHtml(dest || "Nenhum destino definido")}</div>
      <div class="rv-row"><span>Criado em</span><b>${state.createdAt ? new Date(state.createdAt).toLocaleDateString("pt-BR") : "agora"}</b></div>
      <div class="${ready ? "rv-ok" : "notice warn"}" style="border:0;background:none;padding:2px 0">${icon(ready ? "checkCircle" : "alert", 14)} ${ready ? "Tudo certo para publicar." : "Complete os itens pendentes."}</div>
    </div>
    <div class="review-card">
      <h3>${icon("layers", 15)} Ações (${state.actions.length})</h3>
      <div class="rv-actions">
        ${state.actions.length ? state.actions.map((a) => {
          const meta = actionMeta(a.type);
          return `<div class="rv-action">
            <span class="rv-ic" style="color:${meta.color}">${icon(meta.icon, 12)}</span>
            <span>${escapeHtml(actionLabel(a.type, a.label))}</span>
            <small>${sanitizeUrl(a.url) ? hostOf(a.url) : "sem link"}</small>
          </div>`;
        }).join("") : `<p style="font-size:10.5px;color:#90a3a1">Nenhuma ação adicionada ainda.</p>`}
      </div>
      <div class="rv-row"><span>Template</span><b>${escapeHtml(TEMPLATES.find((t) => t.id === state.template)?.name || "Personalizado")}</b></div>
      <div class="rv-row"><span>Efeito</span><b>${escapeHtml(state.effects)}</b></div>
      <div class="rv-row"><span>Cores</span><b><span style="display:inline-flex;gap:4px;vertical-align:middle"><i style="width:12px;height:12px;border-radius:4px;background:${state.accent};display:inline-block"></i><i style="width:12px;height:12px;border-radius:4px;background:${state.accent2};display:inline-block"></i></span></b></div>
    </div>`;

  const notice = $("#reviewNotice");
  if (notice) {
    notice.innerHTML = ready
      ? `${icon("checkCircle", 16)}<div>Link validado. Clique em <b>Publicar link</b> para gerar a URL pública e começar a receber visitas.</div>`
      : `${icon("alert", 16)}<div>Antes de publicar: <b>${escapeHtml([
        !contentOk ? "título e destino" : "",
        !actionsOk ? "link em todas as ações" : "",
        !protectedOk ? "código de acesso" : ""
      ].filter(Boolean).join(", "))}</b>.</div>`;
    notice.classList.toggle("warn", !ready);
  }
}

/* ---------------- publicar ---------------- */
async function publish() {
  if (saving) return;
  if (!validateAll()) {
    if (stepIndex !== STEPS.length - 1) { /* já navegou */ }
    return;
  }

  saving = true;
  setLoading(els.publish, true, "Publicando...");
  if (stepIndex === STEPS.length - 1) setLoading(els.next, true, "Publicando...");
  try {
    const actions = state.actions.map((a) => ({
      type: a.type,
      url: sanitizeUrl(a.url),
      label: String(a.label || "").trim(),
      seconds: Number(a.seconds) || actionMeta(a.type).seconds
    }));

    let accessHash = null;
    if (state.mode === "protected") {
      accessHash = state.accessCode.trim()
        ? await hashPassword(state.accessCode.trim(), user.uid)
        : state.accessHash;
    }

    const payload = {
      ownerUid: user.uid,
      ownerName: user.name || "Criador",
      ownerHandle: user.handle || "criador",
      ownerAvatar: user.avatar || "",
      title: state.title.trim(),
      destination: sanitizeUrl(state.destination),
      description: state.description.trim(),
      buttonLabel: state.buttonLabel.trim() || "Desbloquear conteúdo",
      actions,
      mode: state.mode,
      security: Boolean(state.security),
      accessHash: accessHash || "",
      template: state.template,
      background: state.background,
      customBackground: state.customBackground ? sanitizeUrl(state.customBackground) || "" : "",
      blur: Number(state.blur) || 0,
      overlay: Number(state.overlay) || 0,
      accent: state.accent,
      accent2: state.accent2,
      effects: state.effects,
      autoNewVideo: Boolean(state.autoNewVideo),
      active: Boolean(state.active),
      updatedAt: Date.now()
    };

    if (!state.id) {
      payload.createdAt = Date.now();
      payload.views = 0;
      payload.unlocks = 0;
      payload.daily = {};
      const child = push(ref(db, "links"));
      await set(child, payload);
      state.id = child.key;
      state.createdAt = payload.createdAt;
      state.accessHash = accessHash || "";
      state.accessCode = "";
    } else {
      await update(ref(db, `links/${state.id}`), payload);
      state.accessHash = accessHash || "";
      state.accessCode = "";
    }

    dirty = false;
    setStatus("saved", "Publicado agora");
    showSuccess();
    renderPreview();
    renderReview();
  } catch (err) {
    reportError("Não foi possível publicar o link", err);
  } finally {
    saving = false;
    setLoading(els.publish, false);
    if (stepIndex === STEPS.length - 1) setLoading(els.next, false);
    // restaura o rótulo correto do botão de rodapé
    if (els.next) {
      els.next.innerHTML = stepIndex === STEPS.length - 1
        ? `${icon("upload", 16)} Publicar link`
        : `Continuar ${icon("arrowRight", 16)}`;
    }
  }
}

/* ---------------- sucesso ---------------- */
function showSuccess() {
  if (!state.id) return;
  const url = absoluteLink(state.id);
  $("#successLink").value = url;
  $("#successOpen").href = url;
  $("#successActions").textContent = String(state.actions.length);
  $("#successMode").textContent = state.mode === "protected" ? "Protegido" : state.mode === "anti" ? "Anti+" : "Direto";
  els.success.hidden = false;
  document.body.style.overflow = "hidden";
}

function closeSuccess() {
  els.success.hidden = true;
  document.body.style.overflow = "";
}

function openRealPreview() {
  if (!state.id) {
    toast("Publique primeiro", "A prévia real precisa de um link salvo. O preview ao lado já mostra o visual.", "info", 4200);
    return;
  }
  window.open(`${absoluteLink(state.id)}&preview=1`, "_blank", "noopener");
}
