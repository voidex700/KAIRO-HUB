const COOKIE_NAME = "kairo_sid";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30;
const PASSWORD_ITERATIONS = 210000;
const encoder = new TextEncoder();

class ApiInputError extends Error {}

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
      ...headers
    }
  });
}

function error(message, status = 400) {
  return json({ ok: false, error: message }, status);
}

function toHex(bytes) {
  return [...new Uint8Array(bytes)].map((value) => value.toString(16).padStart(2, "0")).join("");
}

function fromHex(value) {
  const bytes = new Uint8Array(value.length / 2);
  for (let i = 0; i < bytes.length; i += 1) bytes[i] = Number.parseInt(value.slice(i * 2, i * 2 + 2), 16);
  return bytes;
}

function base64Url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

async function sha256Hex(value) {
  return toHex(await crypto.subtle.digest("SHA-256", encoder.encode(value)));
}

async function passwordHash(password, saltHex) {
  const key = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt: fromHex(saltHex), iterations: PASSWORD_ITERATIONS, hash: "SHA-256" },
    key,
    256
  );
  return toHex(bits);
}

async function makePasswordRecord(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const saltHex = toHex(salt);
  const hash = await passwordHash(password, saltHex);
  return `pbkdf2$${PASSWORD_ITERATIONS}$${saltHex}$${hash}`;
}

async function verifyPassword(password, record) {
  const [algorithm, iterationsText, saltHex, expectedHash] = String(record).split("$");
  if (algorithm !== "pbkdf2" || Number(iterationsText) !== PASSWORD_ITERATIONS || !saltHex || !expectedHash) return false;
  const actualHash = await passwordHash(password, saltHex);
  return actualHash === expectedHash;
}

function readCookie(request, name) {
  const cookieHeader = request.headers.get("Cookie") || "";
  for (const part of cookieHeader.split(";")) {
    const separator = part.indexOf("=");
    if (separator < 0) continue;
    if (part.slice(0, separator).trim() === name) return part.slice(separator + 1).trim();
  }
  return null;
}

