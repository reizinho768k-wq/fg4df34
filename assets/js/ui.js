/* ============================================================
   SubNess — ícones, utilidades e UI compartilhada
   ============================================================ */

const I = {
  bolt: '<path d="M13 2 4.2 13.2h6.1L10 22l8.8-11.2h-6.1L13 2Z"/>',
  flame: '<path d="M12 22c4.2 0 7-2.9 7-6.7 0-3.2-1.9-5.4-3.5-7.3C14 6.4 13 4.4 13 2c-3.1 2-4.5 4.9-4.5 7.2 0 1.2.2 2.1.4 2.7-1-.4-2.1-1.4-2.8-2.6-1 1.7-1.6 3.5-1.6 5.5C4.5 19 7.8 22 12 22Z"/>',
  sparkles: '<path d="M12 3.5 13.6 8l4.4 1.6-4.4 1.6L12 15.7l-1.6-4.5L6 9.6 10.4 8 12 3.5Z"/><path d="M19 14.5 19.8 17l2.5.8-2.5.8L19 21l-.8-2.4-2.5-.8 2.5-.8.8-2.5Z"/><path d="M5 3.5 5.6 5.4 7.5 6l-1.9.6L5 8.5l-.6-1.9L2.5 6l1.9-.6L5 3.5Z"/>',
  shield: '<path d="M12 3 20 6v6c0 5-3.4 8.3-8 9-4.6-.7-8-4-8-9V6l8-3Z"/><path d="m8.8 12 2.1 2.1 4.4-4.4"/>',
  shieldCheck: '<path d="M12 3 20 6v6c0 5-3.4 8.3-8 9-4.6-.7-8-4-8-9V6l8-3Z"/><path d="m8.5 12 2.4 2.4 4.6-4.8"/>',
  chart: '<path d="M4 20V11M10 20V4M16 20v-6M21 20H3"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.1 0l2-2a5 5 0 0 0-7-7l-1.1 1.1"/><path d="M14 11a5 5 0 0 0-7.1 0l-2 2a5 5 0 0 0 7 7l1.1-1.1"/>',
  link2: '<path d="M9 15 15 9"/><path d="M11 6.5 12.5 5a4.2 4.2 0 0 1 6 6L17 12.5"/><path d="M13 17.5 11.5 19a4.2 4.2 0 0 1-6-6L7 11.5"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/>',
  user: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  trophy: '<path d="M8 21h8M12 17v4"/><path d="M7 4h10v5a5 5 0 0 1-10 0V4Z"/><path d="M7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3"/>',
  crown: '<path d="m3 7 4 4 5-6 5 6 4-4-2 12H5L3 7Z"/><path d="M5 19h14"/>',
  medal: '<circle cx="12" cy="14" r="5"/><path d="m8 3 2.5 5M16 3l-2.5 5M12 12v4"/><path d="m10.7 13.6 1.3.8 1.3-.8"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
  eyeOff: '<path d="M10.6 5.2A11 11 0 0 1 12 5c6.5 0 10 7 10 7a18 18 0 0 1-3 4.2M6.6 6.6A18.6 18.6 0 0 0 2 12s3.5 7 10 7a10.7 10.7 0 0 0 5.4-1.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2M2 2l20 20"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m4 7 8 6 8-6"/>',
  lock: '<rect x="4" y="10" width="16" height="11" rx="2.5"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"/>',
  unlock: '<rect x="4" y="10" width="16" height="11" rx="2.5"/><path d="M8 10V7a4 4 0 0 1 7.5-2M12 14v3"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="m11 12 9-9M15 8l3 3M18 5l2 2"/>',
  arrowRight: '<path d="M4 12h16M14 6l6 6-6 6"/>',
  arrowLeft: '<path d="M20 12H4M10 6l-6 6 6 6"/>',
  arrowUpRight: '<path d="M7 17 17 7M8 7h9v9"/>',
  chevronLeft: '<path d="m15 18-6-6 6-6"/>',
  chevronRight: '<path d="m9 18 6-6-6-6"/>',
  chevronDown: '<path d="m6 9 6 6 6-6"/>',
  check: '<path d="m4 12 5 5L20 6"/>',
  checkCircle: '<circle cx="12" cy="12" r="9"/><path d="m8 12 2.7 2.7L16 9.4"/>',
  xCircle: '<circle cx="12" cy="12" r="9"/><path d="m9 9 6 6M15 9l-6 6"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 10v6M14 10v6"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5Z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  external: '<path d="M15 3h6v6M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a15 15 0 0 1 0 18M12 3a15 15 0 0 0 0 18"/>',
  play: '<path d="m8 5 11 7-11 7V5Z"/>',
  heart: '<path d="M20.8 5.6a5.4 5.4 0 0 0-7.7 0L12 6.7l-1.1-1.1a5.4 5.4 0 0 0-7.7 7.7L12 22l8.8-8.7a5.4 5.4 0 0 0 0-7.7Z"/>',
  comment: '<path d="M21 12a8.5 8.5 0 0 1-12.4 7.6L3 21l1.4-5.6A8.5 8.5 0 1 1 21 12Z"/>',
  download: '<path d="M12 3v12M7 11l5 5 5-5M4 21h16"/>',
  share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 10.6 6.8-4.2M8.6 13.4l6.8 4.2"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.2 2"/>',
  star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1-4.4-4.3 6.1-.9L12 3Z"/>',
  upload: '<path d="M12 16V4M7 9l5-5 5 5M4 21h16"/>',
  alert: '<path d="M10.3 4.2 2.5 18a2 2 0 0 0 1.7 3h15.6a2 2 0 0 0 1.7-3L13.7 4.2a2 2 0 0 0-3.4 0Z"/><path d="M12 9v4M12 17h.01"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  menu: '<path d="M3 6h18M3 12h18M3 18h18"/>',
  close: '<path d="M18 6 6 18M6 6l12 12"/>',
  home: '<path d="m3 10 9-7 9 7v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V10Z"/><path d="M9 22V12h6v10"/>',
  layout: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M3 9h18M9 21V9"/>',
  palette: '<path d="M12 3a9 9 0 1 0 0 18c1.4 0 2.2-.9 2.2-2 0-1.5-1.2-1.8-1.2-3 0-1.1.9-2 2-2h2a4 4 0 0 0 4-4c0-3.9-4-7-9-7Z"/><circle cx="7.5" cy="10.5" r="1"/><circle cx="10.5" cy="7" r="1"/><circle cx="15" cy="7.5" r="1"/><circle cx="17.5" cy="11" r="1"/>',
  image: '<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/>',
  layers: '<path d="m12 2 10 5.5L12 13 2 7.5 12 2Z"/><path d="m2 12.5 10 5.5 10-5.5M2 17.5l10 5.5 10-5.5"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.6 1.6 0 0 0-1-1.5 1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.6 1.6 0 0 0 1.5-1 1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3H9a1.6 1.6 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8V9a1.6 1.6 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1Z"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
  gift: '<rect x="3" y="8" width="18" height="13" rx="2"/><path d="M12 8v13M3 12h18"/><path d="M12 8H7.5a2.5 2.5 0 1 1 0-5C11 3 12 8 12 8ZM12 8h4.5a2.5 2.5 0 1 0 0-5C13 3 12 8 12 8Z"/>',
  refresh: '<path d="M20 11a8 8 0 1 0-2.3 6.7M20 4v7h-7"/>',
  file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-6Z"/><path d="M14 2v6h6M8 13h8M8 17h5"/>',
  save: '<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2Z"/><path d="M17 21v-8H7v8M7 3v5h8"/>',
  camera: '<path d="M20 7h-3l-2-3H9L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2Z"/><circle cx="12" cy="13" r="3.5"/>',
  database: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v7c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12v7c0 1.7 3.6 3 8 3s8-1.3 8-3v-7"/>',
  activity: '<path d="M22 12h-4l-3 8L9 4l-3 8H2"/>',
  ban: '<circle cx="12" cy="12" r="9"/><path d="m5.6 5.6 12.8 12.8"/>',
  wallet: '<path d="M20 7V5a2 2 0 0 0-2-2H5a3 3 0 0 0 0 6h16v10a2 2 0 0 1-2 2H5a3 3 0 0 1-3-3V6"/><path d="M16 13h2"/>',
  wand: '<path d="m15 4 5 5L9 20H4v-5L15 4Z"/><path d="M13 6l5 5M6 3v3M4.5 4.5h3M18 15v3M16.5 16.5h3"/>',
  monitor: '<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/>',
  smartphone: '<rect x="6" y="2" width="12" height="20" rx="3"/><path d="M11 18h2"/>',
  mousePointer: '<path d="m3 3 7.5 18 2.4-7.1L20 11.5 3 3Z"/>',
  music: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
  volume: '<path d="M11 5 6 9H3v6h3l5 4V5Z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/>',
  volumeX: '<path d="M11 5 6 9H3v6h3l5 4V5Z"/><path d="m16 9 5 6M21 9l-5 6"/>',
  swords: '<path d="m14.5 3.5 6 6M17.5 3.5h3v3M9.5 14.5l-6 6M3.5 17.5v3h3M3.5 3.5l17 17"/><path d="m14 10 4 4M10 14l-4 4"/>',
  gamepad: '<path d="M7 7h10a5 5 0 0 1 4.7 6.7l-1 3.2a2 2 0 0 1-3.3.9L15 15H9l-2.4 2.8a2 2 0 0 1-3.3-.9l-1-3.2A5 5 0 0 1 7 7Z"/><path d="M8 10v4M6 12h4M16 11h.01M18 13h.01"/>',
  pause: '<path d="M8 5v14M16 5v14"/>',
  skipForward: '<path d="m5 4 10 8-10 8V4ZM19 5v14"/>',
  zap: '<path d="M13 2 4.2 13.2h6.1L10 22l8.8-11.2h-6.1L13 2Z"/>',
  twitch: '<path d="M4 3h16v11l-4 4h-4l-3 3H6v-3H4V3Z"/><path d="M10 8v5M15 8v5"/>',
  spotify: '<circle cx="12" cy="12" r="9"/><path d="M7.5 9.5c3-.8 6.3-.4 8.8 1.1M8 12.5c2.4-.6 5-.3 7 .9M8.5 15.5c1.8-.5 3.8-.2 5.3.7"/>',
  facebook: '<path d="M14 9h3V5.5h-3c-2.7 0-4.8 2.1-4.8 4.8V13H6v4h3.2v5h4v-5h3l.8-4h-3.8v-2.2c0-.5.3-.8.8-.8Z"/>',
  whatsapp: '<path d="M12 2a10 10 0 0 0-8.5 15.2L2 22l4.9-1.4A10 10 0 1 0 12 2Z"/><path d="M8.5 7.5c-.3 0-.7.1-1 .4-.3.3-.9.9-.9 2.1s.9 2.4 1 2.6c.1.2 1.7 2.8 4.3 3.8 2.1.8 2.6.7 3.1.6.5 0 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.3-.1-.6-.3l-1.9-.9c-.3-.1-.5-.1-.7.2l-.8 1c-.1.2-.3.2-.6.1-.3-.1-1.1-.4-2-1.3-.7-.7-1.2-1.5-1.3-1.7-.1-.2 0-.4.1-.5l.4-.5.3-.5v-.5c0-.1-.8-1.9-1-2.6-.1-.4-.3-.4-.5-.4h-.4Z"/>',
  // marcas
  youtube: '<path d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.6 12 3.6 12 3.6s-7.5 0-9.4.5A3 3 0 0 0 .5 6.2 31.3 31.3 0 0 0 0 12a31.3 31.3 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 0 0 0 2.1-2.1A31.3 31.3 0 0 0 24 12a31.3 31.3 0 0 0-.5-5.8ZM9.6 15.6V8.4L15.9 12l-6.3 3.6Z"/>',
  instagram: '<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.2" cy="6.8" r="1"/>',
  tiktok: '<path d="M16.6 5.8a5.3 5.3 0 0 0 3.4 3.4v3.2a8.5 8.5 0 0 1-4.3-1.4v5.8a5.9 5.9 0 1 1-5.9-5.9c.3 0 .6 0 .9.1v3.3a2.6 2.6 0 1 0 1.8 2.5V2h3.2c.1 1.4.4 2.7.9 3.8Z"/>',
  discord: '<path d="M20.3 4.4A19.8 19.8 0 0 0 15.4 3l-.6 1.2a18.2 18.2 0 0 0-5.6 0L8.6 3a19.8 19.8 0 0 0-4.9 1.4C.7 8.9-.3 13.3.2 17.6a19.9 19.9 0 0 0 6 3l1.3-2.1c-.7-.3-1.4-.6-2-1l.5-.4a14.2 14.2 0 0 0 12 0l.5.4c-.7.4-1.3.8-2 1l1.3 2.1a19.9 19.9 0 0 0 6-3c.6-5-1-9.3-3.5-13.2ZM8.1 14.9c-1.2 0-2.1-1.1-2.1-2.4s.9-2.4 2.1-2.4 2.2 1.1 2.2 2.4-1 2.4-2.2 2.4Zm7.8 0c-1.2 0-2.1-1.1-2.1-2.4s.9-2.4 2.1-2.4 2.2 1.1 2.2 2.4-1 2.4-2.2 2.4Z"/>',
  twitter: '<path d="M18.9 2H22l-6.8 7.8L23 22h-6.3l-4.9-6.4L6.2 22H3l7.3-8.4L2 2h6.5l4.4 5.9L18.9 2Zm-1.1 17.9h1.7L7.6 3.9H5.8l12 16Z"/>',
  telegram: '<path d="M21.9 3.3 2.7 10.7c-1.1.4-1.1 1.1-.2 1.4l4.9 1.5 1.9 5.8c.2.6.4.8 1 .8.5 0 .7-.2 1-.5l2.4-2.3 4.9 3.6c.9.5 1.6.2 1.8-.8l3.3-15.4c.3-1.3-.5-1.9-1.8-1.5ZM8.9 13.4l10.6-6.7c.5-.3 1-.1.6.2l-9 8.1-.4 3.5-1.8-5.1Z"/>',
  kick: '<path d="M3 3h5v6h3V3h5v6l-3 3 3 3v6h-5v-6h-3v6H3V3Z"/>',
  // novas plataformas / utilidades
  seal: '<path d="m12 2 2.4 1.8 3-.1 1 2.8 2.6 1.5-.8 2.9 1.2 2.7-2.2 2-.3 3-3 .7-1.9 2.3L12 20.9l-2.9.5-1.9-2.3-3-.7-.3-3-2.2-2 1.2-2.7-.8-2.9 2.6-1.5 1-2.8 3 .1L12 2Z"/><path d="m8.6 12 2.3 2.3 4.4-4.6" stroke="#070b0e" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
  roblox: '<path d="M5.2 2.5 21.5 6.8l-2.7 14.7L2.5 17.2 5.2 2.5Zm4.9 7.2-.8 3.8 3.8.8.8-3.8-3.8-.8Z"/>',
  onlyfans: '<circle cx="12" cy="12" r="9.2"/><path d="M15.3 8.1c-2.3-.6-4.1.6-4.6 2.6-.5 2 .6 3.5 2.3 3.5 1.5 0 2.4-1.1 2.4-2.2 0-1.1-.8-1.8-1.8-1.8-.8 0-1.4.4-1.7 1" fill="none" stroke="#070b0e" stroke-width="1.9" stroke-linecap="round"/>',
  snapchat: '<path d="M12 2.6c3 0 5.1 2.1 5.1 5.2 0 .7-.1 1.4-.1 1.9.4.2.9.1 1.4-.2.7-.4 1.5.5.8 1.2-.5.5-1.4.9-2.1 1.2.8 2.3 2.5 4.1 4.6 4.5.5.1.6.8.1 1.1-.8.5-1.8.7-2.7.8-.2.1-.3.6-.5 1-.2.5-.8.6-1.3.3-.7-.3-1.5-.6-2.6-.6-1.6 0-2.3.7-3.7.7s-2.1-.7-3.7-.7c-1.1 0-1.9.3-2.6.6-.5.3-1.1.2-1.3-.3-.2-.4-.3-.9-.5-1-.9-.1-1.9-.3-2.7-.8-.5-.3-.4-1 .1-1.1 2.1-.4 3.8-2.2 4.6-4.5-.7-.3-1.6-.7-2.1-1.2-.7-.7.1-1.6.8-1.2.5.3 1 .4 1.4.2 0-.5-.1-1.2-.1-1.9 0-3.1 2.1-5.2 5.1-5.2Z"/>',
  reddit: '<path d="M22 12.2c0-1.3-1-2.3-2.3-2.3-.6 0-1.2.2-1.6.6a11 11 0 0 0-5.3-1.6l.9-4.1 2.9.6a1.7 1.7 0 1 0 .2-1.1L13.5 3.5a.6.6 0 0 0-.7.4l-1 4.9c-2 .1-3.9.7-5.4 1.6-.4-.4-.9-.6-1.5-.6A2.3 2.3 0 0 0 2 12.1c0 .9.5 1.7 1.2 2.1v.6c0 3.3 3.9 6 8.8 6s8.8-2.7 8.8-6v-.6c.7-.4 1.2-1.2 1.2-2ZM7.5 13.2a1.4 1.4 0 1 1 2.8 0 1.4 1.4 0 0 1-2.8 0Zm7.3 4.2c-.8.8-2.2 1.1-3.8 1.1s-3-.3-3.8-1.1a.6.6 0 0 1 .8-.8c.5.5 1.6.7 3 .7s2.5-.2 3-.7a.6.6 0 0 1 .8.8Zm-.1-2.8a1.4 1.4 0 1 1 0-2.8 1.4 1.4 0 0 1 0 2.8Z"/>',
  linkedin: '<rect x="3" y="3" width="18" height="18" rx="3.5"/><path d="M7.6 10v7M7.6 6.9v.1M11.5 17v-4c0-1.5.9-2.5 2.3-2.5s2.3 1 2.3 2.5v4M11.5 10.5V17" fill="none" stroke="#070b0e" stroke-width="1.9" stroke-linecap="round"/>',
  pinterest: '<circle cx="12" cy="12" r="9.3"/><path d="M11.2 7.6c-1.9.3-3 1.8-2.8 3.5.1.8.5 1.4 1 1.8M11.4 9.2c1.9-.6 3.8.4 4 2.3.2 2-1.2 3.8-3 3.8-.9 0-1.6-.4-1.9-1M10.5 12.2 8.8 19" fill="none" stroke="#070b0e" stroke-width="1.9" stroke-linecap="round"/>',
  appstore: '<path d="M16.4 12.7c0-2 1.6-3 1.7-3.1-1-1.4-2.4-1.6-2.9-1.6-1.2-.1-2.4.7-3 .7-.6 0-1.6-.7-2.6-.7-1.3 0-2.6.8-3.3 2-1.4 2.4-.4 6 1 8 .7 1 1.5 2.1 2.5 2 1-.1 1.4-.7 2.6-.7s1.6.7 2.6.7c1.1 0 1.8-1 2.5-2 .8-1.1 1.1-2.2 1.1-2.3 0 0-2.1-.8-2.2-3ZM14.4 6.5c.6-.7 1-1.7.9-2.7-.9 0-2 .6-2.6 1.3-.5.6-1 1.6-.9 2.6 1 .1 2-.5 2.6-1.2Z"/>',
  googleplay: '<path d="M4 3.3v17.4c0 .4.4.6.7.4l9.1-8.3c.3-.3.3-.7 0-.9L4.7 2.9c-.3-.2-.7 0-.7.4Zm10.8 7.1 2.5-2.3-9.6-5.5 7.1 7.8Zm0 3.2-7.1 7.8 9.6-5.5-2.5-2.3Zm3.8-2.3-1.9 1.7 1.9 1.7 2.5-1.4c.6-.4.6-1.2 0-1.6l-2.5-1.4Z"/>',
  soundcloud: '<path d="M2.5 17.5h1.2v-4.2H2.5v4.2Zm2.3 0h1.2v-5.8H4.8v5.8Zm2.3 0h1.2V9.2H7.1v8.3Zm2.3 0h1.1V7.6H9.4v9.9Zm2.4 0h1V5.9c-.3-.1-.7-.1-1 0v11.6Zm2.3 0h5.3c1.9 0 3.4-1.5 3.4-3.4 0-1.8-1.4-3.3-3.2-3.4-.2-2.6-2.3-4.6-4.9-4.6-.2 0-.4 0-.6.1v11.3Z"/>',
  send: '<path d="M22 2 11 13M22 2l-7 20-4-9-9-4 20-7Z"/>',
  book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20M4 19.5V5a2 2 0 0 1 2-2h13v18H6.5A2.5 2.5 0 0 0 4 19.5ZM4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5"/>',
  message: '<path d="M21 11.5a8.4 8.4 0 0 1-9 8.4 9 9 0 0 1-3.8-.8L3 21l1.9-5A8.2 8.2 0 0 1 4 11.5a8.5 8.5 0 0 1 8.5-8.4A8.4 8.4 0 0 1 21 11.5Z"/>',
  chat: '<path d="M21 15a2 2 0 0 1-2 2H8l-5 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10Z"/><path d="M8 9h8M8 13h5"/>'
};

