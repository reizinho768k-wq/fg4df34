// ============================================================
// SubNess — editor de Bio Link (painel do criador)
// ============================================================
import { db, ref, get, set, remove } from "./firebase.js";
import { $, $$, icon, hydrateIcons, toast, escapeHtml, confirmDialog, copyText, sanitizeUrl } from "./ui.js";
import { ACTION_TYPES, ACTION_MAP, actionMeta } from "./actions.js";
import {
  BIO_ACCENTS, BIO_BACKGROUNDS, BIO_ICON_OPTIONS, BIO_LIMITS,
  bioId, emptyBio, normalizeBio, bioPublicUrl, normalizeHandle, bioHandleKey,
  renderBioMain, renderBioDetail
} from "./bio-shared.js";

function clone(obj) { return JSON.parse(JSON.stringify(obj)); }

export function mountBioEditor(root, currentUser) {
  let disposed = false;
  let bio = emptyBio(currentUser);
  let savedJson = "";
  let tab = "content";
  let editingId = "";
  let previewMode = "main";
  let previewDetailId = "";
  let saving = false;
  let loaded = false;
  let storedHandle = ""; // último @ salvo no documento da Bio (para limpar o índice antigo)

  const ac = new AbortController();
  const on = (target, evt, fn, opts) => target.addEventListener(evt, fn, { ...(opts || {}), signal: ac.signal });
  // o avatar do perfil (data URL) é usado só como fallback da prévia; o campo guarda apenas URL personalizada
  const base = { ...currentUser, avatar: "" };

  hydrateIcons(root);
  root.innerHTML = bioSkeleton();

  /* ---------------- carga ---------------- */
  (async () => {
    try {
      const snap = await get(ref(db, `bios/${currentUser.uid}`));
      if (disposed) return;
      const loadedBio = snap.exists() ? normalizeBio(snap.val(), base) : emptyBio(base);
      if (!loadedBio.displayName) loadedBio.displayName = currentUser.name || "";
      // bios antigas podem ter copiado o data URL do perfil para o campo
      if (/^data:image\//i.test(loadedBio.avatar)) loadedBio.avatar = "";
      savedJson = JSON.stringify(loadedBio);
      storedHandle = normalizeHandle(loadedBio.handle);
      const handleNow = normalizeHandle(currentUser.handle);
      if (loadedBio.handle !== handleNow) loadedBio.handle = handleNow;
      bio = loadedBio;
    } catch (err) {
      console.warn("Bio:", err);
      if (disposed) return;
      bio = emptyBio(base);
      storedHandle = normalizeHandle(bio.handle);
      savedJson = JSON.stringify(bio);
      toast("Não foi possível carregar sua Bio", "Verifique sua conexão. Você pode editar e salvar normalmente.", "warn");
    }
    loaded = true;
    renderAll();
    bind();
  })();

  /* ---------------- markup base ---------------- */
  function bioSkeleton() {
    return `
      <div class="view-head">
        <div>
          <span class="eyebrow">${icon("sparkles", 12)} Bio Link</span>
          <h1>Sua Bio Link</h1>
          <p class="view-sub">Reúna seus links, redes e páginas em um só lugar — com a sua cara.</p>
        </div>
      </div>
      <div class="bio-editor">
        <div class="panel-box bio-editor-main"><div class="skeleton" style="height:420px;border-radius:16px"></div></div>
        <aside class="bio-preview-panel"><div class="skeleton" style="height:560px;border-radius:28px"></div></aside>
      </div>`;
  }

  function shell() {
    const handle = normalizeHandle(currentUser.handle);
    const url = bioPublicUrl(handle);
    const hasHandle = Boolean(handle);
    return `
      <div class="view-head bio-view-head">
        <div>
          <span class="eyebrow">${icon("sparkles", 12)} Bio Link</span>
          <h1>Sua Bio Link</h1>
          <p class="view-sub">Reúna seus links, redes e páginas em um só lugar — com a sua cara.</p>
        </div>
        <div class="view-actions">
          <button class="btn btn-ghost btn-sm" type="button" data-bio-act="copy" ${hasHandle ? "" : "disabled"}>${icon("copy", 14)} Copiar URL</button>
          <button class="btn btn-ghost btn-sm" type="button" data-bio-act="open" ${hasHandle ? "" : "disabled"}>${icon("external", 14)} Abrir página</button>
          <button class="btn btn-primary btn-sm" type="button" data-bio-act="save" id="bioSaveBtn">${icon("save", 15)} Salvar Bio</button>
        </div>
      </div>

      ${hasHandle ? `
      <div class="bio-url-bar">
        <span class="bub-ic">${icon("globe", 15)}</span>
        <div class="bub-txt"><small>Link público da sua Bio</small><b id="bioPublicUrl">${escapeHtml(url)}</b></div>
        <span class="pill green">${icon("activity", 11)} online</span>
      </div>` : `
      <div class="bio-url-bar warn">
        <span class="bub-ic">${icon("alert", 15)}</span>
        <div class="bub-txt"><small>Falta um @handle</small><b>Defina seu @handle em "Meu perfil" para publicar sua Bio.</b></div>
        <button class="btn btn-ghost btn-sm" type="button" data-nav="profile">${icon("user", 14)} Meu perfil</button>
      </div>`}

      <div class="bio-editor">
        <div class="panel-box bio-editor-main">
          <div class="bio-tabs" role="tablist">
            <button type="button" role="tab" class="bio-tab ${tab === "content" ? "active" : ""}" data-bio-act="tab" data-tab="content" aria-selected="${tab === "content"}">${icon("layout", 15)} Conteúdo e ações</button>
            <button type="button" role="tab" class="bio-tab ${tab === "appearance" ? "active" : ""}" data-bio-act="tab" data-tab="appearance" aria-selected="${tab === "appearance"}">${icon("palette", 15)} Aparência e layout</button>
            <span class="bio-save-state" id="bioSaveState"></span>
          </div>
          <div class="bio-tab-body" id="bioTabBody">
            ${tab === "content" ? contentTab() : appearanceTab()}
          </div>
        </div>

        <aside class="bio-preview-panel">
          <div class="bpp-head">
            <span class="bpp-title">${icon("smartphone", 14)} Prévia ao vivo</span>
            <div class="bpp-modes" role="group" aria-label="Modo de prévia">
              <button type="button" data-bio-act="preview-mode" data-pmode="main" class="${previewMode === "main" ? "active" : ""}">Bio</button>
              <button type="button" data-bio-act="preview-mode" data-pmode="detail" class="${previewMode === "detail" ? "active" : ""}">Detalhe</button>
            </div>
          </div>
          <div class="bio-phone">
            <span class="bio-phone-notch" aria-hidden="true"></span>
            <div class="bio-phone-screen" id="bioPreview"></div>
          </div>
          <p class="bpp-hint">${icon("info", 12)} Clique nos botões da prévia para testar a navegação.</p>
        </aside>
      </div>`;
  }

  /* ---------------- aba conteúdo ---------------- */
  function contentTab() {
    const handle = normalizeHandle(currentUser.handle);
    const list = bio.buttons;
    return `
      <section class="bio-section">
        <div class="bs-head">
          <div><h3>${icon("user", 15)} Perfil</h3><p>Como você aparece no topo da sua página pública.</p></div>
          <span class="pill blue">${icon("eye", 11)} público</span>
        </div>
        <div class="form-grid">
          <div class="field">
            <label for="bioDisplayName">Nome exibido</label>
            <input id="bioDisplayName" data-field="displayName" maxlength="48" value="${escapeHtml(bio.displayName)}" placeholder="Seu nome ou marca" autocomplete="off">
          </div>
          <div class="field">
            <label for="bioHandle">@handle</label>
            <div class="prefix-wrap"><span class="prefix">@</span><input id="bioHandle" value="${escapeHtml(handle)}" disabled placeholder="sem @handle"></div>
            <span class="hint">O @ vem do seu perfil. Para trocar, edite em "Meu perfil".</span>
          </div>
          <div class="field full">
            <label for="bioTagline">Frase curta (opcional)</label>
            <textarea id="bioTagline" data-field="tagline" maxlength="${BIO_LIMITS.tagline}" rows="2" placeholder="Ex.: Conteúdo novo toda semana 🎬">${escapeHtml(bio.tagline)}</textarea>
          </div>
          <div class="field">
            <label for="bioDivider">Rótulo do divisor</label>
            <input id="bioDivider" data-field="divider" maxlength="${BIO_LIMITS.divider}" value="${escapeHtml(bio.divider)}" placeholder="Meus links">
          </div>
          <div class="field">
            <label for="bioAvatarUrl">URL do avatar (opcional)</label>
            <input id="bioAvatarUrl" data-field="avatar" type="url" maxlength="500" value="${escapeHtml(bio.avatar)}" placeholder="https://.../foto.jpg">
            <span class="hint">Em branco = usa a foto do seu perfil.</span>
          </div>
          <div class="field full">
            <label class="bio-switch">
              <input type="checkbox" data-field="verified" data-rerender="1" ${bio.verified ? "checked" : ""}>
              <span class="bs-track" aria-hidden="true"></span>
              <span class="bs-text"><b>${icon("seal", 15)} Selo de verificado</b><small>Exibe o selo ao lado do nome na página pública.</small></span>
            </label>
          </div>
        </div>
      </section>

      <section class="bio-section">
        <div class="bs-head">
          <div><h3>${icon("layers", 15)} Botões</h3><p>Adicione links diretos ou páginas com ações. Use as setas para reordenar.</p></div>
          <span class="pill">${icon("link2", 11)} ${list.length} de ${BIO_LIMITS.buttons}</span>
        </div>
        <div class="bio-btn-list">
          ${list.length ? list.map((b, i) => buttonItem(b, i)).join("") : `
          <div class="bio-empty-editor">
            <span class="be-ic">${icon("layers", 22)}</span>
            <b>Nenhum botão ainda</b>
            <p>Comece com um link direto (ex.: seu canal) ou monte uma página de detalhe com ações.</p>
          </div>`}
        </div>
        <div class="bio-add-row">
          <button class="btn btn-ghost btn-sm" type="button" data-bio-act="add-button" data-kind="link" ${list.length >= BIO_LIMITS.buttons ? "disabled" : ""}>${icon("plus", 14)} Adicionar link direto</button>
          <button class="btn btn-ghost btn-sm" type="button" data-bio-act="add-button" data-kind="page" ${list.length >= BIO_LIMITS.buttons ? "disabled" : ""}>${icon("file", 14)} Adicionar página de detalhe</button>
        </div>
      </section>`;
  }

  function buttonItem(b, index) {
    const open = editingId === b.id;
    const kindLabel = b.kind === "page" ? "Página de detalhe" : "Link direto";
    const sub = b.kind === "page"
      ? `${b.actions.length} ação${b.actions.length === 1 ? "" : "ões"}${b.extras.length ? ` · ${b.extras.length} extra${b.extras.length === 1 ? "" : "s"}` : ""}`
      : (b.url ? b.url.replace(/^https?:\/\//i, "").split("/")[0] : "sem destino");
    return `
      <div class="bio-btn-item ${open ? "open" : ""}" data-btn-id="${escapeHtml(b.id)}">
        <div class="bbi-top">
          <span class="bbi-ic" style="--bc:${escapeHtml(b.color)}">${icon(b.icon, 18)}</span>
          <div class="bbi-info">
            <b>${escapeHtml(b.title || "Novo botão")}</b>
            <small>${escapeHtml(kindLabel)} · ${escapeHtml(sub)}</small>
          </div>
          <div class="bbi-actions">
            <button type="button" class="btn-icon flip" data-bio-act="move" data-dir="-1" data-id="${escapeHtml(b.id)}" title="Mover para cima" ${index === 0 ? "disabled" : ""}>${icon("chevronDown", 14)}</button>
            <button type="button" class="btn-icon" data-bio-act="move" data-dir="1" data-id="${escapeHtml(b.id)}" title="Mover para baixo" ${index === bio.buttons.length - 1 ? "disabled" : ""}>${icon("chevronDown", 14)}</button>
            <button type="button" class="btn-icon ${open ? "active" : ""}" data-bio-act="edit-button" data-id="${escapeHtml(b.id)}" title="${open ? "Concluir edição" : "Editar botão"}">${icon(open ? "check" : "edit", 14)}</button>
            <button type="button" class="btn-icon danger" data-bio-act="delete-button" data-id="${escapeHtml(b.id)}" title="Excluir botão">${icon("trash", 14)}</button>
          </div>
        </div>
        ${open ? buttonEditor(b) : ""}
      </div>`;
  }

  function buttonEditor(b) {
    const iconOptions = BIO_ICON_OPTIONS.map((name) => `<option value="${name}" ${b.icon === name ? "selected" : ""}>${name}</option>`).join("");
    return `
      <div class="bbe">
        <div class="form-grid">
          <div class="field">
            <label>Tipo de botão</label>
            <select data-field="kind" data-rerender="1">
              <option value="link" ${b.kind === "link" ? "selected" : ""}>Link direto — abre o destino</option>
              <option value="page" ${b.kind === "page" ? "selected" : ""}>Página de detalhe — ações + continuar</option>
            </select>
          </div>
          <div class="field">
            <label>Ícone</label>
            <select data-field="icon" data-rerender="1">${iconOptions}</select>
          </div>
          <div class="field">
            <label>Cor do ícone</label>
            <div class="bio-color-field"><input type="color" data-field="color" value="${escapeHtml(b.color)}"><span>${escapeHtml(b.color)}</span></div>
          </div>
          <div class="field">
            <label>Título do botão</label>
            <input data-field="title" maxlength="${BIO_LIMITS.title}" value="${escapeHtml(b.title)}" placeholder="Ex.: Inscrever no canal">
          </div>
          <div class="field full">
            <label>Subtítulo (opcional)</label>
            <input data-field="subtitle" maxlength="${BIO_LIMITS.subtitle}" value="${escapeHtml(b.subtitle)}" placeholder="Ex.: Vídeos novos toda semana">
          </div>

          ${b.kind === "link" ? `
          <div class="field full">
            <label>Link de destino</label>
            <div class="input-wrap">${icon("globe", 15)}<input data-field="url" type="url" maxlength="600" value="${escapeHtml(b.url)}" placeholder="https://youtube.com/@seucanal"></div>
            <span class="hint">O visitante é levado direto para este endereço.</span>
          </div>` : `
          <div class="field full">
            <label>Link de destino (liberado ao concluir)</label>
            <div class="input-wrap">${icon("globe", 15)}<input data-field="destination" type="url" maxlength="600" value="${escapeHtml(b.destination)}" placeholder="https://onde-o-visitante-vai-chegar.com"></div>
            <span class="hint">Fica escondido até o visitante concluir as ações (ou na hora, se não houver ações).</span>
          </div>
          <div class="field full">
            <label>Descrição da página</label>
            <textarea data-field="description" maxlength="${BIO_LIMITS.description}" rows="3" placeholder="Explique o que o visitante vai encontrar depois de continuar...">${escapeHtml(b.description)}</textarea>
          </div>
          <div class="field">
            <label>Texto do botão continuar</label>
            <input data-field="continueLabel" maxlength="40" value="${escapeHtml(b.continueLabel)}" placeholder="${escapeHtml(bio.continueLabel || "Continuar")}">
            <span class="hint">Em branco = usa o texto padrão da Bio.</span>
          </div>

          <div class="field full">
            <div class="bbe-sub-head">
              <div><b>${icon("lock", 14)} Ações para liberar</b><span class="hint">O visitante abre cada link e aguarda o tempo indicado. Só depois o botão continuar é liberado.</span></div>
              <button class="btn btn-ghost btn-sm" type="button" data-bio-act="add-action" data-id="${escapeHtml(b.id)}" ${b.actions.length >= BIO_LIMITS.actions ? "disabled" : ""}>${icon("plus", 13)} Adicionar ação</button>
            </div>
            ${b.actions.length ? `<div class="bio-action-list">${b.actions.map((a, ai) => actionRow(a, ai)).join("")}</div>` : `
            <div class="bio-mini-empty">Nenhuma ação. O botão continuar leva direto ao destino.</div>`}
          </div>

          <div class="field full">
            <div class="bbe-sub-head">
              <div><b>${icon("gift", 14)} Downloads e tutoriais (opcional)</b><span class="hint">Aparecem como lista abaixo do botão continuar na página de detalhe.</span></div>
              <button class="btn btn-ghost btn-sm" type="button" data-bio-act="add-extra" data-id="${escapeHtml(b.id)}" ${b.extras.length >= BIO_LIMITS.extras ? "disabled" : ""}>${icon("plus", 13)} Adicionar item</button>
            </div>
            ${b.extras.length ? `<div class="bio-extra-list">${b.extras.map((x, xi) => extraRow(x, xi)).join("")}</div>` : ""}
          </div>`}
        </div>
      </div>`;
  }

  function actionRow(a, ai) {
    const meta = actionMeta(a.type);
    const options = ACTION_TYPES.map((t) => `<option value="${t.type}" ${t.type === a.type ? "selected" : ""}>${escapeHtml(t.label)} · ${escapeHtml(t.platform)}</option>`).join("");
    return `
      <div class="bio-action-row" data-action-idx="${ai}">
        <div class="bar-top">
          <span class="bar-ic" style="--sc:${escapeHtml(meta.color)}">${icon(meta.icon, 17)}</span>
          <select data-field="type" data-rerender="1" aria-label="Tipo de ação">${options}</select>
          <input data-field="label" maxlength="40" value="${escapeHtml(a.label)}" placeholder="Nome exibido (opcional): ${escapeHtml(meta.label)}" aria-label="Nome exibido">
          <button type="button" class="btn-icon danger" data-bio-act="remove-action" data-idx="${ai}" title="Remover ação">${icon("trash", 14)}</button>
        </div>
        <div class="bar-bottom">
          <input data-field="url" type="url" maxlength="600" value="${escapeHtml(a.url)}" placeholder="${escapeHtml(meta.placeholder)}" aria-label="Link da ação">
          <label class="bar-sec">${icon("clock", 13)}<input data-field="seconds" type="number" min="3" max="30" value="${Number(a.seconds) || meta.seconds}" aria-label="Segundos"><span>s</span></label>
        </div>
        <span class="hint">${escapeHtml(meta.hint)}</span>
      </div>`;
  }

  function extraRow(x, xi) {
    return `
      <div class="bio-extra-row" data-extra-idx="${xi}">
        <select data-field="kind" data-rerender="1" aria-label="Tipo de item">
          <option value="download" ${x.kind === "download" ? "selected" : ""}>Download</option>
          <option value="tutorial" ${x.kind === "tutorial" ? "selected" : ""}>Tutorial</option>
        </select>
        <input data-field="title" maxlength="60" value="${escapeHtml(x.title)}" placeholder="Título" aria-label="Título">
        <input data-field="subtitle" maxlength="90" value="${escapeHtml(x.subtitle)}" placeholder="Descrição curta (opcional)" aria-label="Descrição curta">
        <input data-field="url" type="url" maxlength="600" value="${escapeHtml(x.url)}" placeholder="https://..." aria-label="Link do item">
        <button type="button" class="btn-icon danger" data-bio-act="remove-extra" data-idx="${xi}" title="Remover item">${icon("trash", 14)}</button>
      </div>`;
  }

  /* ---------------- aba aparência ---------------- */
  function appearanceTab() {
    const th = bio.theme;
    return `
      <section class="bio-section">
        <div class="bs-head">
          <div><h3>${icon("palette", 15)} Aparência</h3><p>Escolha cores, fundo e como o perfil e os botões são organizados.</p></div>
        </div>

        <div class="bio-opt-group">
          <label>Posição do perfil</label>
          <div class="bio-choice-row">
            <button type="button" class="bio-choice ${bio.layout.profile === "row" ? "active" : ""}" data-bio-act="set-layout" data-key="profile" data-val="row">
              <span class="bc-preview bc-row"><i></i><span><b></b><em></em></span></span>
              <span class="bc-txt"><b>Lado a lado</b><small>Avatar à esquerda, nome e @ à direita</small></span>
            </button>
            <button type="button" class="bio-choice ${bio.layout.profile === "stack" ? "active" : ""}" data-bio-act="set-layout" data-key="profile" data-val="stack">
              <span class="bc-preview bc-stack"><i></i><span><b></b><em></em></span></span>
              <span class="bc-txt"><b>No topo (centralizado)</b><small>Avatar grande acima do nome</small></span>
            </button>
          </div>
        </div>

        <div class="bio-opt-group">
          <label>Formato dos botões</label>
          <div class="bio-choice-row">
            <button type="button" class="bio-choice ${bio.layout.buttons === "list" ? "active" : ""}" data-bio-act="set-layout" data-key="buttons" data-val="list">
              <span class="bc-preview bc-list"><i></i><i></i><i></i></span>
              <span class="bc-txt"><b>Lista</b><small>Um botão por linha, do jeito clássico</small></span>
            </button>
            <button type="button" class="bio-choice ${bio.layout.buttons === "grid" ? "active" : ""}" data-bio-act="set-layout" data-key="buttons" data-val="grid">
              <span class="bc-preview bc-grid"><i></i><i></i><i></i><i></i></span>
              <span class="bc-txt"><b>Grade</b><small>Dois botões por linha</small></span>
            </button>
          </div>
        </div>

        <div class="bio-opt-group">
          <label>Cor de destaque</label>
          <div class="bio-swatches">
            ${BIO_ACCENTS.map((a) => `
              <button type="button" class="bio-swatch ${th.accent === a.color ? "active" : ""}" style="--sw:${a.color}" data-bio-act="set-accent" data-color="${a.color}" title="${escapeHtml(a.label)}" aria-label="${escapeHtml(a.label)}">
                <span></span>
              </button>`).join("")}
            <label class="bio-swatch custom" title="Cor personalizada">
              <input type="color" data-scope="theme" data-field="accent" value="${escapeHtml(th.accent)}" aria-label="Cor personalizada">
              ${icon("palette", 14)}
            </label>
          </div>
        </div>

        <div class="bio-opt-group">
          <label>Fundo da página</label>
          <div class="bio-bg-grid">
            ${BIO_BACKGROUNDS.map((bg) => {
              const thumb = bg.id === "aurora" ? "" : `style="background-image:url('assets/img/${bg.id}.jpg')"`;
              const active = th.background === bg.id && !th.customBg;
              return `
              <button type="button" class="bio-bg-opt ${active ? "active" : ""}" data-bio-act="set-bg" data-bg="${bg.id}">
                <span class="bbg-thumb ${bg.id === "aurora" ? "is-aurora" : ""}" ${thumb}></span>
                <span>${escapeHtml(bg.label)}</span>
              </button>`;
            }).join("")}
          </div>
          <div class="field" style="margin-top:10px">
            <label for="bioCustomBg">Imagem personalizada (opcional)</label>
            <div class="input-wrap">${icon("image", 15)}<input id="bioCustomBg" data-scope="theme" data-field="customBg" type="url" maxlength="700" value="${escapeHtml(th.customBg)}" placeholder="https://.../wallpaper.jpg"></div>
            <span class="hint">Use uma imagem pública JPG/PNG/WEBP. Ela substitui o fundo selecionado.</span>
          </div>
        </div>

        <div class="bio-opt-group">
          <label for="bioRadius">Arredondamento dos cantos <b class="bio-range-val" id="bioRadiusVal">${th.radius}px</b></label>
          <input id="bioRadius" class="bio-range" type="range" min="6" max="28" step="1" data-scope="theme" data-field="radius" value="${th.radius}">
        </div>

        <div class="bio-opt-group">
          <label class="bio-switch">
            <input type="checkbox" data-field="showContinue" data-rerender="1" ${bio.showContinue ? "checked" : ""}>
            <span class="bs-track" aria-hidden="true"></span>
            <span class="bs-text"><b>Botão continuar no fim da Bio</b><small>Um botão grande em destaque abaixo dos seus links.</small></span>
          </label>
          <div class="form-grid" style="margin-top:12px">
            <div class="field">
              <label for="bioContinueLabel">Texto do botão continuar</label>
              <input id="bioContinueLabel" data-field="continueLabel" maxlength="40" value="${escapeHtml(bio.continueLabel)}" placeholder="Continuar">
            </div>
            <div class="field">
              <label for="bioContinueMode">Para onde ele leva</label>
              <select id="bioContinueMode" data-field="continueMode" data-rerender="1">
                <option value="first" ${bio.continueMode === "first" ? "selected" : ""}>Primeiro botão da Bio</option>
                <option value="url" ${bio.continueMode === "url" ? "selected" : ""}>Link personalizado</option>
              </select>
            </div>
            ${bio.continueMode === "url" ? `
            <div class="field full">
              <label for="bioContinueUrl">Link do botão continuar</label>
              <input id="bioContinueUrl" data-field="continueUrl" type="url" maxlength="600" value="${escapeHtml(bio.continueUrl)}" placeholder="https://...">
            </div>` : ""}
          </div>
        </div>

        <div class="bio-opt-group">
          <label class="bio-switch">
            <input type="checkbox" data-field="effect" data-rerender="1" ${bio.effect ? "checked" : ""}>
            <span class="bs-track" aria-hidden="true"></span>
            <span class="bs-text"><b>${icon("sparkles", 15)} Pétalas e brilho animados</b><small>Uma camada suave de animação no fundo da página pública.</small></span>
          </label>
        </div>
      </section>`;
  }

  /* ---------------- render ---------------- */
  function renderAll() {
    if (disposed || !loaded) return;
    root.innerHTML = shell();
    hydrateIcons(root);
    renderPreview();
    updateSaveState();
  }

  function renderTab() {
    const body = $("#bioTabBody", root);
    if (!body) return;
    body.innerHTML = tab === "content" ? contentTab() : appearanceTab();
    hydrateIcons(body);
    animateIn(body);
  }

  function contentBody() {
    return tab === "content" ? contentTab() : appearanceTab();
  }

  // avatar em branco na prévia usa a foto do perfil (igual à página pública)
  function previewBio() {
    const current = String(bio.avatar || "").trim();
    const av = current || String(currentUser.avatar || "").trim();
    return av === current ? bio : { ...bio, avatar: av };
  }

  function renderPreview() {
    const target = $("#bioPreview", root);
    if (!target) return;
    const pv = previewBio();
    if (previewMode === "detail") {
      const btn = pv.buttons.find((b) => b.id === previewDetailId && b.kind === "page") || pv.buttons.find((b) => b.kind === "page");
      if (btn) {
        previewDetailId = btn.id;
        target.innerHTML = renderBioDetail(pv, btn, { preview: true });
      } else {
        previewMode = "main";
        target.innerHTML = renderBioMain(pv, { preview: true });
      }
    } else {
      target.innerHTML = renderBioMain(pv, { preview: true });
    }
    hydrateIcons(target);
    $$("[data-bio-act='preview-mode']", root).forEach((b) => b.classList.toggle("active", b.dataset.pmode === previewMode));
  }

  function updateSaveState() {
    const el = $("#bioSaveState", root);
    if (!el) return;
    const dirty = JSON.stringify(bio) !== savedJson;
    el.classList.toggle("dirty", dirty);
    el.innerHTML = dirty ? `${icon("alert", 12)} Alterações não salvas` : `${icon("checkCircle", 12)} Tudo salvo`;
    const btn = $("#bioSaveBtn", root);
    if (btn && !saving) btn.disabled = false;
  }

  function animateIn(el) {
    if (!el) return;
    el.classList.remove("bio-fade");
    void el.offsetWidth;
    el.classList.add("bio-fade");
  }

  /* ---------------- bind ---------------- */
  function bind() {
    on(root, "click", onClick);
    on(root, "input", (e) => onField(e, false));
    on(root, "change", (e) => onField(e, true));
  }

  function onClick(e) {
    const previewLink = e.target.closest("[data-bio-preview]");
    if (previewLink) {
      e.preventDefault();
      const id = previewLink.dataset.bioPreview;
      if (id === "back") {
        previewMode = "main";
        renderPreview();
        return;
      }
      if (id === "continue") {
        const first = bio.buttons[0];
        if (bio.continueMode !== "url" && first && first.kind === "page") {
          previewDetailId = first.id;
          previewMode = "detail";
          renderPreview();
        } else {
          pulse(previewLink);
        }
        return;
      }
      if (id === "destination") { pulse(previewLink); return; }
      const btn = bio.buttons.find((b) => b.id === id);
      if (btn && btn.kind === "page") {
        previewDetailId = btn.id;
        previewMode = "detail";
        renderPreview();
      } else {
        pulse(previewLink);
      }
      return;
    }

    const actEl = e.target.closest("[data-bio-act]");
    if (!actEl || actEl.disabled) return;
    const act = actEl.dataset.bioAct;

    if (act === "tab") {
      tab = actEl.dataset.tab === "appearance" ? "appearance" : "content";
      renderAll();
      animateIn($("#bioTabBody", root));
      return;
    }
    if (act === "preview-mode") {
      previewMode = actEl.dataset.pmode === "detail" ? "detail" : "main";
      if (previewMode === "detail" && !bio.buttons.some((b) => b.kind === "page")) previewMode = "main";
      renderPreview();
      return;
    }
    if (act === "save") { save(); return; }
    if (act === "copy") {
      const handle = normalizeHandle(currentUser.handle);
      if (!handle) return;
      copyText(bioPublicUrl(handle)).then(() => toast("URL copiada", "Cole onde quiser para divulgar sua Bio.", "success"));
      return;
    }
    if (act === "open") {
      const handle = normalizeHandle(currentUser.handle);
      if (!handle) return;
      if (JSON.stringify(bio) !== savedJson) toast("Salve antes de abrir", "Sua prévia está com alterações que ainda não foram publicadas.", "warn");
      window.open(bioPublicUrl(handle), "_blank", "noopener");
      return;
    }
    if (act === "add-button") {
      if (bio.buttons.length >= BIO_LIMITS.buttons) return toast("Limite atingido", `Máximo de ${BIO_LIMITS.buttons} botões por Bio.`, "warn");
      const kind = actEl.dataset.kind === "page" ? "page" : "link";
      const nb = {
        id: bioId("b"),
        kind,
        title: kind === "page" ? "Nova página" : "Novo link",
        subtitle: "",
        icon: kind === "page" ? "file" : "link2",
        color: bio.theme.accent,
        url: "",
        destination: "",
        description: "",
        continueLabel: "",
        actions: [],
        extras: []
      };
      bio.buttons.push(nb);
      editingId = nb.id;
      rerenderKeepScroll();
      return;
    }
    if (act === "edit-button") {
      const id = actEl.dataset.id;
      editingId = editingId === id ? "" : id;
      rerenderKeepScroll();
      return;
    }
    if (act === "delete-button") {
      const id = actEl.dataset.id;
      const btn = bio.buttons.find((b) => b.id === id);
      if (!btn) return;
      confirmDialog({
        title: "Excluir este botão?",
        message: `"${btn.title || "Sem título"}" será removido da sua Bio.`,
        confirmText: "Excluir botão",
        danger: true
      }).then((ok) => {
        if (!ok) return;
        bio.buttons = bio.buttons.filter((b) => b.id !== id);
        if (editingId === id) editingId = "";
        if (previewDetailId === id) { previewDetailId = ""; previewMode = "main"; }
        renderAll();
      });
      return;
    }
    if (act === "move") {
      const id = actEl.dataset.id;
      const dir = Number(actEl.dataset.dir);
      const idx = bio.buttons.findIndex((b) => b.id === id);
      const next = idx + dir;
      if (idx < 0 || next < 0 || next >= bio.buttons.length) return;
      [bio.buttons[idx], bio.buttons[next]] = [bio.buttons[next], bio.buttons[idx]];
      rerenderKeepScroll();
      return;
    }
    if (act === "add-action") {
      const btn = bio.buttons.find((b) => b.id === actEl.dataset.id);
      if (!btn || btn.actions.length >= BIO_LIMITS.actions) return;
      const meta = ACTION_TYPES[0];
      btn.actions.push({ type: meta.type, url: "", label: "", seconds: meta.seconds });
      rerenderKeepScroll();
      return;
    }
    if (act === "remove-action") {
      const btn = bio.buttons.find((b) => b.id === editingId);
      const idx = Number(actEl.dataset.idx);
      if (!btn || !btn.actions[idx]) return;
      btn.actions.splice(idx, 1);
      rerenderKeepScroll();
      return;
    }
    if (act === "add-extra") {
      const btn = bio.buttons.find((b) => b.id === actEl.dataset.id);
      if (!btn || btn.extras.length >= BIO_LIMITS.extras) return;
      btn.extras.push({ id: bioId("x"), kind: "download", title: "", subtitle: "", url: "" });
      rerenderKeepScroll();
      return;
    }
    if (act === "remove-extra") {
      const btn = bio.buttons.find((b) => b.id === editingId);
      const idx = Number(actEl.dataset.idx);
      if (!btn || !btn.extras[idx]) return;
      btn.extras.splice(idx, 1);
      rerenderKeepScroll();
      return;
    }
    if (act === "set-layout") {
      const key = actEl.dataset.key === "buttons" ? "buttons" : "profile";
      const val = actEl.dataset.val;
      if ((key === "profile" && (val === "row" || val === "stack")) || (key === "buttons" && (val === "list" || val === "grid"))) {
        bio.layout[key] = val;
        renderAll();
      }
      return;
    }
    if (act === "set-accent") {
      const color = String(actEl.dataset.color || "");
      if (/^#[0-9a-f]{6}$/i.test(color)) {
        bio.theme.accent = color.toLowerCase();
        renderAll();
      }
      return;
    }
    if (act === "set-bg") {
      const bg = actEl.dataset.bg;
      if (BIO_BACKGROUNDS.some((b) => b.id === bg)) {
        bio.theme.background = bg;
        bio.theme.customBg = "";
        renderAll();
      }
    }
  }

  function pulse(el) {
    el.classList.remove("bio-pulse");
    void el.offsetWidth;
    el.classList.add("bio-pulse");
    setTimeout(() => el.classList.remove("bio-pulse"), 520);
  }

  function rerenderKeepScroll() {
    const y = window.scrollY;
    renderAll();
    requestAnimationFrame(() => window.scrollTo({ top: y }));
  }

  /* ---------------- campos ---------------- */
  function onField(e, isChange) {
    const t = e.target;
    if (!t || !t.dataset || !t.dataset.field) return;
    const field = t.dataset.field;
    const rerender = t.dataset.rerender === "1";
    if (!isChange && rerender) {
      // input em select/checkbox/radio só reage no change
      if (t.tagName === "SELECT" || t.type === "checkbox" || t.type === "radio") return;
    }
    if (isChange && !rerender && t.type !== "url" && t.type !== "text" && t.type !== "number" && t.type !== "textarea") return;

    const value = t.type === "checkbox" ? t.checked : t.value;

    if (t.type === "range") {
      const valEl = $("#bioRadiusVal", root);
      if (valEl) valEl.textContent = `${value}px`;
    }

    const btnEl = t.closest("[data-btn-id]");
    if (btnEl) {
      const btn = bio.buttons.find((b) => b.id === btnEl.dataset.btnId);
      if (!btn) return;
      const actEl = t.closest("[data-action-idx]");
      if (actEl) {
        const action = btn.actions[Number(actEl.dataset.actionIdx)];
        if (!action) return;
        if (field === "type" && ACTION_MAP[value]) {
          action.type = value;
          action.label = "";
          action.seconds = ACTION_MAP[value].seconds;
          renderAll();
          return;
        }
        if (field === "seconds") {
          const n = Math.round(Number(value) || ACTION_MAP[action.type].seconds);
          action.seconds = Math.min(30, Math.max(3, n));
          if (isChange) t.value = String(action.seconds);
        } else {
          action[field] = String(value);
        }
        afterFieldChange(rerender);
        return;
      }
      const exEl = t.closest("[data-extra-idx]");
      if (exEl) {
        const extra = btn.extras[Number(exEl.dataset.extraIdx)];
        if (!extra) return;
        extra[field] = String(value);
        afterFieldChange(rerender);
        return;
      }
      if (field === "kind") {
        btn.kind = value === "page" ? "page" : "link";
        if (btn.kind === "page" && (btn.icon === "link2")) btn.icon = "file";
        if (btn.kind === "link" && (btn.icon === "file")) btn.icon = "link2";
        renderAll();
        return;
      }
      if (field === "color") {
        btn.color = /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : btn.color;
        const lbl = t.parentElement?.querySelector("span");
        if (lbl) lbl.textContent = btn.color;
      } else {
        btn[field] = String(value);
      }
      afterFieldChange(rerender);
      return;
    }

    const scope = t.dataset.scope;
    if (scope === "theme" || scope === "layout") {
      if (scope === "theme" && field === "radius") {
        const n = Number(value);
        bio.theme.radius = Number.isFinite(n) ? Math.min(28, Math.max(6, n)) : 16;
      } else if (scope === "theme" && field === "accent") {
        if (!/^#[0-9a-f]{6}$/i.test(value)) return;
        bio.theme.accent = value.toLowerCase();
      } else {
        bio[scope][field] = String(value);
      }
      // campos de tema (cor, fundo, arredondamento) atualizam só a prévia ao vivo,
      // sem recriar o formulário — assim o seletor de cor e o range não perdem o foco.
      afterFieldChange(false);
      return;
    }

    if (field === "verified" || field === "showContinue" || field === "effect") {
      bio[field] = Boolean(value);
    } else if (field === "continueMode") {
      bio.continueMode = value === "url" ? "url" : "first";
    } else {
      bio[field] = String(value);
    }
    afterFieldChange(rerender);
  }

  function afterFieldChange(rerender) {
    if (rerender) {
      renderAll();
    } else {
      renderPreview();
      updateSaveState();
    }
  }

  /* ---------------- salvar ---------------- */
  function validate() {
    const problems = [];
    if (!normalizeHandle(currentUser.handle)) return ["Defina um @handle em \"Meu perfil\" antes de salvar sua Bio."];
    if (String(bio.displayName || "").trim().length < 2) problems.push("Informe o nome exibido no perfil.");
    if (String(bio.avatar || "").trim() && !sanitizeUrl(bio.avatar)) problems.push("URL do avatar inválida. Use um endereço http(s) ou deixe em branco.");
    if (bio.continueMode === "url" && String(bio.continueUrl || "").trim() && !sanitizeUrl(bio.continueUrl)) problems.push("Link do botão continuar inválido. Use um endereço http(s).");
    bio.buttons.forEach((b, i) => {
      const label = `Botão ${i + 1}${b.title ? ` ("${b.title}")` : ""}`;
      if (String(b.title || "").trim().length < 2) problems.push(`${label}: informe um título.`);
      if (b.kind === "link") {
        if (!String(b.url || "").trim()) problems.push(`${label}: informe o link de destino.`);
        else if (!sanitizeUrl(b.url)) problems.push(`${label}: o link de destino não é um endereço válido.`);
      }
      if (b.kind === "page") {
        if (!String(b.destination || "").trim()) problems.push(`${label}: informe o link de destino da página.`);
        else if (!sanitizeUrl(b.destination)) problems.push(`${label}: o link de destino da página não é um endereço válido.`);
        b.actions.forEach((a, ai) => {
          if (!String(a.url || "").trim()) problems.push(`${label}, ação ${ai + 1}: informe o link da ação.`);
          else if (!sanitizeUrl(a.url)) problems.push(`${label}, ação ${ai + 1}: o link da ação não é um endereço válido.`);
        });
        b.extras.forEach((x, xi) => {
          if (!String(x.url || "").trim()) problems.push(`${label}, item extra ${xi + 1}: informe o link.`);
          else if (!sanitizeUrl(x.url)) problems.push(`${label}, item extra ${xi + 1}: o link do item não é um endereço válido.`);
        });
      }
    });
    return problems;
  }

  // @ já usado por outro criador (usuários ou índice de handles)
  async function handleTaken(handle) {
    const usersSnap = await get(ref(db, "users"));
    const users = usersSnap.val() && typeof usersSnap.val() === "object" ? usersSnap.val() : {};
    const clash = Object.entries(users).some(([uid, u]) => uid !== currentUser.uid && u?.uid !== currentUser.uid && normalizeHandle(u?.handle) === handle);
    if (clash) return true;
    const idxSnap = await get(ref(db, `bioHandles/${bioHandleKey(handle)}`));
    if (!idxSnap.exists()) return false;
    const ownerUid = String(idxSnap.val() || "");
    if (!ownerUid || ownerUid === currentUser.uid) return false;
    const owner = users[ownerUid];
    // índice de outro criador que ainda usa este @ bloqueia; índice órfão/antigo pode ser refeito
    return Boolean(owner && normalizeHandle(owner.handle) === handle);
  }

  async function save() {
    if (saving) return;
    const problems = validate();
    if (problems.length) {
      toast("Revise antes de salvar", problems[0], "warn", 5200);
      return;
    }
    saving = true;
    const btn = $("#bioSaveBtn", root);
    if (btn) { btn.disabled = true; btn.innerHTML = `<span class="spin"></span><span>Salvando...</span>`; }

    const handle = normalizeHandle(currentUser.handle);
    const oldHandle = normalizeHandle(storedHandle);
    const doc = normalizeBio({
      ...bio,
      uid: currentUser.uid,
      handle,
      updatedAt: Date.now(),
      buttons: bio.buttons.map((b) => ({
        ...b,
        title: String(b.title || "").trim(),
        url: String(b.url || "").trim(),
        destination: String(b.destination || "").trim(),
        actions: b.actions.map((a) => ({ ...a, url: String(a.url || "").trim() })),
        extras: b.extras.map((x) => ({ ...x, url: String(x.url || "").trim() }))
      }))
    }, base);

    try {
      if (await handleTaken(handle)) {
        saving = false;
        if (btn) { btn.disabled = false; btn.innerHTML = `${icon("save", 15)} Salvar Bio`; }
        updateSaveState();
        toast("Handle indisponível", `@${handle} já está em uso por outro criador. Troque seu @ em "Meu perfil" para publicar a Bio.`, "warn", 5600);
        return;
      }
      await set(ref(db, `bios/${currentUser.uid}`), doc);
      await set(ref(db, `bioHandles/${bioHandleKey(handle)}`), currentUser.uid);
      // criador trocou de @: remove o índice antigo (se ainda apontar para ele)
      if (oldHandle && oldHandle !== handle) {
        const oldKey = bioHandleKey(oldHandle);
        try {
          const oldSnap = await get(ref(db, `bioHandles/${oldKey}`));
          if (oldSnap.exists() && String(oldSnap.val() || "") === currentUser.uid) {
            await remove(ref(db, `bioHandles/${oldKey}`));
          }
        } catch (errOld) {
          console.warn("Bio handle antigo:", errOld);
        }
      }
      bio = normalizeBio(doc, base);
      savedJson = JSON.stringify(bio);
      storedHandle = handle;
      saving = false;
      renderAll();
      toast("Bio publicada", "Sua página pública já está atualizada.", "success");
    } catch (err) {
      saving = false;
      console.error("Salvar bio:", err);
      if (btn) { btn.disabled = false; btn.innerHTML = `${icon("save", 15)} Salvar Bio`; }
      updateSaveState();
      toast("Não foi possível salvar", "Verifique sua conexão e as regras do Firebase.", "error");
    }
  }

  return function cleanup() {
    disposed = true;
    ac.abort();
  };
}
