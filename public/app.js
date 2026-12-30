const state = {
  user: null,
  view: "home",
  games: [],
  chatTimer: null,
  toastTimer: null,
  gameQuery: "",
  gameCategory: "همه"
};

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const categories = ["همه", "فکری", "حافظه", "سرعتی", "آموزشی", "کلمه‌ای", "آرکید", "ورزشی"];
const gameSymbols = {
  فکری: "♟", حافظه: "▦", سرعتی: "ϟ", آموزشی: "∑", "کلمه‌ای": "Aa", آرکید: "✦", ورزشی: "◉"
};
const modeNames = { solo: "تک‌نفره", multi: "چندنفره", both: "هر دو حالت" };

async function api(path, options = {}) {
  const response = await fetch(path, {
    credentials: "same-origin",
    ...options,
    headers: {
      ...(options.body ? { "content-type": "application/json" } : {}),
      ...(options.headers || {})
    }
  });
  let data;
  try { data = await response.json(); } catch { data = { ok: false, error: "پاسخ سرور قابل خواندن نیست." }; }
  if (!response.ok || data.ok === false) throw new Error(data.error || "درخواست ناموفق بود.");
  return data;
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}

function toast(message) {
  const node = $("#toast");
  node.textContent = message;
  node.classList.add("show");
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => node.classList.remove("show"), 3100);
}

function authMessage(message = "") {
  $("#authMessage").textContent = message;
}

function setAuthMode(mode) {
  const registerMode = mode === "register";
  $$("[data-auth-mode]").forEach((button) => button.classList.toggle("active", button.dataset.authMode === mode));
  $("#displayNameWrap").classList.toggle("hidden", !registerMode);
  $("#passwordInput").setAttribute("autocomplete", registerMode ? "new-password" : "current-password");
  $("#authSubmit").innerHTML = registerMode ? "ساخت حساب <span>←</span>" : "ورود به حساب <span>←</span>";
  state.authMode = mode;
  authMessage("");
}

function showAuth() {
  clearInterval(state.chatTimer);
  state.chatTimer = null;
  state.user = null;
  $("#appShell").classList.add("hidden");
  $("#authScreen").classList.remove("hidden");
  $("#passwordInput").value = "";
  $("#usernameInput").value = "";
  $("#displayNameInput").value = "";
  setAuthMode("login");
}

function showApp(user) {
  state.user = user;
  $("#authScreen").classList.add("hidden");
  $("#appShell").classList.remove("hidden");
  $("#topDisplayName").textContent = user.display_name;
  $("#topUsername").textContent = `@${user.username}`;
  $("#topAvatar").textContent = (user.display_name || "K").trim().slice(0, 1).toUpperCase();
  navigate("home");
  loadGames();
}

function navigate(view) {
  state.view = view;
  clearInterval(state.chatTimer);
  state.chatTimer = null;
  $$("[data-view]").forEach((button) => button.classList.toggle("active", button.dataset.view === view));
  const titles = { home: "خانه", games: "مرکز بازی", chat: "لابی عمومی", support: "حمایت از کایرو", profile: "پروفایل من" };
  $("#pageTitle").textContent = titles[view] || "KAIRO HUB";
  if (view === "home") renderHome();
  if (view === "games") renderGames();
  if (view === "chat") renderChat();
  if (view === "support") renderSupport();
  if (view === "profile") renderProfile();
}

async function loadGames() {
  try {
    const data = await api("/api/games");
    state.games = data.games || [];
    if (state.view === "games") renderGames();
    if (state.view === "home") renderHome();
  } catch (err) {
    toast(err.message);
  }
}

