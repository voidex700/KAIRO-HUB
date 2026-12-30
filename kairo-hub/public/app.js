const state = { user: null, view: "home", games: [], support: [], socket: null, authMode: "login", gameFilter: "همه", gameQuery: "", toastTimer: null };
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const gameSymbols = { "بردی":"♟", "فکری":"◈", "سرعتی":"ϟ", "کلمه‌ای":"Aa", "آموزشی":"∑", "آرکید":"✧", "ورزشی":"◉" };
const modeNames = { solo: "تک‌نفره", multi: "چندنفره", both: "هر دو حالت" };
const stateNames = { planned: "در برنامه ساخت", building: "در حال ساخت", live: "قابل بازی" };
const pageNames = { home: "نمای کلی", games: "مرکز بازی", messenger: "پیام‌رسان", support: "حمایت مالی", profile: "پروفایل من" };

function showToast(message) {
  const toast = $("#toast");
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => toast.classList.remove("show"), 2800);
}

async function api(path, options = {}) {
  const response = await fetch(path, { credentials: "same-origin", ...options, headers: { ...(options.body ? { "Content-Type": "application/json" } : {}), ...(options.headers || {}) } });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "درخواست انجام نشد.");
  return data;
}

function setAuthMode(mode) {
  state.authMode = mode;
  $$(".auth-tab").forEach((tab) => tab.classList.toggle("active", tab.dataset.authMode === mode));
  $("#displayNameField").classList.toggle("hidden", mode !== "register");
  $("#authSubmit").innerHTML = mode === "register" ? "ساخت حساب کایرو <span>←</span>" : "ورود به کایرو <span>←</span>";
  $("#authForm [name=password]").setAttribute("autocomplete", mode === "register" ? "new-password" : "current-password");
  $("#authMessage").textContent = "";
}

function showAuth() {
  $("#app").classList.add("hidden");
  $("#authScreen").classList.remove("hidden");
  setAuthMode("login");
}

function showApp() {
  $("#authScreen").classList.add("hidden");
  $("#app").classList.remove("hidden");
  const user = state.user;
  $("#topDisplayName").textContent = user.display_name;
  $("#topUsername").textContent = `@${user.username}`;
  $("#userAvatar").textContent = (user.display_name || "K").slice(0, 1).toUpperCase();
  renderView();
}

function setView(view) {
  if (!pageNames[view]) return;
  state.view = view;
  $$("[data-view]").forEach((item) => item.classList.toggle("active", item.classList.contains("nav-item") && item.dataset.view === view));
  $("#pageTitle").textContent = pageNames[view];
  $("#topEyebrow").textContent = `KAIRO / ${view.toUpperCase()}`;
  renderView();
  if (view === "messenger") openChat();
  if (view === "support") loadSupport().catch((error) => showToast(error.message));
}

function renderView() {
  const root = $("#viewRoot");
  if (state.view === "home") root.innerHTML = renderHome();
  if (state.view === "games") root.innerHTML = renderGames();
  if (state.view === "messenger") root.innerHTML = renderMessenger();
  if (state.view === "support") root.innerHTML = renderSupport();
  if (state.view === "profile") root.innerHTML = renderProfile();
  bindViewEvents();
}

function renderHome() {
  const liveGames = state.games.filter((game) => game.state === "live").length;
  return `
    <section class="hero">
      <div class="hero-copy"><span class="hero-tag">✦ یک حساب کاربری، سه تجربه</span><h1>به دنیای <span>KAIRO HUB</span> خوش آمدی</h1><p>اینجا می‌توانی بازی کنی، با جامعه کایرو گفتگو کنی و از توسعه پروژه حمایت کنی. همه‌چیز در یک فضای یکپارچه.</p></div>
      <div class="hero-orb" aria-hidden="true"></div>
    </section>
    <div class="section-heading"><div><h3>سه بخش اصلی کایرو</h3><p>از هر بخش که خواستی شروع کن.</p></div></div>
    <section class="feature-grid">
      <article class="feature-card"><div class="feature-icon icon-games">▦</div><h4>مرکز بازی</h4><p>مجموعه ۲۵ بازی فکری، آرکید، ورزشی و چندنفره.</p><button data-view="games">ورود به بازی‌ها ←</button></article>
      <article class="feature-card"><div class="feature-icon icon-chat">◌</div><h4>پیام‌رسان</h4><p>گفتگوی زنده در لابی عمومی کایرو با حساب مشترک.</p><button data-view="messenger">باز کردن پیام‌رسان ←</button></article>
      <article class="feature-card"><div class="feature-icon icon-support">✦</div><h4>حمایت مالی</h4><p>مشاهده پیشرفت حمایت‌ها و ثبت درخواست حمایت.</p><button data-view="support">مشاهده بخش حمایت ←</button></article>
    </section>
    <div class="section-heading"><div><h3>وضعیت پلتفرم</h3><p>خلاصه‌ای از نسخه فعلی پروژه.</p></div></div>
    <section class="stats-grid">
      <article class="stat-card"><span>بازی‌های فهرست‌شده</span><strong>۲۵</strong><small>کاتالوگ اولیه آماده است</small></article>
      <article class="stat-card"><span>بازی‌های قابل اجرا</span><strong>${liveGames.toLocaleString("fa-IR")}</strong><small>موتور بازی‌ها مرحله‌ای ساخته می‌شود</small></article>
      <article class="stat-card"><span>حساب فعال</span><strong>۱</strong><small>ورود مشترک در همه بخش‌ها</small></article>
    </section>`;
}

