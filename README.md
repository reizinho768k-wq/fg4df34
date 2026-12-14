# SubNess

Plataforma de **content locker** em português: o criador monta um link bloqueado, escolhe as ações sociais que o visitante precisa cumprir e acompanha visitas, desbloqueios e o ranking semanal. Inclui painel do criador, editor em 6 etapas, página pública de desbloqueio, painel administrativo e a arena animada **“Batalha pelo topo”**.

> Projeto de demonstração. A autenticação e o controle de acesso são feitos no cliente, com Firebase Realtime Database em regras abertas. Leia a seção [Segurança](#segurança) antes de publicar.

---

## Páginas

| Arquivo | Função |
| --- | --- |
| `index.html` | Landing page, login, cadastro e pódio público do ranking. |
| `inicio.html` | Painel do criador: visão geral, links, ranking/arena, relatórios e perfil. |
| `etapa.html` | Editor de link em 6 etapas: Conteúdo, Ações, Templates, Estilo, Fundo e Revisar. |
| `index3.html?id=<linkId>` | Página pública de desbloqueio (gate de código, ações e revelação do destino). |
| `adm24.html` | Painel administrativo (rotas `#dashboard`, `#users`, `#links`, `#ranking`, `#activity`, `#settings`). |
| `firebase-rules.json` | Regras abertas do Realtime Database para demonstração. |

---

## Como funciona

### Criador

1. Cria uma conta em `index.html` (nome, e-mail e senha).
2. No editor (`etapa.html`), define título, destino, descrição e botão.
3. Escolhe entre **16 tipos de ação** (YouTube, Instagram, TikTok, Discord, Twitch, Spotify, X/Twitter, Telegram, Facebook, WhatsApp, Kick, visita a site etc.).
4. Aplica um template (YouTube Pro, Gamer Neon, Anime Night, Samurai Gold, Influencer) e personaliza cores, fundo, blur e efeitos.
5. Publica e recebe uma URL pública `index3.html?id=<linkId>`.

### Visitante

1. Abre a URL pública.
2. Se o link for **Protegido**, digita o código combinado.
3. Executa cada ação: o destino é aberto em nova aba e um contador de verificação precisa terminar.
4. Ao concluir tudo, o botão de desbloqueio é liberado e o destino é revelado.
5. Visitas e desbloqueios são contados no Firebase e alimentam o ranking.

### Modos de acesso

- **Link direto (`url`)** — exige apenas as ações (se houver).
- **Protegido (`protected`)** — exige código de acesso **e** as ações.
- **Anti-burla+ (`anti`)** — reforça a verificação por tempo de permanência e reabertura das ações.

O anti-burla é **client-side**: abre a ação em outra aba e exige que o visitante volte e cumpra o tempo mínimo. Não é uma proteção inviolável.

---

## Ranking e arena

- O ranking soma `views` e `unlocks` de `links/*/daily/{YYYY-MM-DD}` nos últimos **7 ou 30 dias**.
- O **Top 1** é sempre o criador com mais desbloqueios no período e entra na arena como personagem principal.
- O **Top 2** é o desafiante. Com menos de dois criadores reais, a arena usa um rival de demonstração.
- Pódio: Top 2 à esquerda, **Top 1 ao centro**, Top 3 à direita.
- A animação usa lutadores em CSS, HP, rounds, golpes críticos e efeitos sonoros via Web Audio API. O vencedor é sempre o Top 1, coerente com a classificação.
- A batalha se repete automaticamente **a cada 20 segundos**, com contagem regressiva visível e o botão **“Lutar agora”** para reiniciar na hora.
- Cada card do pódio tem um botão de montagem que abre um mini-player flutuante do YouTube, com a faixa correspondente à posição:
  - **Top 1:** `https://youtu.be/VqKRIkFPWQs`
  - **Top 2:** `https://youtu.be/Uc-GmFEi0Xo`
  - **Top 3:** `https://youtu.be/5To61iiTG8U`
- O mini-player toca com autoplay, mostra equalizador animado e pode ser fechado no botão **X** (ou trocado ao clicar em outra posição).

---

## Estrutura de arquivos

```
.
├── index.html                 # Landing + auth + pódio público
├── inicio.html                # Painel do criador
├── etapa.html                 # Editor de link
├── index3.html                # Página pública de desbloqueio
├── adm24.html                 # Painel administrativo
├── firebase-rules.json        # Regras abertas (demo)
├── README.md
└── assets/
    ├── css/
    │   ├── theme.css          # Tokens, base e componentes compartilhados
    │   ├── landing.css        # Landing e autenticação
    │   ├── app.css            # Painel do criador
    │   ├── etapa.css          # Editor
    │   ├── unlock.css         # Página pública
    │   ├── admin.css          # Painel administrativo
    │   └── arena.css          # Pódio e arena “Batalha pelo topo”
    ├── img/
    │   ├── favicon.svg
    │   └── fundo-1.jpg … fundo-6.jpg
    └── js/
        ├── firebase.js        # Config e exports do Firebase
        ├── auth.js            # Sessão, cadastro, login e admin padrão
        ├── ui.js              # Ícones, toasts, formatação e utilidades
        ├── actions.js         # Catálogo das 16 ações sociais
        ├── ranking.js         # Ranking, pódio e arena
        ├── landing.js         # Landing + auth + pódio público
        ├── inicio.js          # Painel do criador
        ├── etapa.js           # Editor de link
        ├── unlock.js          # Fluxo público de desbloqueio
        └── admin.js           # Painel administrativo
```

---

## Firebase

Projeto já configurado em `assets/js/firebase.js`:

```js
{
  apiKey: "AIzaSyA-fxEIyjozSPF-NDC_UwTraK5ZRc5GIB8",
  authDomain: "subness-75974.firebaseapp.com",
  databaseURL: "https://subness-75974-default-rtdb.firebaseio.com",
  projectId: "subness-75974",
  storageBucket: "subness-75974.firebasestorage.app",
  messagingSenderId: "102211193206",
  appId: "1:102211193206:web:18a50dfc15c9230f495257"
}
```

Para usar outro projeto, troque o objeto acima. O banco precisa estar em **Realtime Database**, não Firestore.

### Aplicar as regras (demo)

No Console do Firebase: **Realtime Database → Regras**, cole o conteúdo de `firebase-rules.json` e publique:

```json
{
  "rules": {
    ".read": true,
    ".write": true
  }
}
```

Ou, com a Firebase CLI:

```bash
firebase deploy --only database
```

> Essas regras liberam leitura e escrita para qualquer pessoa. Use apenas em demonstração/homologação.

---

## Deploy

O site é 100% estático (HTML + CSS + ES Modules + Firebase via CDN). Pode ser publicado em qualquer host estático.

### GitHub Pages

1. Envie os arquivos para um repositório (mantendo a pasta `assets/`).
2. Em **Settings → Pages**, selecione a branch e a pasta raiz.
3. Abra a URL publicada (ex.: `https://usuario.github.io/repositorio/`).

### Firebase Hosting

```bash
firebase init hosting
# public: . (raiz do projeto)
firebase deploy --only hosting
```

### Netlify / Vercel / Cloudflare Pages

- Build command: **vazio**
- Output/publish directory: **raiz do projeto** (`.`) ou a pasta que contém os HTMLs e `assets/`.

### Teste local

ES Modules não funcionam via `file://`. Sirva a pasta com qualquer servidor estático:

```bash
# Python
python -m http.server 8080

# Node
npx serve .
```

Depois abra `http://localhost:8080/index.html`.

---

## Acesso administrativo

Na primeira visita a `adm24.html`, se `config/admin` não existir, o painel cria automaticamente o administrador padrão:

| Campo | Valor |
| --- | --- |
| E-mail | `admin@subness.com` |
| Senha | `admin123` |

- O cartão **“Credenciais iniciais”** aparece enquanto `isDefault` for `true`.
- Depois do primeiro acesso, troque a senha em **Configurações**. A troca exige a senha atual.
- A sessão do admin fica em `sessionStorage` (`subness.admin`), isolada da sessão do criador (`localStorage → subness.session`).
- Ao alterar e-mail/senha, `isDefault` passa a `false` e o aviso de credenciais padrão desaparece.

### Ações do admin

- Ver criadores, links, visitas, desbloqueios e atividade recente (últimos 300 eventos).
- Bloquear/desbloquear contas (o criador é desconectado e redirecionado).
- Pausar/reativar links (a página pública mostra “Link temporariamente pausado”).
- Excluir usuários e links.
- Exportar usuários e links em CSV.
- Gerar backup completo em JSON.
- Alterar nome, e-mail e senha do administrador.
- Visualizar pódio, classificação e arena do ranking.

---

## Modelo de dados (Realtime Database)

```
users/
  {uid}/
    uid, name, email, emailKey, handle, bio, avatar
    salt, passHash, role, blocked, plan
    createdAt, lastLogin, updatedAt?
usersByEmail/
  {emailKey}: uid
links/
  {linkId}/
    title, destination, description, buttonLabel
    actions: [{ type, url, label, seconds }]
    mode: "url" | "protected" | "anti"
    security, accessHash
    template, background, customBackground, blur, overlay
    accent, accent2, effects, autoNewVideo
    active, views, unlocks
    ownerUid, ownerName, ownerHandle, ownerAvatar
    createdAt, updatedAt
    daily/
      {YYYY-MM-DD}/: { views, unlocks }
    events/? (não usado; eventos ficam no nó global)
events/
  {pushId}/
    type: "view" | "unlock"
    at, day, linkId, ownerUid, title
config/
  admin/
    email, name, salt, passHash, isDefault
    createdAt, updatedAt
```

- `emailKey` = e-mail minúsculo com tudo que não for `a-z0-9` trocado por `_`.
- `passHash` = SHA-256 de `salt:senha:subness-75974` (ver `assets/js/auth.js`).
- `accessHash` do link protegido usa o mesmo esquema de hash com salt próprio.
- `daily` é a base do ranking semanal/mensal.
- Eventos alimentam a aba **Atividade** do admin e o resumo do dashboard.
- `daily` é atualizado com `runTransaction`, evitando perda de contagem em acessos simultâneos.

---

## Segurança

Este projeto é uma **demonstração funcional**, não um sistema pronto para produção. Limitações conhecidas:

1. **Regras abertas** — qualquer pessoa com a URL do banco pode ler e escrever. Em produção, restrinja por usuário e valide no servidor.
2. **Sem Firebase Auth** — cadastro/login são implementados no cliente sobre o RTDB. Hashes e salts ajudam, mas não substituem autenticação de servidor.
3. **Sessão em `localStorage`/`sessionStorage`** — pode ser editada pelo usuário. O bloqueio de conta é verificado ao carregar o painel, não em cada requisição.
4. **Hash de senha visível** — com regras abertas, `passHash`, `salt` e `config/admin` são legíveis. Nunca reutilize senhas reais.
5. **Anti-burla client-side** — o tempo de permanência e a verificação das ações podem ser contornados por quem souber editar o navegador.
6. **Sem verificação de e-mail, recuperação de senha ou rate limiting.**
7. **Admin padrão** — troque `admin@subness.com` / `admin123` antes de qualquer uso público.

Para produção, considere: Firebase Auth (e-mail/senha ou provedores sociais), regras por `auth.uid`, Cloud Functions para validação e contadores, App Check, verificação de e-mail, recuperação de senha e um backend para as ações antifraude.

---

## Checklist de entrega

- [x] Landing, cadastro e login
- [x] Painel do criador com métricas e gráficos
- [x] Editor em 6 etapas com 16 ações e 5 templates
- [x] Modos link direto, protegido e anti-burla
- [x] Página pública de desbloqueio com gate de código
- [x] Ranking semanal/mensal com pódio e arena animada
- [x] Batalha automática a cada 20 s com contagem regressiva
- [x] Montagens do YouTube para Top 1, Top 2 e Top 3
- [x] Painel administrativo com usuários, links, atividade e configurações
- [x] Regras de demonstração e documentação
- [ ] Substituir autenticação client-side por Firebase Auth (produção)
- [ ] Fechar as regras do RTDB (produção)

---

## Limpeza antes de publicar

O banco usado nos testes pode conter dados de QA. Para entregar limpo:

1. Apague os nós `users`, `usersByEmail`, `links`, `events` e `config/admin` no Console do Firebase (ou via REST).
2. Acesse `adm24.html` uma vez para semear novamente o administrador padrão.
3. Entre com `admin@subness.com` / `admin123` e troque a senha em **Configurações**.

Para zerar apenas o administrador e manter os demais dados, remova somente `config/admin`.