function renderHome() {
  const gamesCount = state.games.length || 25;
  $("#viewRoot").innerHTML = `
    <section class="hero">
      <div class="hero-copy">
        <span class="hero-tag">WELCOME TO YOUR HUB</span>
        <h1>به دنیای <span>KAIRO</span> خوش آمدی</h1>
        <p>یک حساب کاربری برای بازی، گفت‌وگو و تجربه‌های تازه. مسیر بعدی را از همین‌جا شروع کن.</p>
      </div>
      <div class="hero-orb" aria-hidden="true"></div>
    </section>
    <div class="section-heading"><div><h3>فضاهای کایرو</h3><p>بخش موردنظرت را انتخاب کن.</p></div></div>
    <section class="feature-grid">
      <article class="feature-card"><div class="feature-icon icon-games">▦</div><h4>مرکز بازی</h4><p>${gamesCount} عنوان بازی در کاتالوگ کایرو؛ بازی موردعلاقه‌ات را پیدا کن.</p><button type="button" data-jump="games">مشاهده بازی‌ها ←</button></article>
      <article class="feature-card"><div class="feature-icon icon-chat">◌</div><h4>لابی عمومی</h4><p>در فضای عمومی کایرو پیام بفرست و با دیگر کاربران گفت‌وگو کن.</p><button type="button" data-jump="chat">ورود به لابی ←</button></article>
      <article class="feature-card"><div class="feature-icon icon-support">✧</div><h4>حمایت از کایرو</h4><p>پیشنهادها و درخواست‌های حمایتت را برای تیم کایرو بفرست.</p><button type="button" data-jump="support">ثبت درخواست ←</button></article>
    </section>
    <section class="stats-grid">
      <article class="stat-card"><span>بازی‌های کاتالوگ</span><strong>${gamesCount}</strong><small>فهرست اولیه آماده است</small></article>
      <article class="stat-card"><span>حساب فعال</span><strong>۱</strong><small>${escapeHtml(state.user.display_name)}</small></article>
      <article class="stat-card"><span>فضای عمومی</span><strong>آنلاین</strong><small>پیام‌ها در دیتابیس ذخیره می‌شوند</small></article>
    </section>`;
  $$('[data-jump]').forEach((button) => button.addEventListener("click", () => navigate(button.dataset.jump)));
}

function renderGames() {
  const filtered = state.games.filter((game) => {
    const matchesCategory = state.gameCategory === "همه" || game.category === state.gameCategory;
    const query = state.gameQuery.trim().toLocaleLowerCase("fa");
    const matchesQuery = !query || `${game.title} ${game.description}`.toLocaleLowerCase("fa").includes(query);
    return matchesCategory && matchesQuery;
  });
  $("#viewRoot").innerHTML = `
    <section class="content-card">
      <div class="page-intro"><div><h3>مرکز بازی کایرو</h3><p>فهرست بازی‌ها از دیتابیس D1 دریافت می‌شود.</p></div><span class="state-pill live">${state.games.length} بازی ثبت‌شده</span></div>
      <div class="toolbar"><input id="gameSearch" class="search-box" type="search" placeholder="جست‌وجوی بازی..." value="${escapeHtml(state.gameQuery)}" aria-label="جست‌وجوی بازی"><select id="gameCategory" class="select-box" aria-label="دسته‌بندی">${categories.map((category) => `<option value="${escapeHtml(category)}" ${state.gameCategory === category ? "selected" : ""}>${escapeHtml(category)}</option>`).join("")}</select></div>
      <div id="gamesGrid" class="games-grid">${filtered.length ? filtered.map((game) => `
        <article class="game-card">
          <div class="game-top"><span class="game-symbol">${gameSymbols[game.category] || "✦"}</span><span class="state-pill">${escapeHtml(modeNames[game.mode] || "تک‌نفره")}</span></div>
          <h4>${escapeHtml(game.title)}</h4><p>${escapeHtml(game.description)}</p>
          <div class="game-bottom"><span>${escapeHtml(game.category)} · تا ${Number(game.max_players)} نفر</span><button type="button" data-game="${escapeHtml(game.id)}">جزئیات</button></div>
        </article>`).join("") : `<div class="empty-state">بازی‌ای با این مشخصات پیدا نشد.</div>`}</div>
      <p class="tiny muted">در این نسخه، کاتالوگ و اتصال دیتابیس فعال است؛ اجرای کامل بازی‌ها در به‌روزرسانی‌های بعدی اضافه می‌شود.</p>
    </section>`;
  $("#gameSearch").addEventListener("input", (event) => { state.gameQuery = event.target.value; renderGames(); const input = $("#gameSearch"); input.focus(); input.setSelectionRange(input.value.length, input.value.length); });
  $("#gameCategory").addEventListener("change", (event) => { state.gameCategory = event.target.value; renderGames(); });
  $$('[data-game]').forEach((button) => button.addEventListener("click", () => {
    const game = state.games.find((item) => item.id === button.dataset.game);
    if (game) toast(`${game.title}: کاتالوگ متصل است؛ اجرای این بازی در مرحله بعد ساخته می‌شود.`);
  }));
}

