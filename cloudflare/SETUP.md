# Cloudflare no SubNess (`subness.shop`) — passo a passo

A Cloudflare entra **na frente do GitHub Pages** como DNS + proxy reverso + CDN. Com ela você ganha:

- **HTTPS forte** (TLS 1.2+, HSTS, redirecionamento automático HTTP → HTTPS);
- **Proteção DDoS** e CDN global (o site carrega mais rápido);
- **WAF** (firewall de aplicação) com regras gerenciadas contra SQLi, XSS, scanners e bots;
- **Bot Fight Mode** e **rate limiting** (ex.: limitar tentativas em `adm24.html`);
- **Cabeçalhos de segurança** extras (HSTS, X-Frame-Options, nosniff, Referrer-Policy etc.);
- **Cache** inteligente para CSS, imagens e JS.

> **Importante e honesto:** a Cloudflare protege o **site** (HTML, CSS, JS, imagens). O banco do SubNess é o **Firebase Realtime Database** (`subness-75974-default-rtdb.firebaseio.com`), que é acessado direto pelo navegador e **não passa pela Cloudflare**. Para proteger o banco de verdade, use regras do Firebase e, de preferência, Firebase App Check. A Cloudflare ajuda muito, mas não substitui isso.

---

## 1. Adicionar o domínio

