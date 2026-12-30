CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  display_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions(expires_at);

CREATE TABLE IF NOT EXISTS games (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  mode TEXT NOT NULL CHECK (mode IN ('solo', 'multi', 'both')),
  description TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'planned' CHECK (state IN ('planned', 'building', 'live')),
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS chat_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  room_id TEXT NOT NULL DEFAULT 'lobby',
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  content TEXT NOT NULL CHECK (length(content) BETWEEN 1 AND 2000),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_chat_room_created ON chat_messages(room_id, id DESC);

CREATE TABLE IF NOT EXISTS support_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  amount_toman INTEGER NOT NULL CHECK (amount_toman > 0),
  note TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_support_status_created ON support_requests(status, id DESC);

CREATE TABLE IF NOT EXISTS game_scores (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  game_id TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  score INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_game_scores_game_score ON game_scores(game_id, score DESC);

INSERT OR IGNORE INTO games (id, title, category, mode, description, state, sort_order) VALUES
('tic-tac-toe', 'دوز', 'بردی', 'multi', 'یک رقابت سریع و دونفره برای فکر کردن چند حرکت جلوتر.', 'building', 1),
('connect-four', 'چهار در خط', 'بردی', 'multi', 'چهار مهره را زودتر از رقیب در یک خط قرار بده.', 'planned', 2),
('gomoku', 'پنج‌تا پشت‌سرهم', 'بردی', 'multi', 'با چیدن مهره‌ها یک ردیف پنج‌تایی بساز.', 'planned', 3),
('reversi', 'ریورسی', 'بردی', 'multi', 'با محاصره مهره‌های حریف، صفحه را به رنگ خودت دربیاور.', 'planned', 4),
('dots-boxes', 'نقطه و مربع', 'بردی', 'multi', 'خط بکش، مربع کامل کن و امتیاز بگیر.', 'planned', 5),
('memory-cards', 'حافظه تصویری', 'فکری', 'both', 'جفت کارت‌های یکسان را پیدا کن و حافظه‌ات را بسنج.', 'planned', 6),
('reaction', 'سرعت واکنش', 'سرعتی', 'both', 'در لحظه مناسب واکنش نشان بده و رکوردت را ثبت کن.', 'planned', 7),
('color-match', 'تطبیق رنگ', 'فکری', 'both', 'رنگ‌ها را سریع و دقیق با الگوی درست هماهنگ کن.', 'planned', 8),
('math-race', 'مسابقه ریاضی', 'آموزشی', 'both', 'مسئله‌های کوتاه را حل کن و امتیاز جمع کن.', 'planned', 9),
('word-chain', 'زنجیره کلمات', 'کلمه‌ای', 'multi', 'با آخرین حرف کلمه قبلی، کلمه تازه بساز.', 'planned', 10),
('word-guess', 'حدس کلمه', 'کلمه‌ای', 'both', 'با راهنمایی‌های کوتاه، کلمه مخفی را کشف کن.', 'planned', 11),
('sliding-puzzle', 'پازل لغزشی', 'فکری', 'both', 'قطعه‌ها را مرتب کن تا تصویر یا عدد کامل شود.', 'planned', 12),
('sudoku', 'سودوکو', 'فکری', 'solo', 'خانه‌ها را با اعداد درست و بدون تکرار پر کن.', 'planned', 13),
('2048', '۲۰۴۸', 'فکری', 'solo', 'کاشی‌های هم‌عدد را ترکیب کن و به عدد هدف برس.', 'planned', 14),
('snake', 'مار', 'آرکید', 'solo', 'در یک زمین کلاسیک حرکت کن و رکورد تازه بساز.', 'planned', 15),
('pong', 'پونگ', 'آرکید', 'both', 'توپ را با زمان‌بندی درست از کنار حریف عبور بده.', 'planned', 16),
('air-hockey', 'ایرهاکی', 'ورزشی', 'both', 'در یک میز هاکی مجازی امتیاز بگیر.', 'planned', 17),
('ping-pong', 'تنیس روی میز', 'ورزشی', 'both', 'توپ را برگردان و در رالی‌ها پیروز شو.', 'planned', 18),
('ludo', 'منچ', 'بردی', 'multi', 'مهره‌ها را به خانه برسان و با دوستانت رقابت کن.', 'planned', 19),
('chess', 'شطرنج', 'بردی', 'both', 'در یک بازی کلاسیک، حرکت بعدی را هوشمندانه انتخاب کن.', 'planned', 20),
('checkers', 'چکرز', 'بردی', 'both', 'مهره‌های حریف را با حرکت‌های حساب‌شده بگیر.', 'planned', 21),
('car-race', 'مسابقه ماشین', 'آرکید', 'both', 'در پیست خیالی از موانع عبور کن و رکورد بزن.', 'planned', 22),
('bowling', 'بولینگ', 'ورزشی', 'both', 'با تنظیم زاویه و قدرت، بیشترین پین را بینداز.', 'planned', 23),
('maze', 'هزارتو', 'فکری', 'both', 'مسیر خروج را پیدا کن و زمانت را بهتر کن.', 'planned', 24),
('team-quiz', 'مسابقه اطلاعات', 'آموزشی', 'multi', 'در گروه یا دونفره به پرسش‌های سرگرم‌کننده جواب بده.', 'planned', 25);