function renderChat() {
  $("#viewRoot").innerHTML = `
    <section class="chat-layout">
      <div class="content-card chat-panel">
        <div class="chat-head"><div><b>لابی عمومی کایرو</b><small>پیام‌ها در دیتابیس ذخیره می‌شوند.</small></div><span class="chat-status">● متصل</span></div>
        <div id="chatMessages" class="chat-messages"><div class="loading">در حال دریافت پیام‌ها...</div></div>
        <form id="chatForm" class="chat-form"><input id="chatInput" type="text" maxlength="1200" autocomplete="off" placeholder="پیامت را بنویس..." aria-label="متن پیام"><button class="primary-button" type="submit">ارسال</button></form>
      </div>
      <aside class="content-card chat-aside"><h4>قوانین لابی</h4><p>با احترام گفت‌وگو کن. از ارسال اطلاعات خصوصی، رمز عبور یا محتوای آزاردهنده خودداری کن.</p><div class="chat-rule"></div><p>این نسخه فقط لابی عمومی دارد. گفت‌وگوی خصوصی، گروه‌ها و کانال‌ها در مراحل بعد توسعه داده می‌شوند.</p></aside>
    </section>`;
  refreshChat();
  state.chatTimer = setInterval(refreshChat, 5000);
  $("#chatForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const input = $("#chatInput");
    const content = input.value.trim();
    if (!content) return;
    const button = event.submitter;
    if (button) button.disabled = true;
    try {
      await api("/api/chat", { method: "POST", body: JSON.stringify({ content }) });
      input.value = "";
      await refreshChat();
    } catch (err) { toast(err.message); }
    finally { if (button) button.disabled = false; input.focus(); }
  });
}

async function refreshChat() {
  if (state.view !== "chat") return;
  const container = $("#chatMessages");
  if (!container) return;
  try {
    const data = await api("/api/chat?limit=80");
    const messages = data.messages || [];
    if (!messages.length) {
      container.innerHTML = '<div class="empty-state">هنوز پیامی در لابی نیست. اولین پیام را تو بفرست!</div>';
      return;
    }
    container.innerHTML = messages.map((message) => {
      const mine = message.username === state.user.username;
      const date = new Date(`${message.created_at.replace(" ", "T")}Z`);
      const time = Number.isNaN(date.getTime()) ? "" : date.toLocaleTimeString("fa-IR", { hour: "2-digit", minute: "2-digit" });
      return `<article class="message ${mine ? "mine" : ""}"><b>${escapeHtml(message.display_name)} · @${escapeHtml(message.username)}</b><p>${escapeHtml(message.content)}</p><time>${escapeHtml(time)}</time></article>`;
    }).join("");
    container.scrollTop = container.scrollHeight;
  } catch (err) {
    container.innerHTML = `<div class="empty-state">${escapeHtml(err.message)}</div>`;
  }
}

async function renderSupport() {
  $("#viewRoot").innerHTML = `
    <section class="support-total"><span>پشتیبانی و پیشنهادها</span><strong>ساخت آینده با کمک شما</strong><small>این فرم فقط درخواست ثبت می‌کند و پرداخت مالی انجام نمی‌دهد.</small></section>
    <section class="support-layout">
      <div class="content-card"><div class="page-intro"><div><h3>ارسال درخواست</h3><p>نظر، پیشنهاد یا پیام خود را برای تیم کایرو بنویس.</p></div></div>
        <form id="supportForm" class="form-stack"><label>متن درخواست<textarea id="supportMessage" maxlength="1500" required placeholder="پیام شما برای تیم KAIRO..."></textarea></label><button class="primary-button" type="submit">ثبت درخواست</button></form>
      </div>
      <aside class="content-card"><h4>درخواست‌های من</h4><div id="mySupport" class="support-list"><div class="loading">در حال دریافت...</div></div></aside>
    </section>`;
  loadSupportRequests();
  $("#supportForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const message = $("#supportMessage").value.trim();
    const button = event.submitter;
    if (button) button.disabled = true;
    try {
      await api("/api/support", { method: "POST", body: JSON.stringify({ message }) });
      $("#supportMessage").value = "";
      toast("درخواستت با موفقیت ثبت شد.");
      await loadSupportRequests();
    } catch (err) { toast(err.message); }
    finally { if (button) button.disabled = false; }
  });
}

async function loadSupportRequests() {
  const container = $("#mySupport");
  if (!container) return;
  try {
    const data = await api("/api/support");
    const items = data.requests || [];
    container.innerHTML = items.length ? items.map((item) => `
      <article class="support-item"><div><b>${escapeHtml(item.message.slice(0, 55))}${item.message.length > 55 ? "…" : ""}</b><small>${escapeHtml(item.created_at)}</small></div><strong>${escapeHtml(item.status)}</strong></article>`).join("") : '<div class="empty-state">هنوز درخواستی ثبت نکرده‌ای.</div>';
  } catch (err) { container.innerHTML = `<div class="empty-state">${escapeHtml(err.message)}</div>`; }
}