function renderGames() {
  const filters = ["همه", ...new Set(state.games.map((game) => game.category))];
  const filtered = state.games.filter((game) => (state.gameFilter === "همه" || game.category === state.gameFilter) && `${game.title} ${game.description}`.toLowerCase().includes(state.gameQuery.toLowerCase()));
  return `
    <section class="page-intro"><div><h3>کتابخانه بازی‌ها</h3><p>۲۵ عنوان در دسته‌های مختلف؛ بازی‌ها می‌توانند تک‌نفره، چندنفره یا هر دو حالت باشند.</p></div><span class="live-pill"><i></i> ${state.games.length.toLocaleString("fa-IR")} بازی ثبت‌شده</span></section>
    <section class="content-card"><div class="toolbar"><input id="gameSearch" class="search-box" value="${escapeHtml(state.gameQuery)}" placeholder="جست‌وجوی نام بازی...">${filters.map((filter) => `<button class="filter-button ${state.gameFilter === filter ? "active" : ""}" data-filter="${escapeHtml(filter)}">${escapeHtml(filter)}</button>`).join("")}</div>
      <div class="games-grid">${filtered.map((game) => `<article class="game-card"><div class="game-top"><span class="game-symbol">${gameSymbols[game.category] || "✧"}</span><span class="state-pill ${game.state === "live" ? "live" : ""}">${stateNames[game.state] || "در برنامه ساخت"}</span></div><h4>${escapeHtml(game.title)}</h4><p>${escapeHtml(game.description)}</p><div class="game-bottom"><span>${modeNames[game.mode] || "ترکیبی"} · ${escapeHtml(game.category)}</span><button data-game="${escapeHtml(game.id)}">جزئیات</button></div></article>`).join("") || `<div class="empty-state">بازی‌ای با این مشخصات پیدا نشد.</div>`}</div>
    </section>`;
}

function renderMessenger() {
  return `
    <section class="page-intro"><div><h3>پیام‌رسان کایرو</h3><p>گفتگوی زنده لابی عمومی؛ ورود با همان حساب کاربری کایرو.</p></div><span class="live-pill"><i></i> لابی عمومی</span></section>
    <section class="chat-layout"><div class="content-card chat-panel"><div class="chat-head"><div><b>گفتگوی عمومی</b><small>پیام‌ها برای اعضای واردشده نمایش داده می‌شوند.</small></div><span id="chatStatus" class="chat-status">در حال اتصال...</span></div><div id="chatMessages" class="chat-messages"><div class="empty-state">در حال دریافت پیام‌ها...</div></div><form id="chatForm" class="chat-form"><input id="chatInput" maxlength="2000" autocomplete="off" placeholder="پیامت را بنویس..." required><button class="primary-button" type="submit">ارسال</button></form></div>
      <aside class="content-card chat-aside"><h4>فضای گفتگو</h4><p>این لابی، نقطه شروع پیام‌رسان است. ساخت گفتگوی خصوصی، گروه‌ها و کانال‌ها در مرحله بعد به همین حساب مشترک متصل می‌شود.</p><div class="chat-rule"></div><h4>قوانین گفتگو</h4><p>با احترام گفتگو کن، اطلاعات شخصی خودت یا دیگران را منتشر نکن و پیام‌های آزاردهنده را گزارش بده.</p></aside></section>`;
}