1. Crie uma conta em [dash.cloudflare.com](https://dash.cloudflare.com) (o plano **Free** já cobre tudo deste guia).
2. Clique em **Add a domain** e digite `subness.shop`.
3. Escolha o plano **Free**.
4. A Cloudflare vai mostrar **dois nameservers** (ex.: `ada.ns.cloudflare.com` e `bob.ns.cloudflare.com`).
5. No painel do seu registrador (ex.: Registro.br), troque os nameservers atuais pelos da Cloudflare. Aguarde a propagação (de minutos a algumas horas).

## 2. Configurar o DNS (apontando para o GitHub Pages)

O arquivo `CNAME` do repositório já contém `subness.shop`. No DNS da Cloudflare, crie/ajuste:

| Tipo | Nome | Conteúdo | Proxy |
| --- | --- | --- | --- |
| `A` | `@` | `185.199.108.153` | **Proxied** (nuvem laranja) |
| `A` | `@` | `185.199.109.153` | **Proxied** |
| `A` | `@` | `185.199.110.153` | **Proxied** |
| `A` | `@` | `185.199.111.153` | **Proxied** |
| `CNAME` | `www` | `SEU-USUARIO.github.io` | **Proxied** |

- Se já existirem registros `A`/`AAAA` antigos do GitHub Pages, remova os duplicados.
- No GitHub: **Settings → Pages → Custom domain** deve estar `subness.shop` com **Enforce HTTPS** ligado.
- **Primeira vez emitindo o certificado do GitHub:** se o GitHub reclamar que não conseguiu emitir o certificado, coloque os registros como **DNS only** (nuvem cinza) por alguns minutos até o certificado sair; depois volte para **Proxied**.

## 3. SSL/TLS

Em **SSL/TLS**:

- **Overview → Configure:** modo **Full (strict)**.
- **Edge Certificates:**
  - **Always Use HTTPS:** ligado
  - **Automatic HTTPS Rewrites:** ligado
  - **Minimum TLS Version:** TLS 1.2
  - **HTTP Strict Transport Security (HSTS):** ligado, `max-age` 6 meses (31536000), `Include subdomains` ligado, `Preload` opcional (só ligue se tiver certeza de que todos os subdomínios usam HTTPS).
  - **Opportunistic Encryption** e **TLS 1.3:** ligados.

## 4. Velocidade (Speed)

Em **Speed → Optimization**:

- **Brotli:** ligado
- **Early Hints:** ligado (opcional)
- **HTTP/3 (with QUIC):** ligado
- **Rocket Loader:** **desligado** (ele pode quebrar módulos ES e o carregamento do Firebase)
- **Auto Minify:** pode deixar desligado; os arquivos já são minificados o suficiente e o JS usa ES Modules.

## 5. Segurança (WAF, bots e rate limiting)

Em **Security**:

- **Bots → Bot Fight Mode:** ligado.
- **Bots → AI Labyrinth / AI Scrapers and Crawlers:** bloqueie crawlers de IA se quiser (opcional).
- **Settings:** Security Level **Medium**; Browser Integrity Check **ligado**; Hotlink Protection **ligado** (não afeta o Firebase).
- **WAF → Managed rules:** ative **Cloudflare Managed Ruleset** e **Cloudflare OWASP Core Ruleset** (paranoia padrão 1; pode subir depois se não houver falsos positivos).
- **WAF → Custom rules:** crie uma regra para desafio em áreas administrativas:

  - Nome: `Desafio painel admin`
  - Expressão: `(http.request.uri.path eq "/adm24.html")`
  - Ação: **Managed Challenge** (ou **Interactive Challenge**)

  Isso pede verificação de navegador antes de abrir o painel admin e reduz tentativas automatizadas de força bruta.

  Outra regra útil (bloqueio de scanners):

  - Expressão: `(http.request.uri.path contains "/wp-admin" or http.request.uri.path contains "/.env" or http.request.uri.path contains "/.git" or http.request.uri.path contains "/xmlrpc.php")`
  - Ação: **Block**

- **Security → WAF → Rate limiting rules** (a Cloudflare Free permite algumas regras):

  - Nome: `Limite adm24`
  - Expressão: `(http.request.uri.path eq "/adm24.html")`
  - Limite: **20 requisições por 1 minuto por IP**
  - Ação: **Block** por 1 minuto (ou Managed Challenge)

  - Nome: `Limite geral`
  - Expressão: `(http.request.method in {"POST" "PUT"})` — o site é estático, então não há POST legítimo no domínio
  - Ação: **Block** (opcional, mas elimina formulários automáticos)

> O login de verdade acontece no Firebase. Para proteger tentativas de login/abuso do banco, use as regras do Firebase Realtime Database e o **Firebase App Check**.

## 6. Cabeçalhos de segurança (quando o host é GitHub Pages)

O GitHub Pages **ignora o arquivo `_headers`**. Com a Cloudflare na frente, adicione os mesmos cabeçalhos em:

**Rules → Transform Rules → Modify Response Header → Create rule**

- Nome: `Cabeçalhos de segurança SubNess`
- Quando: **All incoming requests**
- Tipo: **Static** (definir cabeçalhos fixos) e adicione um por um:

| Header name | Value |
| --- | --- |
| `X-Content-Type-Options` | `nosniff` |
| `X-Frame-Options` | `SAMEORIGIN` |
| `Referrer-Policy` | `strict-origin-when-cross-origin` |
| `Permissions-Policy` | `camera=(), microphone=(), geolocation=(), payment=(), usb=()` |
| `Cross-Origin-Opener-Policy` | `same-origin-allow-popups` |

> O HSTS é configurado em **SSL/TLS → Edge Certificates** (passo 3) — não duplique aqui.

### Content-Security-Policy (opcional, avançado)

Só ative CSP depois de testar tudo (login, arena 3D, anúncios, chat e Bio Link). O site usa Firebase via CDN `www.gstatic.com`, Google Fonts, `api.github.com`? não, e permite scripts de anúncios configurados em `assets/js/ads.js`. Um ponto de partida permissivo:

```
default-src 'self'; script-src 'self' 'unsafe-inline' https://www.gstatic.com https://www.googletagmanager.com https:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: blob: https:; connect-src 'self' https://subness-75974-default-rtdb.firebaseio.com wss://subness-75974-default-rtdb.firebaseio.com https://identitytoolkit.googleapis.com https://fonts.googleapis.com https://fonts.gstatic.com https:; frame-src https:; worker-src 'self' blob:; upgrade-insecure-requests
```

Se preferir testar sem risco, publique primeiro com o cabeçalho `Content-Security-Policy-Report-Only` (mesmo valor) e acompanhe o relatório no navegador.

## 7. Cache

Em **Caching → Configuration**:

- **Caching Level:** Standard
- **Browser Cache TTL:** 4 horas (respeita o `Cache-Control` do GitHub Pages)
- **Always Online:** ligado (opcional)

Em **Caching → Cache Rules**, crie:

1. **Bypass cache — HTML e JS do app**
   - Expressão: `(http.request.uri.path contains ".html") or (http.request.uri.path contains "/assets/js/")`
   - Ação: **Bypass cache**
   - Motivo: o HTML não deve ficar preso em cache após um deploy e os módulos JS precisam bater com o HTML novo (evita erro de importação após atualizar o site).

2. **Cache de imagens e CSS** (opcional)
   - Expressão: `(http.request.uri.path contains "/assets/img/") or (http.request.uri.path contains "/assets/css/")`
   - Ação: **Eligible for cache** — Edge TTL 10 minutos, Browser TTL 4 horas.
   - Se quiser que CSS também atualize na hora após deploy, inclua `/assets/css/` na regra de bypass acima.

> Se um dia publicar o SubNess no **Cloudflare Pages** em vez do GitHub Pages, o arquivo `_headers` da raiz é aplicado automaticamente e você não precisa das regras do passo 6.

## 8. Testar a configuração

```bash
# Deve responder 200 com os cabeçalhos de segurança
curl -I https://subness.shop

# Ver qual PoP da Cloudflare atendeu
curl https://subness.shop/cdn-cgi/trace

# Confirmar que o HTTP redireciona para HTTPS
curl -I http://subness.shop
```

- Verifique `server: cloudflare` e `cf-ray` na resposta.
- Rode o teste em [www.ssllabs.com/ssltest](https://www.ssllabs.com/ssltest/) e mire em **A/A+**.
- Abra `https://subness.shop`, faça login, crie um link de teste, abra `bio.html?u=SEU_HANDLE`, use o chat de suporte e o painel `adm24.html` para garantir que WAF/bots não bloquearam nada.

## 9. Depois de ativar — checklist rápido

- [ ] Nameservers da Cloudflare ativos no registrador
- [ ] Registros `A`/`CNAME` do GitHub Pages como **Proxied**
- [ ] GitHub Pages com domínio `subness.shop` e **Enforce HTTPS**
- [ ] SSL/TLS em **Full (strict)**
- [ ] Always Use HTTPS + HSTS ligados
- [ ] Rocket Loader desligado
- [ ] Bot Fight Mode + WAF Managed Rules ligados
- [ ] Regra de desafio em `/adm24.html` e rate limit ativos
- [ ] Cabeçalhos de segurança adicionados nas Transform Rules
- [ ] Bypass de cache para `.html` e `/assets/js/`
- [ ] Admin padrão `admin@subness.com` / `admin123` trocado
- [ ] Regras do Firebase revistas (e App Check se possível)

## 10. Solução de problemas comuns

| Sintoma | Causa provável | Correção |
| --- | --- | --- |
| Erro 522/521 na Cloudflare | GitHub Pages fora do ar ou DNS errado | Confira os `A` records do GitHub Pages e o `CNAME` |
| “Too many redirects” | SSL mode em Flexible | Mude para **Full (strict)** |
| CSS/JS desatualizado após deploy | Cache da Cloudflare | Confira a regra de Bypass para `.html` e `/assets/js/` e limpe o cache em **Caching → Configuration → Purge Everything** |
| Chat/Bio não carregam | Bloqueio de WAF/bot ou CSP muito rígida | Desative a CSP ou ajuste `connect-src`; verifique o console do navegador |
| Upload de imagens ou fontes bloqueado | Hotlink Protection ou CSP | Ajuste as regras em **Scrape Shield** / CSP |
| GitHub não emite certificado | Proxy ligado durante a emissão | Use DNS only temporariamente e volte para Proxied |
| `adm24.html` pede desafio toda hora | Regra de Managed Challenge | Normal — é proposital; reduza para “Skip” para seu IP em **Security → WAF → Custom rules** se precisar |
