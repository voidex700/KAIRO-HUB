const SESSION_COOKIE = "kairo_sid";
const SESSION_SECONDS = 60 * 60 * 24 * 30;
const PASSWORD_ITERATIONS = 600000;
const encoder = new TextEncoder();

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers }
  });
}

function base64url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

function fromBase64url(value) {
  const base64 = value.replaceAll("-", "+").replaceAll("_", "/");
  const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
  return Uint8Array.from(atob(padded), (char) => char.charCodeAt(0));
}

async function sha256(value) {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(value));
  return base64url(new Uint8Array(digest));
}

async function hashPassword(password, salt) {
  const key = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt: fromBase64url(salt), iterations: PASSWORD_ITERATIONS, hash: "SHA-256" },
    key,
    256
  );
  return base64url(new Uint8Array(bits));
}

function parseCookies(request) {
  const raw = request.headers.get("Cookie") || "";
  const result = {};
  for (const part of raw.split(";")) {
    const index = part.indexOf("=");
    if (index < 0) continue;
    result[part.slice(0, index).trim()] = decodeURIComponent(part.slice(index + 1).trim());
  }
  return result;
}

function cookieHeader(request, value, maxAge) {
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return `${SESSION_COOKIE}=${encodeURIComponent(value)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAge}${secure}`;
}

async function readBody(request) {
  const contentLength = Number(request.headers.get("content-length") || 0);
  if (contentLength > 12000) throw new Error("درخواست خیلی بزرگ است.");
  return request.json();
}

async function getUser(request, env) {
  const token = parseCookies(request)[SESSION_COOKIE];
  if (!token) return null;
  const tokenHash = await sha256(token);
  return env.DB.prepare(`
    SELECT u.id, u.username, u.display_name, u.created_at
    FROM sessions s JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = ? AND s.expires_at > ?
    LIMIT 1
  `).bind(tokenHash, Math.floor(Date.now() / 1000)).first();
}

async function createSession(request, env, userId) {
  const tokenBytes = crypto.getRandomValues(new Uint8Array(32));
  const token = base64url(tokenBytes);
  const expiresAt = Math.floor(Date.now() / 1000) + SESSION_SECONDS;
  await env.DB.prepare("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)")
    .bind(await sha256(token), userId, expiresAt).run();
  return cookieHeader(request, token, SESSION_SECONDS);
}

async function register(request, env) {
  let body;
  try { body = await readBody(request); } catch { return json({ error: "اطلاعات ارسالی معتبر نیست." }, 400); }
  const username = String(body.username || "").trim().toLowerCase();
  const displayName = String(body.displayName || username).trim().slice(0, 32);
  const password = String(body.password || "");

  if (!/^[a-z0-9_]{3,20}$/.test(username)) {
    return json({ error: "نام کاربری باید ۳ تا ۲۰ حرف انگلیسی، عدد یا زیرخط باشد." }, 400);
  }
  if (displayName.length < 2) return json({ error: "نام نمایشی باید حداقل ۲ حرف باشد." }, 400);
  if (password.length < 10 || password.length > 128) {
    return json({ error: "رمز عبور باید بین ۱۰ تا ۱۲۸ نویسه باشد." }, 400);
  }

  const existing = await env.DB.prepare("SELECT id FROM users WHERE username = ? COLLATE NOCASE").bind(username).first();
  if (existing) return json({ error: "این نام کاربری قبلاً ثبت شده است." }, 409);

  const salt = base64url(crypto.getRandomValues(new Uint8Array(16)));
  const passwordHash = await hashPassword(password, salt);
  let inserted;
  try {
    inserted = await env.DB.prepare(`
      INSERT INTO users (username, display_name, password_hash, password_salt)
      VALUES (?, ?, ?, ?) RETURNING id, username, display_name, created_at
    `).bind(username, displayName, passwordHash, salt).first();
  } catch {
    return json({ error: "ساخت حساب انجام نشد. دوباره تلاش کن." }, 409);
  }
  const cookie = await createSession(request, env, inserted.id);
  return json({ user: inserted }, 201, { "set-cookie": cookie });
}

async function login(request, env) {
  let body;
  try { body = await readBody(request); } catch { return json({ error: "اطلاعات ارسالی معتبر نیست." }, 400); }
  const username = String(body.username || "").trim().toLowerCase();
  const password = String(body.password || "");
  const user = await env.DB.prepare(`
    SELECT id, username, display_name, password_hash, password_salt, created_at
    FROM users WHERE username = ? COLLATE NOCASE LIMIT 1
  `).bind(username).first();
  if (!user || !password || password.length > 128) return json({ error: "نام کاربری یا رمز عبور درست نیست." }, 401);

  const candidate = await hashPassword(password, user.password_salt);
  if (candidate !== user.password_hash) return json({ error: "نام کاربری یا رمز عبور درست نیست." }, 401);

  const cookie = await createSession(request, env, user.id);
  delete user.password_hash;
  delete user.password_salt;
  return json({ user }, 200, { "set-cookie": cookie });
}

async function logout(request, env) {
  const token = parseCookies(request)[SESSION_COOKIE];
  if (token) await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(await sha256(token)).run();
  return json({ ok: true }, 200, { "set-cookie": cookieHeader(request, "", 0) });
}

function requireUser(user) {
  return user ? null : json({ error: "برای استفاده از این بخش ابتدا وارد حساب شو." }, 401);
}

