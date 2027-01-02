// ============================================================
// SubNess — painel do criador
// ============================================================
import { db, ref, get, set, update, remove, onValue } from "./firebase.js";
import {
  requireUser, logout, clearSession, makeSalt, hashPassword
} from "./auth.js";
import {
  $, $$, icon, hydrateIcons, toast, reportError, escapeHtml, avatarHTML, firstName,
  formatNumber, pct, dayKey, lastDays, shortDay, timeAgo, formatDate, formatDateTime,
  planFor, copyText, absoluteLink, shareUrl, confirmDialog, setLoading, downloadFile,
  toCSV, sanitizeUrl, hostOf, initReveal
} from "./ui.js";
import { computeRanking, renderPodium, initArena, weekTotals, weeklyStats } from "./ranking.js";
import { mountBioEditor } from "./bio-editor.js";
import { bioHandleKey, normalizeHandle } from "./bio-shared.js";
import { openSupportChat } from "./chat.js";

const VIEWS = ["dashboard", "links", "bio", "ranking", "reports", "profile"];
const CRUMBS = { dashboard: "Visão geral", links: "Meus links", bio: "Bio Link", ranking: "Ranking", reports: "Relatórios", profile: "Meu perfil" };
let bioCleanup = null;

let user = null;
let links = [];
let allLinks = [];
let usersCache = null;
let view = "dashboard";
let linkQuery = "";
let linkFilter = "all";
let rankingDays = 7;
let arena = null;
let linksUnsub = null;
let firstSnapshot = true;
let pendingAvatar = "";
let navBound = false;

const el = {
  appView: $("#appView"),
  sidebar: $("#sidebar"),
  overlay: $("#sbOverlay"),
  sbToggle: $("#sbToggle"),
  sbPlan: $("#sbPlan"),
  sbUser: $("#sbUser"),
  sbLinkCount: $("#sbLinkCount"),
  crumb: $("#crumb"),
  topAvatar: $("#topAvatar"),
  newsModal: $("#newsModal")
};

boot();

async function boot() {
  hydrateIcons();
  bindModals();

  user = await requireUser();
  if (!user) return;
  pendingAvatar = user.avatar || "";

  try {
    const snap = await get(ref(db, "links"));
    setLinks(snap.val());
  } catch (err) {
    console.warn("Links:", err);
    toast("Não foi possível carregar seus links", "Verifique as regras do Firebase.", "error");
  }

  renderShell();
  bindNav();
  bindDelegates();
  subscribeLinks();

  const initial = location.hash.replace("#", "");
  navigate(VIEWS.includes(initial) ? initial : "dashboard", false);
}

/* ---------------- dados ---------------- */
function setLinks(raw) {
  const obj = raw || {};
  allLinks = Object.entries(obj).map(([id, l]) => ({ id, ...l }));
  links = allLinks
    .filter((l) => l.ownerUid === user.uid)
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  renderShell();
}

function subscribeLinks() {
  if (linksUnsub) linksUnsub();
  linksUnsub = onValue(ref(db, "links"), (snap) => {
    if (firstSnapshot) { firstSnapshot = false; return; }
    setLinks(snap.val());
    if (view === "links") renderLinksList();
    else if (view === "dashboard" || view === "reports") renderView(false);
  });
}

function totalViews() { return links.reduce((a, l) => a + (Number(l.views) || 0), 0); }
function totalUnlocks() { return links.reduce((a, l) => a + (Number(l.unlocks) || 0), 0); }
function activeLinks() { return links.filter((l) => l.active !== false).length; }

function renderShell() {
  if (!user) return;
  const plan = planFor(totalUnlocks());
  const next = plan.next;
  if (el.sbLinkCount) el.sbLinkCount.textContent = String(links.length);

  if (el.sbPlan) {
    el.sbPlan.innerHTML = `
      <div class="sp-top">
        <span class="sp-name">Plano ${escapeHtml(plan.name)}</span>
        <span class="sp-pill" style="color:${plan.color};border:1px solid ${plan.color}44;background:${plan.color}14">${icon(plan.icon, 9)} ${escapeHtml(plan.name)}</span>
      </div>
      <div class="progress"><span style="width:${plan.progress}%;background:linear-gradient(90deg,${plan.color},#d69a45)"></span></div>
      <span class="sp-next">${next ? `${formatNumber(plan.toNext)} desbloqueios para ${next.name}` : 'Nível máximo alcançado'}</span>`;
  }

  if (el.sbUser) {
    el.sbUser.innerHTML = `
      ${avatarHTML(user, 34)}
      <div class="grow" style="min-width:0">
        <div class="su-name truncate">${escapeHtml(user.name || 'Criador')}</div>
        <div class="su-handle truncate">@${escapeHtml(user.handle || 'criador')}</div>
      </div>
      <button class="su-btn" data-logout title="Sair">${icon('logout', 14)}</button>`;
  }

  if (el.topAvatar) {
    el.topAvatar.innerHTML = avatarHTML(user, 32);
    el.topAvatar.title = `${user.name || 'Meu perfil'} · @${user.handle || 'criador'}`;
  }
}

/* ---------------- navegação ---------------- */
function bindNav() {
  if (navBound) return;
  navBound = true;

  document.addEventListener("click", (e) => {
    const nav = e.target.closest("[data-view], [data-nav]");
    if (nav) {
      const v = nav.dataset.view || nav.dataset.nav;
      if (VIEWS.includes(v)) {
        e.preventDefault();
        navigate(v);
      }
    }
    const logoutBtn = e.target.closest("[data-logout]");
    if (logoutBtn) askLogout();
    const supportBtn = e.target.closest("[data-support]");
    if (supportBtn) {
      toggleSidebar(false);
      openSupportChat({ user }).catch((err) => {
        console.error("Suporte:", err);
        toast("Suporte indisponível", "Tente novamente em instantes.", "error");
      });
    }
  });

  el.sbToggle?.addEventListener("click", () => toggleSidebar(true));
  el.overlay?.addEventListener("click", () => toggleSidebar(false));
  window.addEventListener("hashchange", () => {
    const v = location.hash.replace("#", "");
    if (VIEWS.includes(v) && v !== view) navigate(v, false);
  });
  $("#logoutTop")?.addEventListener("click", askLogout);
  el.topAvatar?.addEventListener("click", () => navigate("profile"));
  $("#newsBtn")?.addEventListener("click", openNews);
  $("#year") && ($("#year").textContent = new Date().getFullYear());
}

function toggleSidebar(open) {
  el.sidebar.classList.toggle("open", open);
  el.overlay.classList.toggle("open", open);
}

