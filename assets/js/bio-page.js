// ============================================================
// SubNess — página pública da Bio Link (bio.html?u=handle&b=botão)
// ============================================================
import { $, $$, icon, hydrateIcons, escapeHtml } from "./ui.js";
import { resolveBio, renderBioMain, renderBioDetail, bioPublicUrl } from "./bio-shared.js";

const app = $("#bioApp");
const params = new URLSearchParams(location.search);
const slug = params.get("u") || "";
const buttonId = params.get("b") || "";

boot();

async function boot() {
  if (!slug) {
    showError("Link da Bio inválido", "O endereço não informa qual criador deve ser exibido. Confira se copiou o link completo.", "globe");
    return;
  }
  try {
    const bio = await resolveBio(slug);
    if (!bio) {
      showError("Bio não encontrada", `Não encontramos uma Bio publicada para @${slug.replace(/^@/, "")}. O criador pode ter alterado o @ ou ainda não publicou.`, "search");
      return;
    }
    document.title = `${bio.displayName || bio.handle} (@${bio.handle}) · SubNess`;

    if (buttonId) {
      const btn = bio.buttons.find((b) => b.id === buttonId && b.kind === "page");
      if (!btn) {
        // botão não existe mais: volta para a Bio principal
        history.replaceState(null, "", bioPublicUrl(bio.handle));
        mountMain(bio);
        return;
      }
      mountDetail(bio, btn);
    } else {
      mountMain(bio);
    }
  } catch (err) {
    console.error("Bio pública:", err);
    showError("Não foi possível carregar", "Verifique sua conexão e tente atualizar a página.", "alert");
  }
}

function mountMain(bio) {
  app.innerHTML = renderBioMain(bio);
  hydrateIcons(app);
  document.body.classList.add("biopage-ready");
  initAmbient();
}

function mountDetail(bio, btn) {
  app.innerHTML = renderBioDetail(bio, btn);
  hydrateIcons(app);
  document.body.classList.add("biopage-ready");
  document.title = `${btn.title || "Conteúdo"} · ${bio.displayName || bio.handle} · SubNess`;
  initAmbient();
  initDetail(bio, btn);
}

/* ---------------- ações da página de detalhe ---------------- */
function initDetail(bio, btn) {
  const steps = $$(".bd-step");
  const total = steps.length;
  const progressEl = $("#bdProgress");
  const locked = $("#bdContinue");
  const reveal = $("#bdReveal");
  const destination = btn.destination || locked?.dataset.destination || "";
  const states = steps.map(() => ({ opened: false, done: false }));

  if (!total) {
    // sem ações: o botão já aponta direto para o destino
    return;
  }

  function updateProgress() {
    const done = states.filter((s) => s.done).length;
    if (progressEl) progressEl.textContent = `${done}/${total}`;
    if (done >= total) unlockDestination();
  }

  function unlockDestination() {
    if (locked) locked.hidden = true;
    if (reveal) {
      reveal.hidden = false;
      reveal.dataset.destination = destination;
      reveal.classList.remove("bd-reveal-pop");
      void reveal.offsetWidth;
      reveal.classList.add("bd-reveal-pop");
    }
  }

  steps.forEach((step, i) => {
    const go = step.querySelector("[data-step-go]");
    const timerEl = step.querySelector(".bs-timer");
    const url = step.dataset.url || "";
    const seconds = Math.min(30, Math.max(3, Number(step.dataset.seconds) || 4));

    if (!url && go) {
      // ação sem link válido não libera o destino
      go.disabled = true;
      go.title = "Link da ação indisponível";
    }

    go?.addEventListener("click", () => {
      if (!url || states[i].done) return;
      if (!states[i].opened) {
        states[i].opened = true;
        window.open(url, "_blank", "noopener,noreferrer");
        startCountdown();
      }
    });

    function startCountdown() {
      let left = seconds;
      step.style.setProperty("--secs", `${seconds}s`);
      step.classList.add("is-waiting");
      if (go) { go.disabled = true; go.innerHTML = `<span class="spin"></span> <span>Abrindo</span>`; }
      if (timerEl) timerEl.textContent = `${left}s`;
      const iv = setInterval(() => {
        left -= 1;
        if (left > 0) {
          if (timerEl) timerEl.textContent = `${left}s`;
          return;
        }
        clearInterval(iv);
        states[i].done = true;
        step.classList.remove("is-waiting");
        step.classList.add("is-done");
        if (timerEl) timerEl.textContent = "";
        if (go) {
          go.disabled = true;
          go.classList.add("done");
          go.innerHTML = `${icon("check", 14)} <span>Concluído</span>`;
        }
        updateProgress();
      }, 1000);
    }
  });

  reveal?.addEventListener("click", () => {
    const url = reveal.dataset.destination || "";
    if (!url) return;
    window.open(url, "_blank", "noopener,noreferrer");
  });

  updateProgress();
}

/* ---------------- ambiente ---------------- */
function initAmbient() {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduce) return;
  const card = $(".bio-card, .bd-card");
  if (!card) return;
  let raf = 0;
  card.addEventListener("pointermove", (e) => {
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      const r = card.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5;
      const y = (e.clientY - r.top) / r.height - 0.5;
      card.style.setProperty("--tilt-x", `${(-y * 2.4).toFixed(2)}deg`);
      card.style.setProperty("--tilt-y", `${(x * 2.4).toFixed(2)}deg`);
      card.style.setProperty("--spot-x", `${((e.clientX - r.left) / r.width * 100).toFixed(1)}%`);
      card.style.setProperty("--spot-y", `${((e.clientY - r.top) / r.height * 100).toFixed(1)}%`);
    });
  }, { passive: true });
  card.addEventListener("pointerleave", () => {
    card.style.setProperty("--tilt-x", "0deg");
    card.style.setProperty("--tilt-y", "0deg");
  });
}

function showError(title, message, ic = "alert") {
  document.title = `${title} · SubNess`;
  app.innerHTML = `
    <div class="bio-err">
      <div class="bio-err-card">
        <span class="be-ic">${icon(ic, 26)}</span>
        <h1>${escapeHtml(title)}</h1>
        <p>${escapeHtml(message)}</p>
        <a class="btn btn-primary" href="index.html">${icon("home", 16)} Ir para o SubNess</a>
      </div>
      <footer class="bio-foot"><span class="bf-brand">${icon("bolt", 12)} SubNess</span><span class="bf-copy">© 2026 SubNess</span></footer>
    </div>`;
}