const FILLED = new Set(['bolt', 'flame', 'sparkles', 'star', 'crown', 'play', 'heart', 'youtube', 'tiktok', 'discord', 'twitter', 'telegram', 'facebook', 'kick', 'whatsapp', 'music', 'seal', 'send', 'message', 'chat', 'roblox', 'onlyfans', 'snapchat', 'reddit', 'linkedin', 'pinterest', 'appstore', 'googleplay', 'soundcloud']);

export function icon(name, size = 18) {
  const body = I[name] || I.info;
  const filled = FILLED.has(name);
  return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" ${filled ? 'fill="currentColor"' : 'fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"'} aria-hidden="true">${body}</svg>`;
}

export function hydrateIcons(root = document) {
  root.querySelectorAll('[data-icon]').forEach((el) => {
    if (el.dataset.done === '1') return;
    el.innerHTML = icon(el.dataset.icon, Number(el.dataset.size || 18));
    el.dataset.done = '1';
  });
}

/* ---------------- helpers ---------------- */
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

export function escapeHtml(str = '') {
  return String(str).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function initials(name = '') {
  const p = String(name).trim().split(/\s+/).filter(Boolean);
  if (!p.length) return '?';
  return (p[0][0] + (p[1]?.[0] || '')).toUpperCase();
}

export function firstName(name = '') {
  return String(name).trim().split(/\s+/)[0] || 'criador';
}

export function formatNumber(n) {
  return new Intl.NumberFormat('pt-BR').format(Number(n) || 0);
}

export function compact(n) {
  const v = Number(n) || 0;
  if (v < 1000) return String(v);
  if (v < 1e6) return (v / 1000).toFixed(v < 1e4 ? 1 : 0).replace('.0', '').replace('.', ',') + ' mil';
  return (v / 1e6).toFixed(1).replace('.0', '').replace('.', ',') + ' mi';
}

export function pct(a, b) {
  if (!b) return 0;
  return Math.round((Number(a) / Number(b)) * 1000) / 10;
}

export function dayKey(date = new Date()) {
  const d = new Date(date);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function lastDays(count = 7) {
  const out = [];
  for (let i = count - 1; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    out.push(dayKey(d));
  }
  return out;
}

export function shortDay(key) {
  const [, m, d] = String(key).split('-');
  const names = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
  const date = new Date(Number(key.slice(0, 4)), Number(m) - 1, Number(d));
  return `${names[date.getDay()]} ${d}/${m}`;
}

export function timeAgo(ts) {
  if (!ts) return '—';
  const diff = Math.max(0, Date.now() - Number(ts));
  const s = Math.floor(diff / 1000);
  if (s < 60) return 'agora';
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} h`;
  const d = Math.floor(h / 24);
  if (d < 30) return `${d} d`;
  return new Date(Number(ts)).toLocaleDateString('pt-BR');
}

export function formatDate(ts) {
  if (!ts) return '—';
  return new Date(Number(ts)).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function formatDateTime(ts) {
  if (!ts) return '—';
  return new Date(Number(ts)).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
}

export function sanitizeUrl(input = '') {
  let raw = String(input).trim();
  if (!raw) return '';
  if (!/^https?:\/\//i.test(raw)) raw = 'https://' + raw;
  try {
    const u = new URL(raw);
    if (!/^https?:$/.test(u.protocol)) return '';
    return u.toString();
  } catch {
    return '';
  }
}

export function isValidUrl(input = '') {
  return Boolean(sanitizeUrl(input));
}

export function hostOf(url = '') {
  try { return new URL(sanitizeUrl(url)).hostname.replace(/^www\./, ''); } catch { return url; }
}

export function actionDestination(action) {
  if (!action) return '';
  return sanitizeUrl(action.url || '');
}

export function copyText(text) {
  const value = String(text ?? '');
  if (navigator.clipboard?.writeText) {
    return navigator.clipboard.writeText(value).catch(() => fallbackCopy(value));
  }
  return Promise.resolve(fallbackCopy(value));
}

function fallbackCopy(value) {
  const ta = document.createElement('textarea');
  ta.value = value;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  try { document.execCommand('copy'); } catch { /* noop */ }
  ta.remove();
}

export function absoluteLink(id, page = 'index3.html') {
  return new URL(`${page}?id=${encodeURIComponent(id)}`, window.location.href).href;
}

export function debounce(fn, wait = 250) {
  let t;
  return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), wait); };
}

export function randomId(len = 20) {
  const bytes = new Uint8Array(len);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('').slice(0, len);
}

export function cssEscape(value = '') {
  return String(value).replace(/["\\]/g, '\\$&');
}

/* ---------------- toasts ---------------- */
let toastHost;
export function toast(title, message = '', type = 'info', ms = 4200) {
  if (!toastHost) {
    toastHost = document.createElement('div');
    toastHost.className = 'toast-stack';
    document.body.appendChild(toastHost);
  }
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  const ic = type === 'success' ? 'checkCircle' : type === 'error' ? 'xCircle' : type === 'warn' ? 'alert' : 'info';
  el.innerHTML = `<span class="tic">${icon(ic, 16)}</span><div class="grow"><b>${escapeHtml(title)}</b>${message ? `<p>${escapeHtml(message)}</p>` : ''}</div><button class="close" aria-label="Fechar">${icon('close', 14)}</button>`;
  const close = () => { el.classList.add('leaving'); setTimeout(() => el.remove(), 260); };
  el.querySelector('.close').addEventListener('click', close);
  toastHost.appendChild(el);
  if (ms) setTimeout(close, ms);
  return el;
}

export function reportError(prefix, err) {
  console.error(prefix, err);
  const msg = err?.message || 'Verifique sua conexão e tente novamente.';
  toast(prefix, msg, 'error', 6000);
}

export function setLoading(btn, loading, label = 'Processando...') {
  if (!btn) return;
  if (loading) {
    if (!btn.dataset.original) btn.dataset.original = btn.innerHTML;
    btn.innerHTML = `<span class="spin"></span><span>${escapeHtml(label)}</span>`;
    btn.disabled = true;
  } else {
    if (btn.dataset.original) btn.innerHTML = btn.dataset.original;
    btn.disabled = false;
  }
}

/* ---------------- modal de confirmação ---------------- */
export function confirmDialog({ title = 'Confirmar', message = '', confirmText = 'Confirmar', cancelText = 'Cancelar', danger = false } = {}) {
  return new Promise((resolve) => {
    const root = document.createElement('div');
    root.className = 'modal-root';
    root.innerHTML = `
      <div class="modal-backdrop"></div>
      <div class="modal" role="dialog" aria-modal="true">
        <div class="modal-head">
          <span class="mic" style="background:${danger ? 'rgba(255,71,87,.12)' : ''};border-color:${danger ? 'rgba(255,71,87,.25)' : ''};color:${danger ? '#ff9c9c' : ''}">${icon(danger ? 'alert' : 'info', 19)}</span>
          <div><h3>${escapeHtml(title)}</h3><p>${escapeHtml(message)}</p></div>
          <button class="modal-close" aria-label="Fechar">${icon('close', 16)}</button>
        </div>
        <div class="modal-foot">
          <button class="btn btn-ghost" data-act="cancel">${escapeHtml(cancelText)}</button>
          <button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-act="ok">${escapeHtml(confirmText)}</button>
        </div>
      </div>`;
    document.body.appendChild(root);
    const close = (ans) => { root.remove(); resolve(ans); };
    root.querySelector('.modal-backdrop').addEventListener('click', () => close(false));
    root.querySelector('.modal-close').addEventListener('click', () => close(false));
    root.querySelector('[data-act="cancel"]').addEventListener('click', () => close(false));
    root.querySelector('[data-act="ok"]').addEventListener('click', () => close(true));
    document.addEventListener('keydown', function esc(e) {
      if (e.key === 'Escape') { document.removeEventListener('keydown', esc); close(false); }
    });
    setTimeout(() => root.querySelector('[data-act="ok"]').focus(), 50);
  });
}

/* ---------------- download ---------------- */
export function downloadFile(filename, content, type = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function toCSV(rows) {
  return rows.map((row) => row.map((cell) => {
    const v = String(cell ?? '').replace(/"/g, '""');
    return `"${v}"`;
  }).join(';')).join('\r\n');
}

/* ---------------- avatar ---------------- */
export function avatarHTML(user, size = 40, cls = '') {
  const name = user?.name || user?.displayName || user?.email || 'SubNess';
  const style = `--size:${size}px`;
  const rawAvatar = String(user?.avatar || '').trim();
  const avatar = /^data:image\/(?:png|jpe?g|webp|gif);base64,[a-z0-9+/=]+$/i.test(rawAvatar)
    ? (rawAvatar.length <= 400000 ? rawAvatar : '')
    : sanitizeUrl(rawAvatar);
  if (avatar) {
    return `<span class="avatar ${cls}" style="${style}"><img src="${escapeHtml(avatar)}" alt="${escapeHtml(name)}" loading="lazy"></span>`;
  }
  const hue = [...String(name)].reduce((a, c) => a + c.charCodeAt(0), 0) % 360;
  return `<span class="avatar ${cls}" style="${style};background:linear-gradient(135deg,hsl(${hue} 90% 62%),hsl(${(hue + 55) % 360} 85% 48%))">${escapeHtml(initials(name))}</span>`;
}

/* ---------------- planos ---------------- */
export const PLANS = [
  { id: 'bronze', name: 'Bronze', min: 0, icon: 'medal', color: '#d08a54', next: 100 },
  { id: 'prata', name: 'Prata', min: 100, icon: 'medal', color: '#d9ddd7', next: 1000 },
  { id: 'ouro', name: 'Ouro', min: 1000, icon: 'crown', color: '#f4c35a', next: 5000 },
  { id: 'diamante', name: 'Diamante', min: 5000, icon: 'sparkles', color: '#7cd4ff', next: 5000 }
];

export function planFor(unlocks = 0) {
  const n = Number(unlocks) || 0;
  let plan = PLANS[0];
  for (const p of PLANS) if (n >= p.min) plan = p;
  const idx = PLANS.findIndex((p) => p.id === plan.id);
  const next = PLANS[idx + 1] || null;
  const progress = next ? Math.min(100, Math.round(((n - plan.min) / (next.min - plan.min)) * 100)) : 100;
  return { ...plan, progress, toNext: next ? Math.max(0, next.min - n) : 0, next };
}

/* ---------------- reveal ---------------- */
export function initReveal(root = document) {
  const els = $$('.reveal', root);
  if (!('IntersectionObserver' in window)) { els.forEach((el) => el.classList.add('in')); return; }
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
  }, { threshold: 0.12 });
  els.forEach((el) => io.observe(el));
}

/* ---------------- confetti ---------------- */
export function confetti(count = 34) {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:400;overflow:hidden';
  const colors = ['#ff7a59', '#17b897', '#d69a45', '#4be0a6', '#f4c35a', '#ff9d5c'];
  for (let i = 0; i < count; i++) {
    const p = document.createElement('i');
    const size = 6 + Math.random() * 8;
    p.style.cssText = `position:absolute;top:-20px;left:${Math.random() * 100}%;width:${size}px;height:${size * 0.6}px;background:${colors[i % colors.length]};border-radius:2px;opacity:.95;transform:rotate(${Math.random() * 360}deg);animation:confettiFall ${2.2 + Math.random() * 2}s linear forwards;animation-delay:${Math.random() * .4}s`;
    host.appendChild(p);
  }
  document.body.appendChild(host);
  setTimeout(() => host.remove(), 5200);
}

const style = document.createElement('style');
style.textContent = '@keyframes confettiFall{to{transform:translateY(108vh) rotate(720deg);opacity:.2}}';
document.head.appendChild(style);

/* ---------------- botão de compartilhar ---------------- */
export async function shareUrl(url, title = 'SubNess') {
  if (navigator.share) {
    try {
      await navigator.share({ title, url });
      return true;
    } catch { /* cancelado */ }
  }
  await copyText(url);
  toast('Link copiado', 'Compartilhe com quem você quiser.', 'success');
  return false;
}
