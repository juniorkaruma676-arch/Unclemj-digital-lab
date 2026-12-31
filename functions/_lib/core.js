const COOKIE = "umj_session";
const SESSION_DAYS = 30;

export function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers }
  });
}
export function fail(message, status = 400, code = "REQUEST_FAILED") {
  return json({ ok: false, error: message, code }, status);
}
export async function bodyJson(request, maxBytes = 32768) {
  const length = Number(request.headers.get("content-length") || 0);
  if (length > maxBytes) throw new Error("Request is too large.");
  const raw = await request.text();
  if (raw.length > maxBytes) throw new Error("Request is too large.");
  try { return raw ? JSON.parse(raw) : {}; } catch { throw new Error("Request body must be valid JSON."); }
}
export function assertSameOrigin(request) {
  const origin = request.headers.get("origin");
  if (origin && new URL(origin).origin !== new URL(request.url).origin) {
    throw new Error("Cross-origin request rejected.");
  }
}
export function cleanText(value, max = 500) {
  return String(value ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max);
}
export function money(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}
export async function sha256(value) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(bytes)].map(v => v.toString(16).padStart(2, "0")).join("");
}
export async function randomHex(bytes = 32) {
  const data = crypto.getRandomValues(new Uint8Array(bytes));
  return [...data].map(v => v.toString(16).padStart(2, "0")).join("");
}
function cookieValue(request, name) {
  const raw = request.headers.get("cookie") || "";
  for (const part of raw.split(";")) {
    const [key, ...value] = part.trim().split("=");
    if (key === name) return decodeURIComponent(value.join("="));
  }
  return "";
}
export function sessionCookie(token, maxAge = SESSION_DAYS * 86400) {
  return `${COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
}
export function clearSessionCookie() {
  return `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
}
export async function currentUser(request, env) {
  const token = cookieValue(request, COOKIE);
  if (!token || !env.DB) return null;
  const tokenHash = await sha256(token);
  const row = await env.DB.prepare(
    "SELECT u.id,u.email,u.username,u.role,s.expires_at FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>datetime('now')"
  ).bind(tokenHash).first();
  return row || null;
}
export async function createSession(env, userId) {
  const token = await randomHex(32);
  const expires = new Date(Date.now() + SESSION_DAYS * 86400000).toISOString();
  await env.DB.prepare("INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,?)")
    .bind(await sha256(token), userId, expires).run();
  return token;
}
export async function deleteSession(request, env) {
  const token = cookieValue(request, COOKIE);
  if (token && env.DB) await env.DB.prepare("DELETE FROM sessions WHERE token_hash=?").bind(await sha256(token)).run();
}
export async function requireUser(request, env) {
  const user = await currentUser(request, env);
  return user;
}
export async function requireAdmin(request, env) {
  const user = await currentUser(request, env);
  return user && user.role === "admin" ? user : null;
}
export async function passwordDigest(password, saltHex) {
  const salt = saltHex ? Uint8Array.from(saltHex.match(/.{2}/g).map(x => parseInt(x, 16))) : crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations: 180000, hash: "SHA-256" }, key, 256);
  return {
    salt: [...salt].map(v => v.toString(16).padStart(2, "0")).join(""),
    hash: [...new Uint8Array(bits)].map(v => v.toString(16).padStart(2, "0")).join("")
  };
}
export function constantTimeEqual(a, b) {
  const x = new TextEncoder().encode(String(a || ""));
  const y = new TextEncoder().encode(String(b || ""));
  let diff = x.length ^ y.length;
  const n = Math.max(x.length, y.length);
  for (let i = 0; i < n; i++) diff |= (x[i] || 0) ^ (y[i] || 0);
  return diff === 0;
}
export async function paynowHash(values, key) {
  const raw = [...values.entries()].filter(([k]) => k.toLowerCase() !== "hash").map(([,v]) => v).join("") + key;
  const bytes = await crypto.subtle.digest("SHA-512", new TextEncoder().encode(raw));
  return [...new Uint8Array(bytes)].map(v => v.toString(16).padStart(2, "0")).join("").toUpperCase();
}
export async function validPaynowHash(values, key) {
  const received = values.get("hash") || values.get("Hash") || "";
  return received !== "" && constantTimeEqual(received.toUpperCase(), await paynowHash(values, key));
}
