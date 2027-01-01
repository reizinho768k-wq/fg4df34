// ============================================================
// SubNess — anúncios (monetização)
// ------------------------------------------------------------
// Como usar:
//   1) Crie uma conta em uma rede de anúncios (Adsterra, Monetag,
//      PropellerAds, HilltopAds, Google AdSense...).
//   2) No painel da rede, copie o código/ID do anúncio.
//   3) Cole abaixo em ADS e publique o site.
//
// Enquanto nada estiver configurado, nenhum espaço de anúncio
// aparece para os visitantes (o layout continua limpo).
// ============================================================

export const ADS = {
  enabled: true,

  // "adsense" = Google AdSense | "custom" = qualquer outra rede (HTML/JS)
  provider: "custom",

  // ----- Google AdSense -----
  adsenseClient: "", // ex.: "ca-pub-1234567890123456"
  slots: {
    top: "",    // data-ad-slot do anúncio de topo
    bottom: "", // data-ad-slot do anúncio de baixo
    unlock: ""  // data-ad-slot extra (opcional)
  },

  // ----- Outras redes (Adsterra, Monetag, PropellerAds, HilltopAds...) -----
  // Cole o código HTML/JS exatamente como a rede forneceu.
  customHtml: {
    top: "",
    bottom: "",
    unlock: ""
  },

  // Script global (Social Bar, Pop-under, Push...). Aceita a tag <script> completa ou só a URL.
  globalScript: ""
};

const LABELS = { top: "Publicidade", bottom: "Publicidade", unlock: "Publicidade" };
const PLACEHOLDER_NAMES = { top: "topo", bottom: "rodapé", unlock: "extra" };

function customSlots() {
  return ["top", "bottom", "unlock"].filter((k) => String(ADS.customHtml?.[k] || "").trim());
}

function adsenseSlots() {
  return ["top", "bottom", "unlock"].filter((k) => String(ADS.slots?.[k] || "").trim());
}

export function adsConfigured() {
  if (!ADS.enabled) return false;
  return ADS.provider === "adsense"
    ? Boolean(ADS.adsenseClient) && adsenseSlots().length > 0
    : customSlots().length > 0;
}

function runScripts(scope) {
  scope.querySelectorAll("script").forEach((old) => {
    const s = document.createElement("script");
    for (const attr of old.attributes) s.setAttribute(attr.name, attr.value);
    s.text = old.textContent;
    old.replaceWith(s);
  });
}

function injectHtml(container, html) {
  container.innerHTML = html;
  runScripts(container);
}

let adsenseLoaded = false;
function loadAdsense(client) {
  if (adsenseLoaded) return;
  adsenseLoaded = true;
  const s = document.createElement("script");
  s.async = true;
  s.crossOrigin = "anonymous";
  s.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(client)}`;
  document.head.appendChild(s);
}

function renderAdsense(container, client, slotId) {
  const ins = document.createElement("ins");
  ins.className = "adsbygoogle";
  ins.style.display = "block";
  ins.style.width = "100%";
  ins.setAttribute("data-ad-client", client);
  ins.setAttribute("data-ad-slot", slotId);
  ins.setAttribute("data-ad-format", "auto");
  ins.setAttribute("data-full-width-responsive", "true");
  container.appendChild(ins);
  try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch { /* noop */ }
}

// Monta os espaços marcados com data-ad-slot.
export function mountAds({ preview = false } = {}) {
  const slots = document.querySelectorAll("[data-ad-slot]");
  if (!slots.length) return;

  slots.forEach((el) => {
    if (el.dataset.adMounted === "1") return;
    const name = el.dataset.adSlot || "top";
    el.innerHTML = "";
    el.classList.remove("has-ad", "is-placeholder");

    if (preview) {
      el.dataset.adMounted = "1";
      el.classList.add("has-ad", "is-placeholder");
      el.innerHTML = `
        <span class="ad-label">Publicidade</span>
        <div class="ad-frame ad-placeholder">
          <b>Espaço de anúncio (${PLACEHOLDER_NAMES[name] || name})</b>
          <span>Configure em <code>assets/js/ads.js</code>. Não aparece no modo prévia.</span>
        </div>`;
      return;
    }

    if (!adsConfigured()) return;

    if (ADS.provider === "adsense") {
      const slotId = String(ADS.slots?.[name] || "").trim();
      if (!ADS.adsenseClient || !slotId) return;
      el.dataset.adMounted = "1";
      el.classList.add("has-ad");
      el.innerHTML = `<span class="ad-label">${LABELS[name] || "Publicidade"}</span><div class="ad-frame"></div>`;
      loadAdsense(ADS.adsenseClient);
      renderAdsense(el.querySelector(".ad-frame"), ADS.adsenseClient, slotId);
      return;
    }

    const html = String(ADS.customHtml?.[name] || "").trim();
    if (!html) return;
    el.dataset.adMounted = "1";
    el.classList.add("has-ad");
    el.innerHTML = `<span class="ad-label">${LABELS[name] || "Publicidade"}</span><div class="ad-frame"></div>`;
    injectHtml(el.querySelector(".ad-frame"), html);
  });
}

// Injeta o script global (Social Bar / Pop-under / Push) uma única vez.
export function injectGlobalAds({ preview = false } = {}) {
  if (preview || !ADS.enabled) return;
  const raw = String(ADS.globalScript || "").trim();
  if (!raw || document.querySelector("[data-subness-global-ad]")) return;

  if (/^(https?:)?\/\//i.test(raw)) {
    const s = document.createElement("script");
    s.async = true;
    s.dataset.subnessGlobalAd = "1";
    s.src = raw.startsWith("//") ? `https:${raw}` : raw;
    document.head.appendChild(s);
    return;
  }

  const holder = document.createElement("div");
  holder.dataset.subnessGlobalAd = "1";
  holder.style.display = "none";
  holder.innerHTML = raw;
  document.body.appendChild(holder);
  runScripts(holder);
}
