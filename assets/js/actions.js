// ============================================================
// SubNess — catálogo de ações sociais (compartilhado)
// ============================================================

export const ACTION_TYPES = [
  {
    type: "youtube_sub",
    label: "Inscrever no canal",
    short: "Inscrever",
    platform: "YouTube",
    icon: "youtube",
    color: "#ff2b3d",
    placeholder: "https://youtube.com/@seucanal?sub_confirmation=1",
    hint: "Use o link do canal. O parâmetro ?sub_confirmation=1 ajuda a confirmar a inscrição.",
    seconds: 4
  },
  {
    type: "youtube_like",
    label: "Curtir vídeo",
    short: "Curtir",
    platform: "YouTube",
    icon: "play",
    color: "#ff5b6d",
    placeholder: "https://youtube.com/watch?v=...",
    hint: "Cole o link do vídeo que o visitante deve curtir.",
    seconds: 4
  },
  {
    type: "youtube_watch",
    label: "Assistir vídeo",
    short: "Assistir",
    platform: "YouTube",
    icon: "youtube",
    color: "#ff2b3d",
    placeholder: "https://youtube.com/watch?v=...",
    hint: "Ideal para divulgar o vídeo principal ou um lançamento.",
    seconds: 6
  },
  {
    type: "youtube_comment",
    label: "Comentar no vídeo",
    short: "Comentar",
    platform: "YouTube",
    icon: "comment",
    color: "#ff8a5c",
    placeholder: "https://youtube.com/watch?v=...",
    hint: "O visitante abre o vídeo e deixa um comentário.",
    seconds: 5
  },
  {
    type: "instagram_follow",
    label: "Seguir no Instagram",
    short: "Seguir",
    platform: "Instagram",
    icon: "instagram",
    color: "#ff5c8a",
    placeholder: "https://instagram.com/seuperfil",
    hint: "Cole o link do seu perfil público do Instagram.",
    seconds: 4
  },
  {
    type: "instagram_like",
    label: "Curtir publicação",
    short: "Curtir",
    platform: "Instagram",
    icon: "heart",
    color: "#ff5c8a",
    placeholder: "https://instagram.com/p/...",
    hint: "Use o link de uma publicação específica.",
    seconds: 4
  },
  {
    type: "tiktok_follow",
    label: "Seguir no TikTok",
    short: "Seguir",
    platform: "TikTok",
    icon: "tiktok",
    color: "#e9f1ff",
    placeholder: "https://tiktok.com/@seuperfil",
    hint: "Cole o link do seu perfil do TikTok.",
    seconds: 4
  },
  {
    type: "tiktok_like",
    label: "Curtir vídeo no TikTok",
    short: "Curtir",
    platform: "TikTok",
    icon: "heart",
    color: "#e9f1ff",
    placeholder: "https://tiktok.com/@seuperfil/video/...",
    hint: "Cole o link do vídeo que deve receber o like.",
    seconds: 4
  },
  {
    type: "twitter_follow",
    label: "Seguir no X",
    short: "Seguir",
    platform: "X / Twitter",
    icon: "twitter",
    color: "#b46bff",
    placeholder: "https://x.com/seuperfil",
    hint: "Cole o link do seu perfil no X (Twitter).",
    seconds: 4
  },
  {
    type: "discord_join",
    label: "Entrar no Discord",
    short: "Entrar",
    platform: "Discord",
    icon: "discord",
    color: "#7c8cff",
    placeholder: "https://discord.gg/convite",
    hint: "Gere um convite permanente para o seu servidor.",
    seconds: 5
  },
  {
    type: "telegram_join",
    label: "Entrar no Telegram",
    short: "Entrar",
    platform: "Telegram",
    icon: "telegram",
    color: "#4cb6ff",
    placeholder: "https://t.me/seucanal",
    hint: "Cole o link do canal ou grupo do Telegram.",
    seconds: 4
  },
  {
    type: "twitch_follow",
    label: "Seguir na Twitch",
    short: "Seguir",
    platform: "Twitch",
    icon: "twitch",
    color: "#b46bff",
    placeholder: "https://twitch.tv/seucanal",
    hint: "Cole o link do seu canal na Twitch.",
    seconds: 4
  },
  {
    type: "kick_follow",
    label: "Seguir na Kick",
    short: "Seguir",
    platform: "Kick",
    icon: "kick",
    color: "#53fc18",
    placeholder: "https://kick.com/seucanal",
    hint: "Cole o link do seu canal na Kick.",
    seconds: 4
  },
  {
    type: "spotify_follow",
    label: "Seguir no Spotify",
    short: "Seguir",
    platform: "Spotify",
    icon: "spotify",
    color: "#1ed760",
    placeholder: "https://open.spotify.com/artist/...",
    hint: "Use o link do artista, playlist ou podcast.",
    seconds: 4
  },
  {
    type: "facebook_follow",
    label: "Seguir no Facebook",
    short: "Seguir",
    platform: "Facebook",
    icon: "facebook",
    color: "#4d94ff",
    placeholder: "https://facebook.com/suapagina",
    hint: "Cole o link da sua página ou perfil público.",
    seconds: 4
  },
  {
    type: "web_visit",
    label: "Visitar página",
    short: "Visitar",
    platform: "Site",
    icon: "globe",
    color: "#63e8bb",
    placeholder: "https://seusite.com",
    hint: "Qualquer página pública: loja, blog, portfólio ou landing page.",
    seconds: 4
  }
];

export const ACTION_MAP = Object.fromEntries(ACTION_TYPES.map((a) => [a.type, a]));

export function actionMeta(type) {
  return ACTION_MAP[type] || ACTION_MAP.web_visit;
}

export function actionLabel(type, override = "") {
  return String(override || "").trim() || actionMeta(type).label;
}

export function actionIcon(type) {
  return actionMeta(type).icon;
}

export function actionPlatform(type) {
  return actionMeta(type).platform;
}

export function actionSeconds(action) {
  const n = Number(action?.seconds);
  return Number.isFinite(n) ? Math.min(30, Math.max(3, n)) : actionMeta(action?.type).seconds;
}

export function normalizeAction(raw = {}) {
  const meta = actionMeta(raw.type);
  return {
    type: meta.type,
    url: String(raw.url || "").trim(),
    label: String(raw.label || "").trim(),
    seconds: actionSeconds({ type: meta.type, seconds: raw.seconds })
  };
}

export function normalizeActions(list = []) {
  if (!Array.isArray(list)) return [];
  return list.filter((a) => a && ACTION_MAP[a.type]).map(normalizeAction);
}