async function api(request, env) {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method.toUpperCase();

  if (path === "/api/health" && method === "GET") return json({ ok: true, project: "KAIRO HUB", version: "1.0.0" });
  if (path === "/api/auth/register" && method === "POST") return register(request, env);
  if (path === "/api/auth/login" && method === "POST") return login(request, env);
  if (path === "/api/auth/logout" && method === "POST") return logout(request, env);

  const user = await getUser(request, env);
  if (path === "/api/auth/me" && method === "GET") return json({ user });
  const authError = requireUser(user);
  if (authError) return authError;

  if (path === "/api/games" && method === "GET") {
    const result = await env.DB.prepare("SELECT id, title, category, mode, description, state FROM games ORDER BY sort_order ASC").all();
    return json({ games: result.results || [] });
  }

  if (path === "/api/chat/history" && method === "GET") {
    const result = await env.DB.prepare(`
      SELECT m.id, m.content, m.created_at, u.username, u.display_name
      FROM chat_messages m JOIN users u ON u.id = m.user_id
      WHERE m.room_id = 'lobby' ORDER BY m.id DESC LIMIT 50
    `).all();
    return json({ messages: (result.results || []).reverse() });
  }

  if (path === "/api/chat/socket" && method === "GET") {
    if ((request.headers.get("Upgrade") || "").toLowerCase() !== "websocket") {
      return json({ error: "اتصال زنده باید با WebSocket انجام شود." }, 426);
    }
    const origin = request.headers.get("Origin");
    if (origin && origin !== url.origin) return json({ error: "مبدأ درخواست مجاز نیست." }, 403);
    const id = env.LOBBY.idFromName("global-lobby");
    const stub = env.LOBBY.get(id);
    const internalRequest = new Request("https://lobby.internal/connect", request);
    internalRequest.headers.set("X-Kairo-User-Id", String(user.id));
    internalRequest.headers.set("X-Kairo-Display-Name", user.display_name);
    internalRequest.headers.set("X-Kairo-Username", user.username);
    return stub.fetch(internalRequest);
  }

  if (path === "/api/support" && method === "GET") {
    const [items, total] = await Promise.all([
      env.DB.prepare(`
        SELECT s.id, s.amount_toman, s.note, s.created_at, u.display_name
        FROM support_requests s JOIN users u ON u.id = s.user_id
        WHERE s.status = 'approved' ORDER BY s.id DESC LIMIT 20
      `).all(),
      env.DB.prepare("SELECT COALESCE(SUM(amount_toman), 0) AS total FROM support_requests WHERE status = 'approved'").first()
    ]);
    return json({ items: items.results || [], total: total?.total || 0 });
  }

  if (path === "/api/support" && method === "POST") {
    let body;
    try { body = await readBody(request); } catch { return json({ error: "اطلاعات ارسالی معتبر نیست." }, 400); }
    const amount = Number(body.amountToman);
    const note = String(body.note || "").trim().slice(0, 240);
    if (!Number.isSafeInteger(amount) || amount < 1000 || amount > 1000000000) {
      return json({ error: "مبلغ باید بین ۱٬۰۰۰ تا ۱٬۰۰۰٬۰۰۰٬۰۰۰ تومان باشد." }, 400);
    }
    const inserted = await env.DB.prepare(`
      INSERT INTO support_requests (user_id, amount_toman, note) VALUES (?, ?, ?)
      RETURNING id, amount_toman, note, status, created_at
    `).bind(user.id, amount, note).first();
    return json({ request: inserted, message: "درخواست حمایت ثبت شد و پس از بررسی نمایش داده می‌شود." }, 201);
  }

  return json({ error: "این مسیر پیدا نشد." }, 404);
}

export class LobbyRoom {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
  }

  async fetch(request) {
    if ((request.headers.get("Upgrade") || "").toLowerCase() !== "websocket") {
      return new Response("WebSocket required", { status: 426 });
    }
    const userId = Number(request.headers.get("X-Kairo-User-Id"));
    const displayName = String(request.headers.get("X-Kairo-Display-Name") || "کاربر").slice(0, 32);
    const username = String(request.headers.get("X-Kairo-Username") || "").slice(0, 20);
    if (!Number.isInteger(userId) || userId < 1) return new Response("Unauthorized", { status: 401 });

    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ userId, displayName, username });
    server.send(JSON.stringify({ type: "ready", room: "lobby" }));
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(socket, rawMessage) {
    let payload;
    try { payload = JSON.parse(rawMessage); } catch { return; }
    if (payload?.type !== "message") return;
    const content = String(payload.content || "").trim();
    if (!content || content.length > 2000) return;

    const attachment = socket.deserializeAttachment() || {};
    const userId = Number(attachment.userId);
    if (!Number.isInteger(userId) || userId < 1) return;

    const inserted = await this.env.DB.prepare(`
      INSERT INTO chat_messages (room_id, user_id, content)
      VALUES ('lobby', ?, ?) RETURNING id, created_at
    `).bind(userId, content).first();

    const message = {
      type: "message",
      id: inserted?.id,
      content,
      created_at: inserted?.created_at || new Date().toISOString(),
      username: String(attachment.username || ""),
      display_name: String(attachment.displayName || "کاربر")
    };
    for (const peer of this.ctx.getWebSockets()) {
      try { peer.send(JSON.stringify(message)); } catch { /* A disconnected peer is ignored. */ }
    }
  }

  webSocketClose(socket, code, reason, wasClean) {
    try { if (code === 1006) socket.close(); else socket.close(code, reason); } catch { /* Socket already closed. */ }
  }

  webSocketError(socket) {
    try { socket.close(1011, "Connection error"); } catch { /* Socket already closed. */ }
  }
}

export default {
  async fetch(request, env) {
    try {
      const url = new URL(request.url);
      if (url.pathname.startsWith("/api/")) return await api(request, env);
      return env.ASSETS.fetch(request);
    } catch (error) {
      console.error("KAIRO HUB error:", error);
      return json({ error: "یک خطای داخلی رخ داد. دوباره تلاش کن." }, 500);
    }
  }
};