function renderSupport() {
  return `
    <section class="page-intro"><div><h3>حمایت از توسعه کایرو</h3><p>کمک به بهتر شدن بازی‌ها، پیام‌رسان و زیرساخت این مجموعه.</p></div><span class="live-pill"><i></i> حمایت شفاف</span></section>
    <section class="support-total"><span>مجموع حمایت‌های تأییدشده</span><strong id="supportTotal">در حال دریافت...</strong><small>مبالغ فقط پس از بررسی و تأیید در این بخش نمایش داده می‌شوند.</small></section>
    <section class="support-layout"><div class="content-card"><h3 style="font-size:14px;margin:0 0 14px">حمایت‌های ثبت‌شده</h3><div id="supportList" class="support-list"><div class="empty-state">در حال دریافت فهرست...</div></div></div>
      <div class="content-card"><h3 style="font-size:14px;margin:0 0 6px">ثبت درخواست حمایت</h3><p class="muted" style="font-size:10px;line-height:1.9;margin:0 0 15px">این فرم فقط درخواست را ثبت می‌کند و پرداخت آنلاین انجام نمی‌دهد.</p><form id="supportForm" class="form-stack"><label>مبلغ (تومان)<input name="amountToman" type="number" min="1000" max="1000000000" step="1000" placeholder="مثلاً ۵۰۰۰۰" required></label><label>پیام همراه (اختیاری)<textarea name="note" maxlength="240" placeholder="پیام کوتاه برای تیم کایرو..."></textarea></label><button class="primary-button full-button" type="submit">ثبت درخواست <span>←</span></button><p class="form-message" id="supportMessage"></p></form></div></section>`;
}

function renderProfile() {
  const user = state.user;
  return `
    <section class="page-intro"><div><h3>پروفایل کاربری</h3><p>اطلاعات حساب مشترک تو در تمام بخش‌های پلتفرم استفاده می‌شود.</p></div></section>
    <section class="content-card profile-card"><div class="profile-avatar">${escapeHtml((user.display_name || "K").slice(0, 1).toUpperCase())}</div><div><h3>${escapeHtml(user.display_name)}</h3><p>@${escapeHtml(user.username)} · عضو کایرو</p></div></section>
    <section class="profile-details"><div class="detail-box"><small>نام نمایشی</small><b>${escapeHtml(user.display_name)}</b></div><div class="detail-box"><small>شناسه کاربری</small><b>@${escapeHtml(user.username)}</b></div><div class="detail-box"><small>شناسه داخلی</small><b>#${Number(user.id).toLocaleString("fa-IR")}</b></div><div class="detail-box"><small>نوع حساب</small><b>حساب مشترک KAIRO HUB</b></div></section>`;
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[char]));
}

function bindViewEvents() {
  $$('[data-view]', $("#viewRoot")).forEach((button) => button.addEventListener("click", () => setView(button.dataset.view)));
  $$('[data-filter]', $("#viewRoot")).forEach((button) => button.addEventListener("click", () => { state.gameFilter = button.dataset.filter; renderView(); }));
  $$('[data-game]', $("#viewRoot")).forEach((button) => button.addEventListener("click", () => openGame(button.dataset.game)));
  const search = $("#gameSearch");
  if (search) search.addEventListener("input", (event) => { state.gameQuery = event.target.value; const cursor = event.target.selectionStart; renderView(); const next = $("#gameSearch"); next.focus(); next.setSelectionRange(cursor, cursor); });
  const supportForm = $("#supportForm");
  if (supportForm) supportForm.addEventListener("submit", submitSupport);
  const chatForm = $("#chatForm");
  if (chatForm) chatForm.addEventListener("submit", sendChatMessage);
}

function openGame(id) {
  const game = state.games.find((item) => item.id === id);
  if (!game) return;
  if (game.state !== "live") {
    showToast(`${game.title} در فهرست ۲۵گانه ثبت شده؛ موتور این بازی هنوز ساخته نشده است.`);
    return;
  }
  showToast(`بازی ${game.title} آماده اجراست.`);
}

async function loadGames() {
  const data = await api("/api/games");
  state.games = data.games || [];
}

async function loadSupport() {
  const data = await api("/api/support");
  state.support = data.items || [];
  const total = $("#supportTotal");
  if (total) total.textContent = `${Number(data.total || 0).toLocaleString("fa-IR")} تومان`;
  const list = $("#supportList");
  if (list) list.innerHTML = state.support.length ? state.support.map((item) => `<div class="support-item"><div><b>${escapeHtml(item.display_name)}</b><small>${escapeHtml(String(item.note || "حمایت از کایرو"))}</small></div><strong>${Number(item.amount_toman).toLocaleString("fa-IR")} تومان</strong></div>`).join("") : `<div class="empty-state">هنوز حمایت تأییدشده‌ای ثبت نشده است.</div>`;
}