function navigate(v, push = true) {
  if (!VIEWS.includes(v)) v = "dashboard";
  if (bioCleanup) { bioCleanup(); bioCleanup = null; }
  view = v;
  if (arena) { arena.destroy(); arena = null; }
  if (push && location.hash !== `#${v}`) history.replaceState(null, "", `#${v}`);
  $$(".sb-item[data-view]").forEach((b) => b.classList.toggle("active", b.dataset.view === v));
  if (el.crumb) el.crumb.textContent = CRUMBS[v];
  toggleSidebar(false);
  renderView(true);
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function renderView(animate = true) {
  if (!user) return;
  const root = el.appView;
  switch (view) {
    case "links": root.innerHTML = viewLinks(); bindLinksView(); break;
    case "bio":
      if (bioCleanup) { bioCleanup(); bioCleanup = null; }
      bioCleanup = mountBioEditor(root, user);
      break;
    case "ranking": root.innerHTML = viewRankingSkeleton(); renderRanking(); break;
    case "reports": root.innerHTML = viewReports(); bindReports(); break;
    case "profile": root.innerHTML = viewProfile(); bindProfile(); break;
    default: root.innerHTML = viewDashboard(); break;
  }
  if (animate) {
    root.classList.remove("view-fade");
    void root.offsetWidth;
    root.classList.add("view-fade");
  }
  hydrateIcons(root);
  initReveal(root);
}

/* ============================================================
   VISÃO GERAL
   ============================================================ */
function viewDashboard() {
  const views = totalViews();
  const unlocks = totalUnlocks();
  const conv = pct(unlocks, views);
  const week = weekTotals(links);
  const plan = planFor(unlocks);
  const hour = new Date().getHours();
  const greet = hour < 12 ? "Bom dia" : hour < 18 ? "Boa tarde" : "Boa noite";
  const top = [...links].sort((a, b) => (b.unlocks || 0) - (a.unlocks || 0)).slice(0, 4);
  const cards = [
    { c: "c-blue", ic: "eye", label: "Visitas totais", val: formatNumber(views), chip: `+${formatNumber(week.views)} na semana`, foot: `${formatNumber(links.length)} links no total` },
    { c: "c-pink", ic: "lock", label: "Desbloqueios", val: formatNumber(unlocks), chip: `+${formatNumber(week.unlocks)} na semana`, foot: `Conversão de ${conv}%` },
    { c: "c-green", ic: "chart", label: "Conversão geral", val: `${conv}%`, chip: "média dos links", neutral: true, foot: `${formatNumber(views - unlocks)} visitas sem unlock` },
    { c: "c-gold", ic: "link2", label: "Links ativos", val: formatNumber(activeLinks()), chip: `${links.length} criados`, neutral: true, foot: plan.next ? `Nível ${plan.name} · ${plan.progress}%` : 'Nível máximo' }
  ];

  return `
    <div class="view-head">
      <div>
        <span class="eyebrow">${icon('sparkles', 12)} Painel do criador</span>
        <h1>${greet}, ${escapeHtml(firstName(user.name))} <span class="wave">👋</span></h1>
        <p class="view-sub">Aqui está o resumo da sua comunidade. Crie links, acompanhe a conversão e suba no ranking.</p>
      </div>
      <div class="view-actions">
        <button class="btn btn-ghost btn-sm" data-nav="ranking">${icon('trophy', 15)} Ver ranking</button>
        <a class="btn btn-primary btn-sm" href="etapa.html">${icon('plus', 15)} Criar novo link</a>
      </div>
    </div>

    <div class="stat-grid">
      ${cards.map((c) => `
        <div class="stat-card ${c.c}">
          <div class="sc-top">
            <span class="sc-ic">${icon(c.ic, 17)}</span>
            <span class="sc-chip ${c.neutral ? 'neutral' : ''}">${c.neutral ? '' : icon('arrowUpRight', 10)} ${c.chip}</span>
          </div>
          <strong>${c.val}</strong>
          <span class="sc-label">${c.label}</span>
          <div class="sc-foot">${c.foot}</div>
        </div>`).join('')}
    </div>

    <div class="grid-2 mt-3">
      <section class="panel-box chart-panel">
        <div class="pb-head">
          <div><h3>${icon('chart', 15)} Visitas e desbloqueios</h3><p>Desempenho dos últimos 7 dias</p></div>
          <span class="pill blue">${icon('activity', 11)} Semana</span>
        </div>
        <div class="chart-legend" style="margin-bottom:6px">
          <span><i></i> Visitas</span>
          <span><i></i> Desbloqueios</span>
        </div>
        ${renderChart()}
      </section>

      <section class="panel-box">
        <div class="pb-head">
          <div><h3>${icon('flame', 15)} Links em destaque</h3><p>Seus melhores links por desbloqueio</p></div>
          <button class="pb-link" data-nav="links">Ver todos ${icon('arrowRight', 12)}</button>
        </div>
        ${top.length ? `<div class="tl-list">${top.map((l, i) => {
          const bg = linkBackground(l);
          return `
          <div class="tl-row">
            <span class="tl-rank">${i + 1}</span>
            <span class="tl-thumb" style="background-image:url('${escapeHtml(bg)}')">${icon('link2', 15)}</span>
            <div class="tl-info">
              <div class="tl-title">${escapeHtml(l.title || 'Sem título')}</div>
              <div class="tl-sub">${icon('globe', 10)} ${escapeHtml(hostOf(l.destination))} <span class="ls-dot"></span> ${(l.actions || []).length} ações</div>
            </div>
            <div class="tl-stats">
              <div><b>${formatNumber(l.unlocks)}</b><span>unlocks</span></div>
              <div><b>${formatNumber(l.views)}</b><span>visitas</span></div>
            </div>
          </div>`;
        }).join('')}</div>` : `
          <div class="empty" style="padding:34px 16px">
            <span class="ic">${icon('link2', 22)}</span>
            <h4>Nenhum link ainda</h4>
            <p>Crie seu primeiro link bloqueado e comece a aparecer no ranking semanal.</p>
            <a class="btn btn-primary btn-sm mt-2" href="etapa.html">${icon('plus', 14)} Criar link</a>
          </div>`}
      </section>
    </div>

    <div class="grid-2 equal mt-3">
      <section class="panel-box level-card">
        <div class="pb-head">
          <div><h3>${icon('medal', 15)} Seu nível</h3><p>Evolua acumulando desbloqueios</p></div>
          <span class="pill" style="color:${plan.color};border-color:${plan.color}44;background:${plan.color}12">${icon(plan.icon, 11)} ${plan.name}</span>
        </div>
        <div class="level-top">
          <span class="level-badge" style="background:radial-gradient(circle at 35% 30%,rgba(255,255,255,.25),transparent 60%),linear-gradient(145deg,${plan.color},#5b2a10)">${icon(plan.icon, 24)}</span>
          <div>
            <div class="level-name">Plano ${escapeHtml(plan.name)}</div>
            <div class="level-sub">${formatNumber(unlocks)} desbloqueios acumulados</div>
          </div>
        </div>
        <div class="level-progress">
          <div class="level-labels"><span>Progresso para ${plan.next ? plan.next.name : 'o topo'}</span><b>${plan.progress}%</b></div>
          <div class="progress"><span style="width:${plan.progress}%;background:linear-gradient(90deg,${plan.color},#d69a45)"></span></div>
          <div class="level-note">${icon(plan.next ? 'bolt' : 'crown', 12)} ${plan.next ? `Faltam ${formatNumber(plan.toNext)} desbloqueios para o próximo nível` : 'Você chegou ao nível Diamante. Lendário!'}</div>
        </div>
      </section>

      <section class="panel-box">
        <div class="pb-head">
          <div><h3>${icon('zap', 15)} Ações rápidas</h3><p>Atalhos para o seu dia a dia</p></div>
        </div>
        <div class="quick-grid">
          <a class="quick-item" href="etapa.html"><span class="qi">${icon('plus', 15)}</span><span>Criar link<small>Editor completo</small></span></a>
          <button class="quick-item" data-nav="bio"><span class="qi">${icon('seal', 15)}</span><span>Bio Link<small>Links e páginas</small></span></button>
          <button class="quick-item" data-nav="ranking"><span class="qi">${icon('swords', 15)}</span><span>Batalha pelo topo<small>Assistir arena</small></span></button>
          <button class="quick-item" data-nav="reports"><span class="qi">${icon('chart', 15)}</span><span>Baixar relatório<small>CSV e PDF</small></span></button>
          <button class="quick-item" data-nav="profile"><span class="qi">${icon('user', 15)}</span><span>Editar perfil<small>Avatar e bio</small></span></button>
        </div>
      </section>
    </div>`;
}

function renderChart() {
  const days = lastDays(7);
  const totals = Object.fromEntries(days.map((d) => [d, { views: 0, unlocks: 0 }]));
  links.forEach((l) => {
    Object.entries(l.daily || {}).forEach(([day, val]) => {
      if (!totals[day]) return;
      totals[day].views += Number(val?.views) || 0;
      totals[day].unlocks += Number(val?.unlocks) || 0;
    });
  });
  const max = Math.max(1, ...days.map((d) => Math.max(totals[d].views, totals[d].unlocks)));
  const has = days.some((d) => totals[d].views || totals[d].unlocks);
  if (!has) {
    return `<div class="chart-empty"><div><div style="font-size:12px;color:#9bb0ac">Ainda sem movimento esta semana</div><div style="font-size:10px;margin-top:4px">Compartilhe seu link para começar a ver dados aqui.</div></div></div>`;
  }
  const today = dayKey();
  return `<div class="bar-chart">${days.map((d) => {
    const v = totals[d];
    const hv = v.views ? Math.max(4, Math.round((v.views / max) * 100)) : 2;
    const hu = v.unlocks ? Math.max(4, Math.round((v.unlocks / max) * 100)) : 2;
    return `<div class="bc-col ${d === today ? 'today' : ''}">
      <div class="bc-bars">
        <span class="bc-bar views" style="height:${hv}%" data-v="${v.views} visitas"></span>
        <span class="bc-bar unlocks" style="height:${hu}%" data-v="${v.unlocks} unlocks"></span>
      </div>
      <span class="bc-label">${shortDay(d).replace('/', '/')}</span>
    </div>`;
  }).join('')}</div>`;
}

/* ============================================================
   MEUS LINKS
   ============================================================ */
function viewLinks() {
  return `
    <div class="view-head">
      <div>
        <span class="eyebrow">${icon('link2', 12)} Biblioteca</span>
        <h1>Meus links</h1>
        <p class="view-sub">Gerencie, copie e acompanhe o desempenho de cada link bloqueado.</p>
      </div>
      <div class="view-actions">
        <a class="btn btn-primary btn-sm" href="etapa.html">${icon('plus', 15)} Criar novo link</a>
      </div>
    </div>

    <div class="links-toolbar">
      <div class="searchbox">${icon('search', 15)}<input id="linkSearch" type="search" placeholder="Buscar por título ou destino..." value="${escapeHtml(linkQuery)}"></div>
      <div class="filter-tabs" id="linkFilters">
        <button data-filter="all" class="${linkFilter === 'all' ? 'active' : ''}">Todos</button>
        <button data-filter="active" class="${linkFilter === 'active' ? 'active' : ''}">Ativos</button>
        <button data-filter="paused" class="${linkFilter === 'paused' ? 'active' : ''}">Pausados</button>
      </div>
      <span class="links-meta">${links.length} link${links.length === 1 ? '' : 's'} · ${formatNumber(totalViews())} visitas</span>
    </div>

    <div class="link-list" id="linksList"></div>`;
}

function bindLinksView() {
  renderLinksList();
}

function renderLinksList() {
  const host = $("#linksList");
  if (!host) return;
  const q = linkQuery.trim().toLowerCase();
  let list = links.filter((l) => {
    if (linkFilter === "active" && l.active === false) return false;
    if (linkFilter === "paused" && l.active !== false) return false;
    if (!q) return true;
    return `${l.title || ''} ${l.destination || ''} ${(l.actions || []).map((a) => a.type).join(' ')}`.toLowerCase().includes(q);
  });

  if (!list.length) {
    host.innerHTML = `
      <div class="empty">
        <span class="ic">${icon(q || linkFilter !== 'all' ? 'search' : 'link2', 24)}</span>
        <h4>${q || linkFilter !== 'all' ? 'Nenhum link encontrado' : 'Seu primeiro link começa aqui'}</h4>
        <p>${q || linkFilter !== 'all' ? 'Tente outro termo ou mude o filtro.' : 'Escolha um destino, adicione ações sociais e compartilhe. O resto é automático.'}</p>
        ${q || linkFilter !== 'all' ? `<button class="btn btn-ghost btn-sm mt-2" data-clear-filter>Limpar filtros</button>` : `<a class="btn btn-primary btn-sm mt-2" href="etapa.html">${icon('plus', 14)} Criar meu link</a>`}
      </div>`;
    return;
  }

  host.innerHTML = list.map((l) => {
    const acts = (l.actions || []).length;
    const conv = pct(l.unlocks, l.views);
    const paused = l.active === false;
    return `
      <div class="link-row ${paused ? 'paused' : ''}">
        <div class="link-main">
          <span class="link-thumb" style="background-image:url('${escapeHtml(linkBackground(l))}')">${icon('link2', 16)}</span>
          <div class="grow" style="min-width:0">
            <div class="link-title">${escapeHtml(l.title || 'Sem título')}</div>
            <div class="link-sub">
              ${icon('globe', 10)}<span class="ls-host">${escapeHtml(hostOf(l.destination))}</span>
              <span class="ls-dot"></span>
              <span class="ls-actions">${icon('layers', 10)} ${acts} ação${acts === 1 ? '' : 'ões'}</span>
              <span class="ls-dot"></span>
              <span class="tag ${paused ? 'gray' : 'green'}" style="height:16px;font-size:6.5px;padding:0 5px">${paused ? 'PAUSADO' : 'ATIVO'}</span>
            </div>
          </div>
        </div>
        <div class="link-stat"><b>${formatNumber(l.views)}</b><span>visitas</span></div>
        <div class="link-stat"><b>${formatNumber(l.unlocks)}</b><span>unlocks</span></div>
        <div class="link-stat green"><b>${conv}%</b><span>conversão</span></div>
        <div class="link-toggle">
          <label class="switch" title="${paused ? 'Ativar link' : 'Pausar link'}">
            <input type="checkbox" data-toggle="${l.id}" ${paused ? '' : 'checked'}>
            <span></span>
          </label>
        </div>
        <div class="link-actions">
          <button class="btn-icon" data-act="copy" data-id="${l.id}" title="Copiar link">${icon('copy', 14)}</button>
          <button class="btn-icon" data-act="open" data-id="${l.id}" title="Abrir link">${icon('external', 14)}</button>
          <button class="btn-icon" data-act="edit" data-id="${l.id}" title="Editar">${icon('edit', 14)}</button>
          <button class="btn-icon danger" data-act="delete" data-id="${l.id}" title="Excluir">${icon('trash', 14)}</button>
        </div>
      </div>`;
  }).join('') + `
    <div class="row between mt-2" style="padding:0 2px">
      <span class="tiny dim">Mostrando ${list.length} de ${links.length} links</span>
      <button class="pb-link" data-act="copy-all">${icon('copy', 12)} Copiar todos os links</button>
    </div>`;
}

function linkBackground(l) {
  if (l.customBackground) {
    const u = sanitizeUrl(l.customBackground);
    if (u) return u;
  }
  const bg = /^fundo-[1-6]$/.test(l.background || '') ? l.background : 'fundo-1';
  return `assets/img/${bg}.jpg`;
}

function bindDelegates() {
  el.appView.addEventListener("click", async (e) => {
    const filterBtn = e.target.closest("[data-filter]");
    if (filterBtn) {
      linkFilter = filterBtn.dataset.filter;
      $$("#linkFilters button").forEach((b) => b.classList.toggle("active", b === filterBtn));
      renderLinksList();
      return;
    }
    if (e.target.closest("[data-clear-filter]")) {
      linkQuery = "";
      linkFilter = "all";
      renderView(false);
      return;
    }

    const act = e.target.closest("[data-act]");
    if (act) {
      const id = act.dataset.id;
      const link = links.find((l) => l.id === id);
      if (act.dataset.act === "copy-all") {
        await copyText(links.map((l) => absoluteLink(l.id)).join("\n"));
        toast("Links copiados", `${links.length} URLs na área de transferência.`, "success");
        return;
      }
      if (!link) return;
      if (act.dataset.act === "copy") {
        await copyText(absoluteLink(link.id));
        toast("Link copiado", "Cole onde quiser para compartilhar.", "success");
      } else if (act.dataset.act === "open") {
        window.open(absoluteLink(link.id), "_blank", "noopener");
      } else if (act.dataset.act === "edit") {
        location.href = `etapa.html?id=${encodeURIComponent(link.id)}`;
      } else if (act.dataset.act === "share") {
        await shareUrl(absoluteLink(link.id), link.title || "SubNess");
      } else if (act.dataset.act === "delete") {
        const ok = await confirmDialog({
          title: "Excluir este link?",
          message: `"${link.title || 'Sem título'}" será removido junto com as estatísticas. Essa ação não pode ser desfeita.`,
          confirmText: "Excluir link",
          danger: true
        });
        if (!ok) return;
        try {
          await remove(ref(db, `links/${link.id}`));
          links = links.filter((l) => l.id !== link.id);
          renderLinksList();
          renderShell();
          toast("Link excluído", "As estatísticas dele também foram removidas.", "success");
        } catch (err) {
          reportError("Não foi possível excluir", err);
        }
      }
      return;
    }

    const rankDays = e.target.closest("[data-rank-days]");
    if (rankDays) {
      rankingDays = Number(rankDays.dataset.rankDays) === 30 ? 30 : 7;
      $$("[data-rank-days]").forEach((b) => b.classList.toggle("active", b === rankDays));
      renderRanking();
      return;
    }
    if (e.target.closest("[data-rank-refresh]")) {
      usersCache = null;
      renderRanking(true);
      return;
    }

    const toggleLabel = e.target.closest("[data-rank-open]");
    if (toggleLabel) {
      const link = links.find((l) => l.id === toggleLabel.dataset.rankOpen);
      if (link) window.open(absoluteLink(link.id), "_blank", "noopener");
    }
  });

  el.appView.addEventListener("input", (e) => {
    if (e.target.id === "linkSearch") {
      linkQuery = e.target.value;
      renderLinksList();
    }
    if (e.target.id === "bioInput") {
      const count = $("#bioCount");
      if (count) count.textContent = `${e.target.value.length}/300`;
    }
  });

  el.appView.addEventListener("change", async (e) => {
    const toggle = e.target.closest("[data-toggle]");
    if (toggle) {
      const id = toggle.dataset.toggle;
      const active = toggle.checked;
      try {
        await update(ref(db, `links/${id}`), { active, updatedAt: Date.now() });
        const link = links.find((l) => l.id === id);
        if (link) link.active = active;
        toast(active ? "Link ativado" : "Link pausado", active ? "Visitantes já podem desbloquear." : "O link mostra que está indisponível.", "success", 2600);
        renderLinksList();
      } catch (err) {
        toggle.checked = !active;
        reportError("Falha ao atualizar", err);
      }
    }
  });
}

/* ============================================================
   RANKING + ARENA
   ============================================================ */
function viewRankingSkeleton() {
  return `
    <div class="view-head">
      <div>
        <span class="eyebrow">${icon('trophy', 12)} Comunidade SubNess</span>
        <h1>Ranking <span style="color:#f4c35a">semanal</span></h1>
        <p class="view-sub">Quem transforma visitas em conexões. Os destaques do período e a arena onde o Top 1 defende o cinturão.</p>
      </div>
      <div class="view-actions">
        <div class="rank-filter">
          <button data-rank-days="7" class="${rankingDays === 7 ? 'active' : ''}">7 dias</button>
          <button data-rank-days="30" class="${rankingDays === 30 ? 'active' : ''}">30 dias</button>
        </div>
        <button class="btn btn-ghost btn-sm" data-rank-refresh>${icon('refresh', 14)} Atualizar</button>
      </div>
    </div>
    <div class="rank-summary">
      <div class="rs-item"><span class="rs-ic">${icon('users', 16)}</span><div><div class="rs-val skeleton" style="width:50px;height:20px"></div><div class="rs-lbl">criadores no ranking</div></div></div>
      <div class="rs-item"><span class="rs-ic">${icon('eye', 16)}</span><div><div class="rs-val skeleton" style="width:70px;height:20px"></div><div class="rs-lbl">visitas no período</div></div></div>
      <div class="rs-item"><span class="rs-ic">${icon('lock', 16)}</span><div><div class="rs-val skeleton" style="width:60px;height:20px"></div><div class="rs-lbl">desbloqueios no período</div></div></div>
    </div>
    <div class="podium-loading"><div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div></div>
    <div class="skeleton mt-3" style="height:520px;border-radius:20px"></div>`;
}

async function renderRanking(force = false) {
  const requestView = view;
  try {
    if (!usersCache || force) {
      const snap = await get(ref(db, "users"));
      usersCache = Object.values(snap.val() || {});
    }
    if (view !== "ranking") return;

    const ranked = computeRanking(usersCache, allLinks, rankingDays);
    const stats = weeklyStats(ranked);
    const weekLabel = rankingDays === 7 ? "na semana" : "nos últimos 30 dias";
    const my = ranked.find((u) => u.uid === user.uid);
    const top3 = ranked[2];
    const gapTop3 = my && my.pos > 3 && top3 ? Math.max(0, (top3.unlocks || 0) - (my.unlocks || 0)) : 0;

    el.appView.innerHTML = `
      <div class="view-head">
        <div>
          <span class="eyebrow">${icon('trophy', 12)} Comunidade SubNess</span>
          <h1>Ranking <span style="color:#f4c35a">${rankingDays === 7 ? 'semanal' : 'do mês'}</span></h1>
          <p class="view-sub">Quem transforma visitas em conexões. Os destaques ${weekLabel} e a arena onde o Top 1 defende o cinturão.</p>
        </div>
        <div class="view-actions">
          <div class="rank-filter">
            <button data-rank-days="7" class="${rankingDays === 7 ? 'active' : ''}">7 dias</button>
            <button data-rank-days="30" class="${rankingDays === 30 ? 'active' : ''}">30 dias</button>
          </div>
          <button class="btn btn-ghost btn-sm" data-rank-refresh>${icon('refresh', 14)} Atualizar</button>
        </div>
      </div>

      <div class="rank-summary">
        <div class="rs-item"><span class="rs-ic">${icon('users', 16)}</span><div><div class="rs-val">${formatNumber(stats.creators)}</div><div class="rs-lbl">criadores no ranking</div></div></div>
        <div class="rs-item"><span class="rs-ic">${icon('eye', 16)}</span><div><div class="rs-val">${formatNumber(stats.views)}</div><div class="rs-lbl">visitas ${weekLabel}</div></div></div>
        <div class="rs-item"><span class="rs-ic">${icon('lock', 16)}</span><div><div class="rs-val">${formatNumber(stats.unlocks)}</div><div class="rs-lbl">desbloqueios ${weekLabel}</div></div></div>
      </div>

      <div class="ranking-top">
        <h2>${icon('crown', 18)} Os destaques ${rankingDays === 7 ? 'da semana' : 'do mês'}</h2>
        <span class="muted">TOP 3 · ${rankingDays === 7 ? 'Últimos 7 dias' : 'Últimos 30 dias'}</span>
      </div>
      <div class="podium" id="podium"></div>

      <div class="my-rank">
        <span class="mr-pos">${my ? `#${my.pos}` : '—'}</span>
        <div class="mr-info">
          <b>${my ? `Sua posição: #${my.pos} ${my.pos <= 3 ? '· no pódio!' : ''}` : 'Você ainda não está no ranking'}</b>
          <span>${my ? `${formatNumber(my.unlocks)} desbloqueios ${weekLabel} · ${formatNumber(my.views)} visitas` : 'Crie um link ativo e gere desbloqueios para entrar na disputa.'}</span>
        </div>
        <div class="mr-gap">
          ${my && my.pos === 1 ? 'LIDERANDO' : my && my.pos <= 3 ? 'NO PÓDIO' : my ? 'PARA O TOP 3' : 'ENTRE NA ARENA'}
          <b>${my && my.pos <= 3 ? icon('trophy', 14) : my ? formatNumber(gapTop3) : icon('plus', 14)}</b>
        </div>
      </div>

      <div class="arena-section-title">
        <div>
          <h2>${icon('swords', 18)} Batalha pelo topo</h2>
          <p>Top 1 contra Top 2 · o vencedor é sempre quem tem mais desbloqueios no período.</p>
        </div>
        <span class="pill gold">${icon('crown', 11)} ${rankingDays === 7 ? 'Rodada semanal' : 'Rodada mensal'}</span>
      </div>
      <div id="arenaRoot"></div>

      <div class="arena-note">
        ${icon('info', 15)}
        <div><b>Como funciona:</b> o líder entra com o personagem TOP 1 e o desafiante com o TOP 2. Cada golpe representa a diferença de desbloqueios: quem está na frente vence a batalha e defende o topo. Atualize quando quiser para simular de novo.</div>
      </div>

      <div class="grid-2 equal mt-3">
        <section class="panel-box">
          <div class="pb-head"><div><h3>${icon('flame', 15)} Links no topo</h3><p>Maiores desbloqueios ${weekLabel}</p></div></div>
          ${topLinksForRanking(ranked)}
        </section>
        <section class="panel-box">
          <div class="pb-head"><div><h3>${icon('chart', 15)} Como subir</h3><p>Dicas rápidas para ganhar posições</p></div></div>
          <div class="tl-list">
            <div class="tl-row"><span class="tl-thumb" style="background:linear-gradient(135deg,#17b897,#d69a45)">${icon('share', 15)}</span><div class="tl-info"><div class="tl-title">Compartilhe em horário de pico</div><div class="tl-sub">Mais visitas = mais chance de desbloqueio.</div></div></div>
            <div class="tl-row"><span class="tl-thumb" style="background:linear-gradient(135deg,#ff7a59,#ff9d5c)">${icon('youtube', 15)}</span><div class="tl-info"><div class="tl-title">Use ações de uma única plataforma</div><div class="tl-sub">Fluxos curtos convertem melhor no YouTube.</div></div></div>
            <div class="tl-row"><span class="tl-thumb" style="background:linear-gradient(135deg,#4be0a6,#17b897)">${icon('refresh', 15)}</span><div class="tl-info"><div class="tl-title">Atualize o vídeo em destaque</div><div class="tl-sub">No editor, ative "vídeo novo automático".</div></div></div>
          </div>
        </section>
      </div>`;

    hydrateIcons(el.appView);
    renderPodium($("#podium"), ranked, { myUid: user.uid, weekLabel });

    const arenaRoot = $("#arenaRoot");
    if (arenaRoot) {
      if (arena) arena.destroy();
      arena = initArena(arenaRoot, ranked, { myUid: user.uid, weekLabel });
      initReveal(el.appView);
    }
  } catch (err) {
    if (view !== "ranking") return;
    reportError("Não foi possível carregar o ranking", err);
    el.appView.innerHTML = `
      <div class="view-head"><div><h1>Ranking</h1><p class="view-sub">Não foi possível carregar os dados da comunidade.</p></div></div>
      <div class="empty"><span class="ic">${icon('alert', 24)}</span><h4>Falha ao carregar</h4><p>Verifique sua conexão e as regras do Realtime Database.</p><button class="btn btn-primary btn-sm mt-2" data-rank-refresh>${icon('refresh', 14)} Tentar novamente</button></div>`;
  }
}

function topLinksForRanking(ranked) {
  const byUser = new Map(ranked.map((r) => [r.uid, r]));
  const rankedLinks = allLinks
    .filter((l) => l.active !== false)
    .map((l) => {
      let weekViews = 0; let weekUnlocks = 0;
      const days = new Set(lastDays(rankingDays));
      Object.entries(l.daily || {}).forEach(([d, v]) => {
        if (!days.has(d)) return;
        weekViews += Number(v?.views) || 0;
        weekUnlocks += Number(v?.unlocks) || 0;
      });
      return { ...l, weekViews, weekUnlocks };
    })
    .sort((a, b) => b.weekUnlocks - a.weekUnlocks || b.weekViews - a.weekViews)
    .slice(0, 4);

  if (!rankedLinks.length) return `<div class="empty" style="padding:30px 16px"><span class="ic">${icon('link2', 20)}</span><h4>Nenhum link ativo</h4><p>Ative um link e compartilhe para disputar o topo.</p></div>`;

  return `<div class="tl-list">${rankedLinks.map((l, i) => `
    <div class="tl-row">
      <span class="tl-rank">${i + 1}</span>
      <span class="tl-thumb" style="background-image:url('${escapeHtml(linkBackground(l))}')">${icon('link2', 15)}</span>
      <div class="tl-info">
        <div class="tl-title">${escapeHtml(l.title || 'Sem título')}</div>
        <div class="tl-sub">@${escapeHtml(byUser.get(l.ownerUid)?.handle || user.handle)} · ${escapeHtml(hostOf(l.destination))}</div>
      </div>
      <div class="tl-stats"><div><b>${formatNumber(l.weekUnlocks)}</b><span>unlocks</span></div><div><b>${formatNumber(l.weekViews)}</b><span>visitas</span></div></div>
    </div>`).join('')}</div>`;
}

/* ============================================================
   RELATÓRIOS
   ============================================================ */
function viewReports() {
  const views = totalViews();
  const unlocks = totalUnlocks();
  const conv = pct(unlocks, views);
  const avg = links.length ? Math.round(unlocks / links.length) : 0;
  return `
    <div class="view-head">
      <div>
        <span class="eyebrow">${icon('chart', 12)} Análises</span>
        <h1>Relatórios</h1>
        <p class="view-sub">Visão consolidada dos seus links, com exportação em CSV e impressão em PDF.</p>
      </div>
      <div class="view-actions">
        <button class="btn btn-ghost btn-sm" id="exportCsv">${icon('download', 14)} Exportar CSV</button>
        <button class="btn btn-primary btn-sm" id="printReport">${icon('file', 14)} Imprimir / PDF</button>
      </div>
    </div>

    <div class="report-summary">
      <div class="report-box"><span>Visitas</span><b>${formatNumber(views)}</b><small>todas as visitas registradas</small></div>
      <div class="report-box"><span>Desbloqueios</span><b>${formatNumber(unlocks)}</b><small>ações concluídas</small></div>
      <div class="report-box"><span>Conversão</span><b>${conv}%</b><small>visitas que desbloquearam</small></div>
      <div class="report-box"><span>Média por link</span><b>${formatNumber(avg)}</b><small>desbloqueios por link</small></div>
    </div>

    <section class="panel-box">
      <div class="pb-head">
        <div><h3>${icon('layers', 15)} Desempenho por link</h3><p>${links.length} links · ${new Date().toLocaleDateString('pt-BR')}</p></div>
        <span class="pill blue">${icon('database', 11)} tempo real</span>
      </div>
      ${links.length ? `
      <div class="table-wrap report-table">
        <table class="table">
          <thead><tr><th>Link</th><th>Status</th><th>Visitas</th><th>Desbloqueios</th><th>Conversão</th><th>Criado em</th><th></th></tr></thead>
          <tbody>${[...links].sort((a, b) => (b.unlocks || 0) - (a.unlocks || 0)).map((l) => `
            <tr>
              <td><div class="cell-main"><span class="link-thumb" style="width:32px;height:32px;border-radius:8px;background-image:url('${escapeHtml(linkBackground(l))}')">${icon('link2', 13)}</span><div><div class="cell-title">${escapeHtml(l.title || 'Sem título')}</div><div class="cell-sub">${escapeHtml(hostOf(l.destination))}</div></div></div></td>
              <td><span class="tag ${l.active === false ? 'gray' : 'green'}">${l.active === false ? 'Pausado' : 'Ativo'}</span></td>
              <td class="num">${formatNumber(l.views)}</td>
              <td class="num">${formatNumber(l.unlocks)}</td>
              <td class="num" style="color:#8df0cf">${pct(l.unlocks, l.views)}%</td>
              <td class="dim">${formatDate(l.createdAt)}</td>
              <td><div class="actions"><button class="btn-icon" data-rank-open="${l.id}" title="Abrir">${icon('external', 13)}</button></div></td>
            </tr>`).join('')}</tbody>
        </table>
      </div>` : `<div class="empty"><span class="ic">${icon('chart', 22)}</span><h4>Sem dados para relatar</h4><p>Crie um link e compartilhe para começar a coletar visitas e desbloqueios.</p><a class="btn btn-primary btn-sm mt-2" href="etapa.html">${icon('plus', 14)} Criar link</a></div>`}
      <div class="report-foot"><span>Os dados são atualizados em tempo real pelo Firebase.</span><span>Período total · ${formatDateTime(Date.now())}</span></div>
    </section>`;
}

function bindReports() {
  $("#exportCsv")?.addEventListener("click", () => {
    const rows = [
      ["Link", "Status", "Visitas", "Desbloqueios", "Conversão (%)", "Criado em", "URL"],
      ...links.map((l) => [
        l.title || "Sem título",
        l.active === false ? "Pausado" : "Ativo",
        l.views || 0,
        l.unlocks || 0,
        pct(l.unlocks, l.views),
        formatDate(l.createdAt),
        absoluteLink(l.id)
      ])
    ];
    downloadFile(`subness-relatorio-${dayKey()}.csv`, "\uFEFF" + toCSV(rows), "text/csv;charset=utf-8");
    toast("Relatório exportado", "O CSV foi baixado com todos os seus links.", "success");
  });
  $("#printReport")?.addEventListener("click", () => window.print());
}

/* ============================================================
   PERFIL
   ============================================================ */
function viewProfile() {
  const views = totalViews();
  const unlocks = totalUnlocks();
  const plan = planFor(unlocks);
  return `
    <div class="view-head">
      <div>
        <span class="eyebrow">${icon('user', 12)} Sua identidade</span>
        <h1>Meu perfil</h1>
        <p class="view-sub">Uma identidade que combina com o que você cria. Sua foto, sua história e todo o seu conteúdo reunidos aqui.</p>
      </div>
      <div class="view-actions">
        <a class="btn btn-ghost btn-sm" href="index.html">${icon('external', 14)} Ver site</a>
      </div>
    </div>

    <div class="profile-grid">
      <aside class="panel-box profile-card">
        <div class="pc-avatar" id="avatarPreview">${avatarHTML({ ...user, avatar: pendingAvatar || user.avatar }, 116)}<button class="pc-cam" id="avatarBtn" title="Trocar foto">${icon('camera', 14)}</button></div>
        <input type="file" id="avatarInput" accept="image/png,image/jpeg,image/webp" hidden>
        <h2>${escapeHtml(user.name || 'Criador')}</h2>
        <div class="pc-handle">@${escapeHtml(user.handle || 'criador')}</div>
        <div class="pc-plan"><span class="pill" style="color:${plan.color};border-color:${plan.color}44;background:${plan.color}12">${icon(plan.icon, 11)} ${plan.name}</span></div>
        <div class="pc-progress">
          <div class="pp-lbl"><span>${plan.next ? `${formatNumber(plan.toNext)} unlocks para ${plan.next.name}` : 'Nível máximo'}</span><b>${plan.progress}%</b></div>
          <div class="progress"><span style="width:${plan.progress}%;background:linear-gradient(90deg,${plan.color},#d69a45)"></span></div>
        </div>
        <p class="pc-note">Seu jeito de criar começa com sua identidade. A foto e o nome aparecem no ranking e nos links.</p>
        <div class="pc-stats">
          <div><b>${formatNumber(links.length)}</b><span>links</span></div>
          <div><b>${formatNumber(views)}</b><span>visitas</span></div>
          <div><b>${formatNumber(unlocks)}</b><span>unlocks</span></div>
        </div>
      </aside>

      <div class="profile-forms">
        <section class="panel-box">
          <div class="pb-head"><div><h3>${icon('edit', 15)} Informações do criador</h3><p>Conte sua história. É isso que aparece no seu perfil.</p></div><span class="pill blue">${icon('user', 11)} público</span></div>
          <form id="profileForm">
            <div class="form-grid">
              <div class="field"><label for="nameInput">Nome de exibição</label><input id="nameInput" name="name" maxlength="40" value="${escapeHtml(user.name || '')}" placeholder="Seu nome" required></div>
              <div class="field"><label for="handleInput">@handle</label><div class="prefix-wrap"><span class="prefix">@</span><input id="handleInput" name="handle" maxlength="20" value="${escapeHtml(user.handle || '')}" placeholder="seu_handle" required></div><span class="hint">Apenas letras, números, ponto e underline.</span></div>
              <div class="field full"><label for="emailProfile">Email da conta</label><input id="emailProfile" value="${escapeHtml(user.email || '')}" disabled><span class="hint">O e-mail de login não pode ser alterado aqui.</span></div>
              <div class="field full"><label for="bioInput">Sobre você</label><textarea id="bioInput" maxlength="300" placeholder="O que você cria? O que inspira você?">${escapeHtml(user.bio || '')}</textarea><div class="row between"><span class="hint">Aparece no seu perfil público e na arena.</span><span class="hint" id="bioCount">${(user.bio || '').length}/300</span></div></div>
            </div>
            <div class="form-actions"><span class="muted">As alterações refletem em todos os seus links.</span><button class="btn btn-primary" type="submit" id="saveProfileBtn">${icon('save', 16)} Salvar perfil</button></div>
          </form>
        </section>

        <section class="panel-box">
          <div class="pb-head"><div><h3>${icon('shieldCheck', 15)} Segurança</h3><p>Troque sua senha periodicamente.</p></div><span class="pill green">${icon('lock', 11)} protegido</span></div>
          <form id="passwordForm">
            <div class="form-grid">
              <div class="field full"><label for="currentPass">Senha atual</label><input id="currentPass" type="password" autocomplete="current-password" placeholder="Digite sua senha atual" required></div>
              <div class="field"><label for="newPass">Nova senha</label><input id="newPass" type="password" autocomplete="new-password" placeholder="Mínimo 6 caracteres" required></div>
              <div class="field"><label for="newPass2">Confirmar nova senha</label><input id="newPass2" type="password" autocomplete="new-password" placeholder="Repita a nova senha" required></div>
            </div>
            <div class="form-actions"><button class="btn btn-ghost" type="submit" id="savePassBtn">${icon('key', 15)} Atualizar senha</button></div>
          </form>
        </section>

        <section class="panel-box danger-zone">
          <div class="pb-head"><div><h3>${icon('alert', 15)} Sessão</h3><p>Encerrar sua sessão neste dispositivo.</p></div></div>
          <div class="row between wrap">
            <span class="small muted">Sua conta permanece salva. Você pode entrar novamente quando quiser.</span>
            <button class="btn btn-danger btn-sm" id="logoutProfile">${icon('logout', 14)} Sair da conta</button>
          </div>
        </section>
      </div>
    </div>`;
}

function bindProfile() {
  const file = $("#avatarInput");
  $("#avatarBtn")?.addEventListener("click", () => file?.click());
  file?.addEventListener("change", handleAvatarFile);

  $("#profileForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = $("#saveProfileBtn");
    const name = $("#nameInput").value.trim();
    const rawHandle = $("#handleInput").value.trim().replace(/^@/, "").toLowerCase();
    const bio = $("#bioInput").value.trim();
    if (name.length < 2) return toast("Nome inválido", "Digite pelo menos 2 caracteres.", "warn");
    if (!/^[a-z0-9._]{3,20}$/.test(rawHandle)) return toast("Handle inválido", "Use de 3 a 20 caracteres: letras, números, ponto ou underline.", "warn");

    setLoading(btn, true, "Salvando...");
    try {
      if (!usersCache) {
        const snap = await get(ref(db, "users"));
        usersCache = Object.values(snap.val() || {});
      }
      const taken = usersCache.find((u) => u.uid !== user.uid && String(u.handle || "").toLowerCase() === rawHandle);
      if (taken) {
        setLoading(btn, false);
        return toast("Handle indisponível", `@${rawHandle} já está em uso. Escolha outro.`, "warn");
      }

      const avatar = pendingAvatar || "";
      const prevHandle = normalizeHandle(user.handle);
      await update(ref(db, `users/${user.uid}`), { name, handle: rawHandle, bio, avatar, updatedAt: Date.now() });
      user = { ...user, name, handle: rawHandle, bio, avatar };

      // criador trocou o @: mantém a Bio Link publicada apontando para o novo handle
      if (rawHandle !== prevHandle) {
        try {
          const bioSnap = await get(ref(db, `bios/${user.uid}`));
          if (bioSnap.exists()) {
            const newKey = bioHandleKey(rawHandle);
            const idxSnap = await get(ref(db, `bioHandles/${newKey}`));
            const ownerUid = idxSnap.exists() ? String(idxSnap.val() || "") : "";
            // índice de outro uid sem usuário correspondente é órfão e pode ser refeito
            const owner = ownerUid && ownerUid !== user.uid ? (usersCache || []).find((u) => u.uid === ownerUid) : null;
            if (!ownerUid || ownerUid === user.uid || !owner) {
              await update(ref(db, `bios/${user.uid}`), { handle: rawHandle, updatedAt: Date.now() });
              await set(ref(db, `bioHandles/${newKey}`), user.uid);
              if (prevHandle) {
                const oldKey = bioHandleKey(prevHandle);
                const oldSnap = await get(ref(db, `bioHandles/${oldKey}`));
                if (oldSnap.exists() && String(oldSnap.val() || "") === user.uid) {
                  await remove(ref(db, `bioHandles/${oldKey}`));
                }
              }
            }
          }
        } catch (errBio) {
          console.warn("Sincronizar @ da Bio:", errBio);
        }
      }

      const mine = links;
      await Promise.all(mine.map((l) => update(ref(db, `links/${l.id}`), {
        ownerName: name,
        ownerHandle: rawHandle,
        ownerAvatar: avatar
      }).catch(() => {})));
      if (usersCache) {
        const idx = usersCache.findIndex((u) => u.uid === user.uid);
        if (idx >= 0) usersCache[idx] = { ...usersCache[idx], ...user };
      }
      renderShell();
      toast("Perfil salvo", "Suas informações foram atualizadas.", "success");
      renderView(false);
    } catch (err) {
      reportError("Não foi possível salvar o perfil", err);
      setLoading(btn, false);
    }
  });

  $("#passwordForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = $("#savePassBtn");
    const current = $("#currentPass").value;
    const next = $("#newPass").value;
    const next2 = $("#newPass2").value;
    if (next.length < 6) return toast("Senha curta", "A nova senha precisa ter 6 ou mais caracteres.", "warn");
    if (next !== next2) return toast("Senhas diferentes", "A confirmação não confere.", "warn");
    setLoading(btn, true, "Atualizando...");
    try {
      const currHash = await hashPassword(current, user.salt || "");
      if (currHash !== user.passHash) {
        setLoading(btn, false);
        return toast("Senha atual incorreta", "Confira e tente novamente.", "error");
      }
      const salt = makeSalt();
      const passHash = await hashPassword(next, salt);
      await update(ref(db, `users/${user.uid}`), { salt, passHash, updatedAt: Date.now() });
      user = { ...user, salt, passHash };
      $("#passwordForm").reset();
      toast("Senha atualizada", "Use a nova senha no próximo acesso.", "success");
    } catch (err) {
      reportError("Não foi possível atualizar a senha", err);
    } finally {
      setLoading(btn, false);
    }
  });

  $("#logoutProfile")?.addEventListener("click", askLogout);

  bindDelegatesOnceProfile();
}

function bindDelegatesOnceProfile() {
  // a edição de avatar e o submit já são ligados acima; nada extra necessário
}

async function handleAvatarFile(e) {
  const file = e.target.files?.[0];
  if (!file) return;
  if (!/^image\//.test(file.type)) return toast("Formato inválido", "Envie uma imagem PNG, JPG ou WEBP.", "warn");
  if (file.size > 5 * 1024 * 1024) return toast("Imagem muito grande", "Use uma imagem de até 5 MB.", "warn");
  try {
    const dataUrl = await resizeImage(file, 176);
    pendingAvatar = dataUrl;
    const preview = $("#avatarPreview");
    if (preview) preview.innerHTML = avatarHTML({ ...user, avatar: dataUrl }, 116) + `<button class="pc-cam" id="avatarBtn" title="Trocar foto">${icon('camera', 14)}</button>`;
    $("#avatarBtn")?.addEventListener("click", () => $("#avatarInput")?.click());
    toast("Foto pronta", "Clique em salvar perfil para aplicar.", "success", 2600);
  } catch (err) {
    reportError("Não foi possível processar a imagem", err);
  }
}

function resizeImage(file, size) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Falha ao ler a imagem."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Arquivo de imagem inválido."));
      img.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");
        const scale = Math.max(size / img.width, size / img.height);
        const w = img.width * scale;
        const h = img.height * scale;
        ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
        resolve(canvas.toDataURL("image/jpeg", 0.82));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

/* ============================================================
   MODAIS / LOGOUT
   ============================================================ */
function bindModals() {
  const modal = el.newsModal;
  if (!modal) return;
  modal.querySelectorAll("[data-close-news]").forEach((b) => b.addEventListener("click", closeNews));
  modal.addEventListener("click", (e) => { if (e.target === modal) closeNews(); });
  modal.querySelector("[data-go-ranking]")?.addEventListener("click", () => {
    closeNews();
    navigate("ranking");
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeNews(); });
}

function openNews() {
  el.newsModal.hidden = false;
  document.body.style.overflow = "hidden";
}

function closeNews() {
  el.newsModal.hidden = true;
  document.body.style.overflow = "";
}

async function askLogout() {
  const ok = await confirmDialog({
    title: "Sair da conta?",
    message: "Você vai precisar entrar novamente para acessar o painel.",
    confirmText: "Sair",
    cancelText: "Continuar aqui"
  });
  if (!ok) return;
  clearSession();
  logout("index.html");
}