function renderProfile() {
  const user = state.user;
  $("#viewRoot").innerHTML = `
    <section class="content-card profile-card"><div class="profile-avatar">${escapeHtml((user.display_name || "K").slice(0, 1).toUpperCase())}</div><div><h3>${escapeHtml(user.display_name)}</h3><p>@${escapeHtml(user.username)}</p></div></section>
    <section class="profile-details"><article class="detail-box"><small>نام نمایشی</small><b>${escapeHtml(user.display_name)}</b></article><article class="detail-box"><small>نام کاربری</small><b>@${escapeHtml(user.username)}</b></article><article class="detail-box"><small>شناسه حساب</small><b>${escapeHtml(user.id)}</b></article><article class="detail-box"><small>وضعیت</small><b>حساب فعال</b></article></section>
    <p class="notice" style="margin-top:14px">در این نسخه، اطلاعات حساب از سرور دریافت می‌شود و نشست ورود در کوکی امن و دیتابیس نگهداری می‌شود.</p>`;
}

function bindEvents() {
  $$('[data-auth-mode]').forEach((button) => button.addEventListener("click", () => setAuthMode(button.dataset.authMode)));
  $$("[data-view]").forEach((button) => button.addEventListener("click", () => navigate(button.dataset.view)));

  $("#authForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    authMessage("");
    const button = $("#authSubmit");
    button.disabled = true;
    try {
      const payload = {
        username: $("#usernameInput").value.trim(),
        password: $("#passwordInput").value
      };
      let data;
      if (state.authMode === "register") {
        payload.displayName = $("#displayNameInput").value.trim() || payload.username;
        data = await api("/api/register", { method: "POST", body: JSON.stringify(payload) });
      } else {
        data = await api("/api/login", { method: "POST", body: JSON.stringify(payload) });
      }
      showApp(data.user);
      toast(state.authMode === "register" ? "حساب کایرو ساخته شد." : "با موفقیت وارد شدی.");
    } catch (err) { authMessage(err.message); }
    finally { button.disabled = false; }
  });

  $("#logoutButton").addEventListener("click", async () => {
    try { await api("/api/logout", { method: "POST", body: "{}" }); }
    catch (err) { toast(err.message); }
    showAuth();
  });
}

function initLocalizedButtonPress() {
  let hoveredButton = null;

  const getButton = (target) => target instanceof Element ? target.closest("button") : null;
  const setPointerSpot = (button, event) => {
    const rect = button.getBoundingClientRect();
    const x = Math.max(0, Math.min(rect.width, event.clientX - rect.left));
    const y = Math.max(0, Math.min(rect.height, event.clientY - rect.top));
    button.style.setProperty("--press-x", `${x}px`);
    button.style.setProperty("--press-y", `${y}px`);
    button.classList.add("localized-press");
  };

  document.addEventListener("pointermove", (event) => {
    if (event.pointerType !== "mouse") return;
    const button = getButton(event.target);
    if (hoveredButton && hoveredButton !== button) {
      hoveredButton.classList.remove("is-hovered", "is-pressed");
    }
    hoveredButton = button;
    if (!button) return;
    setPointerSpot(button, event);
    button.classList.add("is-hovered");
  }, { passive: true });

  document.addEventListener("pointerout", (event) => {
    const button = getButton(event.target);
    if (!button || button.contains(event.relatedTarget)) return;
    button.classList.remove("is-hovered", "is-pressed");
    if (hoveredButton === button) hoveredButton = null;
  });

  document.addEventListener("pointerdown", (event) => {
    if (event.pointerType !== "mouse") return;
    const button = getButton(event.target);
    if (!button || button.disabled) return;
    setPointerSpot(button, event);
    button.classList.add("is-hovered", "is-pressed");
    hoveredButton = button;
  });

  const release = () => {
    document.querySelectorAll("button.is-pressed").forEach((button) => button.classList.remove("is-pressed"));
  };
  document.addEventListener("pointerup", release);
  document.addEventListener("pointercancel", release);
  window.addEventListener("blur", release);
}

async function start() {
  initLocalizedButtonPress();
  bindEvents();
  try {
    const data = await api("/api/me");
    showApp(data.user);
  } catch {
    showAuth();
  }
}

start();