async function submitSupport(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const button = $("button[type=submit]", form);
  const message = $("#supportMessage");
  button.disabled = true;
  message.textContent = "در حال ثبت درخواست...";
  try {
    const formData = new FormData(form);
    const data = await api("/api/support", { method: "POST", body: JSON.stringify({ amountToman: Number(formData.get("amountToman")), note: formData.get("note") }) });
    message.textContent = data.message;
    form.reset();
    showToast("درخواست حمایت ثبت شد.");
  } catch (error) { message.textContent = error.message; }
  finally { button.disabled = false; }
}

async function loadChatHistory() {
  const data = await api("/api/chat/history");
  const root = $("#chatMessages");
  if (!root) return;
  root.innerHTML = data.messages.length ? data.messages.map((message) => renderMessage(message)).join("") : `<div class="empty-state">هنوز پیامی در لابی نیست. اولین پیام را تو بفرست!</div>`;
  root.scrollTop = root.scrollHeight;
}

function renderMessage(message) {
  const mine = message.username && message.username === state.user.username;
  const time = message.created_at ? new Date(message.created_at.replace(" ", "T") + (message.created_at.endsWith("Z") ? "" : "Z")).toLocaleTimeString("fa-IR", { hour: "2-digit", minute: "2-digit" }) : "اکنون";
  return `<article class="message ${mine ? "mine" : ""}" data-message-id="${Number(message.id || 0)}"><b>${mine ? "شما" : escapeHtml(message.display_name || "کاربر")}</b><p>${escapeHtml(message.content)}</p><time>${time}</time></article>`;
}

function openChat() {
  if (state.socket && (state.socket.readyState === WebSocket.OPEN || state.socket.readyState === WebSocket.CONNECTING)) return;
  loadChatHistory().catch((error) => showToast(error.message));
  const status = $("#chatStatus");
  if (status) status.textContent = "در حال اتصال...";
  const protocol = location.protocol === "https:" ? "wss:" : "ws:";
  const socket = new WebSocket(`${protocol}//${location.host}/api/chat/socket`);
  state.socket = socket;
  socket.addEventListener("open", () => { if ($("#chatStatus")) $("#chatStatus").textContent = "متصل"; });
  socket.addEventListener("message", (event) => {
    let message;
    try { message = JSON.parse(event.data); } catch { return; }
    if (message.type !== "message") return;
    const root = $("#chatMessages");
    if (!root) return;
    if (root.querySelector(".empty-state")) root.innerHTML = "";
    root.insertAdjacentHTML("beforeend", renderMessage(message));
    root.scrollTop = root.scrollHeight;
  });
  socket.addEventListener("close", () => { if ($("#chatStatus")) $("#chatStatus").textContent = "قطع اتصال"; state.socket = null; });
  socket.addEventListener("error", () => { if ($("#chatStatus")) $("#chatStatus").textContent = "خطا در اتصال"; });
}

function sendChatMessage(event) {
  event.preventDefault();
  const input = $("#chatInput");
  const content = input.value.trim();
  if (!content) return;
  if (!state.socket || state.socket.readyState !== WebSocket.OPEN) { showToast("اتصال پیام‌رسان برقرار نیست؛ دوباره وارد بخش پیام‌رسان شو."); return; }
  state.socket.send(JSON.stringify({ type: "message", content }));
  input.value = "";
}

async function logout() {
  try { await api("/api/auth/logout", { method: "POST", body: "{}" }); } catch { /* The local view is still cleared. */ }
  if (state.socket) state.socket.close();
  state.socket = null;
  state.user = null;
  showAuth();
}

async function start() {
  try {
    const data = await api("/api/auth/me");
    if (!data.user) { showAuth(); return; }
    state.user = data.user;
    await loadGames();
    showApp();
  } catch (error) {
    showAuth();
    showToast(error.message);
  }
}

document.addEventListener("click", (event) => {
  const authTab = event.target.closest("[data-auth-mode]");
  if (authTab) setAuthMode(authTab.dataset.authMode);
  const viewButton = event.target.closest("[data-view]");
  if (viewButton && viewButton.closest(".topbar, .sidebar")) setView(viewButton.dataset.view);
});

$("#authForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const data = new FormData(form);
  const payload = { username: data.get("username"), password: data.get("password"), displayName: data.get("displayName") };
  const message = $("#authMessage");
  const button = $("#authSubmit");
  button.disabled = true;
  message.textContent = "در حال بررسی...";
  try {
    const result = await api(state.authMode === "register" ? "/api/auth/register" : "/api/auth/login", { method: "POST", body: JSON.stringify(payload) });
    state.user = result.user;
    await loadGames();
    showApp();
    showToast(`خوش آمدی ${state.user.display_name}!`);
  } catch (error) { message.textContent = error.message; }
  finally { button.disabled = false; }
});

$("#logoutButton").addEventListener("click", logout);
start();