function sessionCookie(request, token, maxAge = SESSION_TTL_SECONDS) {
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return `${COOKIE_NAME}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

async function readBody(request) {
  const length = Number(request.headers.get("content-length") || 0);
  if (length > 12000) throw new ApiInputError("حجم درخواست بیش از حد مجاز است.");
  try {
    const body = await request.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new ApiInputError("بدنه درخواست معتبر نیست.");
    return body;
  } catch {
    throw new ApiInputError("بدنه درخواست معتبر نیست.");
  }
}

function normalizeText(value, maxLength) {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}

async function getUser(request, env) {
  const token = readCookie(request, COOKIE_NAME);
  if (!token) return null;
  const tokenHash = await sha256Hex(token);
  const now = Math.floor(Date.now() / 1000);
  const row = await env.DB.prepare(
    `SELECT users.id, users.username, users.display_name
     FROM sessions JOIN users ON users.id = sessions.user_id
     WHERE sessions.token_hash = ? AND sessions.expires_at > ?`
  ).bind(tokenHash, now).first();
  return row || null;
}

async function requireUser(request, env) {
  const user = await getUser(request, env);
  return user ? { user } : { response: error("برای انجام این کار وارد حساب شو.", 401) };
}

async function createSession(request, env, userId) {
  const token = base64Url(crypto.getRandomValues(new Uint8Array(32)));
  const tokenHash = await sha256Hex(token);
  const now = Math.floor(Date.now() / 1000);
  await env.DB.prepare("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)")
    .bind(tokenHash, userId, now + SESSION_TTL_SECONDS).run();
  return sessionCookie(request, token);
}

async function authBucketKey(request, identifier) {
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  return sha256Hex(`${ip}:${identifier.toLowerCase()}`);
}

async function checkAuthLimit(db, key) {
  const now = Math.floor(Date.now() / 1000);
  const row = await db.prepare("SELECT attempts, window_started_at, blocked_until FROM auth_attempts WHERE bucket_key = ?")
    .bind(key).first();
  if (row && Number(row.blocked_until) > now) return false;
  if (!row || now - Number(row.window_started_at) > 900) {
    await db.prepare(
      "INSERT INTO auth_attempts (bucket_key, attempts, window_started_at, blocked_until) VALUES (?, 0, ?, 0) ON CONFLICT(bucket_key) DO UPDATE SET attempts = 0, window_started_at = excluded.window_started_at, blocked_until = 0"
    ).bind(key, now).run();
  }
  return true;
}

async function register(request, env) {
  const body = await readBody(request);
  const username = normalizeText(body.username, 24);
  const displayName = normalizeText(body.displayName || body.username, 40);
  const password = typeof body.password === "string" ? body.password : "";
  if (!/^[A-Za-z0-9_]{3,24}$/.test(username)) return error("نام کاربری باید ۳ تا ۲۴ نویسه و شامل حروف انگلیسی، عدد یا _ باشد.");
  if (displayName.length < 2) return error("نام نمایشی باید حداقل ۲ نویسه باشد.");
  if (password.length < 8 || password.length > 128) return error("رمز عبور باید بین ۸ تا ۱۲۸ نویسه باشد.");

  const bucket = await authBucketKey(request, username);
  if (!(await checkAuthLimit(env.DB, bucket))) return error("تلاش‌های زیادی انجام شده؛ کمی بعد دوباره امتحان کن.", 429);

  const id = crypto.randomUUID();
  const record = await makePasswordRecord(password);
  try {
    await env.DB.prepare("INSERT INTO users (id, username, display_name, password_hash) VALUES (?, ?, ?, ?)")
      .bind(id, username, displayName, record).run();
  } catch (err) {
    if (String(err).toLowerCase().includes("unique")) return error("این نام کاربری قبلاً ثبت شده است.", 409);
    throw err;
  }
  await env.DB.prepare("DELETE FROM auth_attempts WHERE bucket_key = ?").bind(bucket).run();
  const cookie = await createSession(request, env, id);
  return json({ ok: true, user: { id, username, display_name: displayName } }, 201, { "set-cookie": cookie });
}

async function login(request, env) {
  const body = await readBody(request);
  const username = normalizeText(body.username, 24);
  const password = typeof body.password === "string" ? body.password : "";
  if (!username || !password) return error("نام کاربری و رمز عبور را وارد کن.");
  const bucket = await authBucketKey(request, username);
  if (!(await checkAuthLimit(env.DB, bucket))) return error("تلاش‌های زیادی انجام شده؛ ۱۵ دقیقه بعد دوباره امتحان کن.", 429);

  const user = await env.DB.prepare("SELECT id, username, display_name, password_hash FROM users WHERE username = ? COLLATE NOCASE")
    .bind(username).first();
  const valid = user ? await verifyPassword(password, user.password_hash) : false;
  if (!valid) {
    const now = Math.floor(Date.now() / 1000);
    const row = await env.DB.prepare("SELECT attempts, window_started_at FROM auth_attempts WHERE bucket_key = ?")
      .bind(bucket).first();
    const attempts = Number(row?.attempts || 0) + 1;
    const start = Number(row?.window_started_at || now);
    const blockedUntil = attempts >= 8 ? now + 900 : 0;
    await env.DB.prepare(
      `INSERT INTO auth_attempts (bucket_key, attempts, window_started_at, blocked_until) VALUES (?, ?, ?, ?)
       ON CONFLICT(bucket_key) DO UPDATE SET attempts = excluded.attempts, window_started_at = excluded.window_started_at, blocked_until = excluded.blocked_until`
    ).bind(bucket, attempts, start, blockedUntil).run();
    return error("نام کاربری یا رمز عبور درست نیست.", 401);
  }

  await env.DB.prepare("DELETE FROM auth_attempts WHERE bucket_key = ?").bind(bucket).run();
  const cookie = await createSession(request, env, user.id);
  return json({ ok: true, user: { id: user.id, username: user.username, display_name: user.display_name } }, 200, { "set-cookie": cookie });
}

async function logout(request, env) {
  const token = readCookie(request, COOKIE_NAME);
  if (token) {
    const tokenHash = await sha256Hex(token);
    await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(tokenHash).run();
  }
  return json({ ok: true }, 200, { "set-cookie": sessionCookie(request, "", 0) });
}

async function handleApi(request, env) {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method.toUpperCase();

  if (path === "/api/health" && method === "GET") {
    await env.DB.prepare("SELECT 1 AS ok").first();
    return json({ ok: true, project: "KAIRO HUB", version: "1.0.0", database: "connected" });
  }

  if (path === "/api/games" && method === "GET") {
    const { results } = await env.DB.prepare(
      "SELECT id, title, description, category, mode, max_players FROM games WHERE is_active = 1 ORDER BY sort_order ASC"
    ).all();
    return json({ ok: true, games: results || [] });
  }

  if (path === "/api/register" && method === "POST") return register(request, env);
  if (path === "/api/login" && method === "POST") return login(request, env);
  if (path === "/api/logout" && method === "POST") return logout(request, env);

  if (path === "/api/me" && method === "GET") {
    const user = await getUser(request, env);
    return user ? json({ ok: true, user }) : error("وارد حساب نشده‌ای.", 401);
  }

  if (path === "/api/chat" && method === "GET") {
    const auth = await requireUser(request, env);
    if (auth.response) return auth.response;
    const limit = Math.min(Math.max(Number(url.searchParams.get("limit") || 60), 1), 100);
    const { results } = await env.DB.prepare(
      `SELECT chat_messages.id, chat_messages.content, chat_messages.created_at,
              users.username, users.display_name
       FROM chat_messages JOIN users ON users.id = chat_messages.user_id
       ORDER BY chat_messages.created_at DESC LIMIT ?`
    ).bind(limit).all();
    return json({ ok: true, messages: (results || []).reverse() });
  }

  if (path === "/api/chat" && method === "POST") {
    const auth = await requireUser(request, env);
    if (auth.response) return auth.response;
    const body = await readBody(request);
    const content = normalizeText(body.content, 1200);
    if (content.length < 1) return error("متن پیام خالی است.");
    await env.DB.prepare("INSERT INTO chat_messages (id, user_id, content) VALUES (?, ?, ?)")
      .bind(crypto.randomUUID(), auth.user.id, content).run();
    return json({ ok: true });
  }

  if (path === "/api/support" && method === "GET") {
    const auth = await requireUser(request, env);
    if (auth.response) return auth.response;
    const { results } = await env.DB.prepare(
      "SELECT id, message, status, created_at FROM support_requests WHERE user_id = ? ORDER BY created_at DESC LIMIT 30"
    ).bind(auth.user.id).all();
    return json({ ok: true, requests: results || [] });
  }

  if (path === "/api/support" && method === "POST") {
    const auth = await requireUser(request, env);
    if (auth.response) return auth.response;
    const body = await readBody(request);
    const message = normalizeText(body.message, 1500);
    if (message.length < 5) return error("پیام درخواست باید حداقل ۵ نویسه باشد.");
    const id = crypto.randomUUID();
    await env.DB.prepare("INSERT INTO support_requests (id, user_id, message) VALUES (?, ?, ?)")
      .bind(id, auth.user.id, message).run();
    return json({ ok: true, id }, 201);
  }

  if (path === "/api/scores" && method === "POST") {
    const auth = await requireUser(request, env);
    if (auth.response) return auth.response;
    const body = await readBody(request);
    const gameId = normalizeText(body.gameId, 60);
    const score = Number(body.score);
    if (!Number.isInteger(score) || score < 0 || score > 1000000) return error("امتیاز معتبر نیست.");
    const game = await env.DB.prepare("SELECT id FROM games WHERE id = ? AND is_active = 1").bind(gameId).first();
    if (!game) return error("بازی موردنظر پیدا نشد.", 404);
    await env.DB.prepare("INSERT INTO game_scores (id, user_id, game_id, score) VALUES (?, ?, ?, ?)")
      .bind(crypto.randomUUID(), auth.user.id, gameId, score).run();
    return json({ ok: true }, 201);
  }

  if (path === "/api/scores" && method === "GET") {
    const auth = await requireUser(request, env);
    if (auth.response) return auth.response;
    const { results } = await env.DB.prepare(
      `SELECT game_id, MAX(score) AS best_score
       FROM game_scores WHERE user_id = ? GROUP BY game_id ORDER BY game_id`
    ).bind(auth.user.id).all();
    return json({ ok: true, scores: results || [] });
  }

  return error("مسیر API پیدا نشد.", 404);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(request);
    try {
      return await handleApi(request, env);
    } catch (err) {
      if (err instanceof ApiInputError) return error(err.message, 400);
      console.error("KAIRO HUB API error:", err);
      return error("خطای داخلی سرور. گزارش Worker را بررسی کن.", 500);
    }
  }
};
