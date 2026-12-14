// ============================================================
// SubNess — sessão, cadastro e login (Realtime Database)
// ============================================================
import { db, ref, get, set, update } from "./firebase.js";

const SESSION_KEY = "subness.session";
const ADMIN_KEY = "subness.admin";

export function getSessionUid() {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    return data?.uid || null;
  } catch {
    return null;
  }
}

export function getSession() {
  try { return JSON.parse(localStorage.getItem(SESSION_KEY) || "null"); } catch { return null; }
}

export function setSession(payload) {
  localStorage.setItem(SESSION_KEY, JSON.stringify({ ...payload, since: Date.now() }));
}

export function clearSession() {
  localStorage.removeItem(SESSION_KEY);
}

export function emailKey(email = "") {
  return String(email).trim().toLowerCase().replace(/[^a-z0-9]/g, "_");
}

export function makeUid() {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  return "u_" + Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function makeSalt() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function sha256(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(text)));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function hashPassword(password, salt) {
  return sha256(`${salt}:${password}:subness-75974`);
}

export function validEmail(email = "") {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(email).trim());
}

export function handleFrom(name = "", email = "") {
  const base = String(name || email.split("@")[0] || "criador")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "").slice(0, 18);
  return (base || "criador") + String(Math.floor(Math.random() * 90 + 10));
}

export async function getUser(uid) {
  if (!uid) return null;
  const snap = await get(ref(db, `users/${uid}`));
  return snap.exists() ? { uid, ...snap.val() } : null;
}

export async function requireUser({ redirect = "index.html" } = {}) {
  const uid = getSessionUid();
  if (!uid) {
    const here = encodeURIComponent(location.pathname.split("/").pop() + location.search + location.hash);
    location.replace(`${redirect}?next=${here}`);
    return null;
  }
  const user = await getUser(uid);
  if (!user) {
    clearSession();
    location.replace(redirect);
    return null;
  }
  if (user.blocked) {
    clearSession();
    alert("Sua conta foi bloqueada pela administração do SubNess.");
    location.replace(redirect);
    return null;
  }
  return user;
}

export async function register({ name, email, password }) {
  name = String(name || "").trim();
  email = String(email || "").trim().toLowerCase();
  if (name.length < 2) throw new Error("Digite seu nome completo.");
  if (!validEmail(email)) throw new Error("Digite um e-mail válido.");
  if (String(password).length < 6) throw new Error("A senha precisa ter pelo menos 6 caracteres.");

  const key = emailKey(email);
  const exists = await get(ref(db, `usersByEmail/${key}`));
  if (exists.exists()) throw new Error("Este e-mail já está cadastrado. Faça login.");

  const uid = makeUid();
  const salt = makeSalt();
  const passHash = await hashPassword(password, salt);
  const now = Date.now();
  const handle = handleFrom(name, email);

  const user = {
    uid,
    name,
    email,
    emailKey: key,
    handle,
    bio: "",
    avatar: "",
    salt,
    passHash,
    role: "creator",
    blocked: false,
    plan: "bronze",
    createdAt: now,
    lastLogin: now
  };

  await set(ref(db, `users/${uid}`), user);
  await set(ref(db, `usersByEmail/${key}`), uid);
  setSession({ uid, name, email, handle });
  return user;
}

export async function login({ email, password }) {
  email = String(email || "").trim().toLowerCase();
  if (!validEmail(email)) throw new Error("Digite um e-mail válido.");
  if (!password) throw new Error("Digite sua senha.");

  const key = emailKey(email);
  const mapSnap = await get(ref(db, `usersByEmail/${key}`));
  if (!mapSnap.exists()) throw new Error("E-mail ou senha incorretos.");

  const uid = mapSnap.val();
  const snap = await get(ref(db, `users/${uid}`));
  if (!snap.exists()) throw new Error("E-mail ou senha incorretos.");
  const user = snap.val();
  if (user.blocked) throw new Error("Esta conta está bloqueada. Fale com o suporte.");

  const hash = await hashPassword(password, user.salt || "");
  if (hash !== user.passHash) throw new Error("E-mail ou senha incorretos.");

  await update(ref(db, `users/${uid}`), { lastLogin: Date.now() }).catch(() => {});
  setSession({ uid, name: user.name, email: user.email, handle: user.handle });
  return { uid, ...user };
}

export function logout(redirect = "index.html") {
  clearSession();
  location.href = redirect;
}

/* ---------------- admin ---------------- */
export function getAdminSession() {
  try { return JSON.parse(sessionStorage.getItem(ADMIN_KEY) || "null"); } catch { return null; }
}

export function setAdminSession(payload) {
  sessionStorage.setItem(ADMIN_KEY, JSON.stringify({ ...payload, since: Date.now() }));
}

export function clearAdminSession() {
  sessionStorage.removeItem(ADMIN_KEY);
}

export const DEFAULT_ADMIN = {
  email: "admin@subness.com",
  password: "admin123",
  name: "Administrador"
};
