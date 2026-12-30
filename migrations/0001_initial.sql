PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  display_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions(expires_at);

CREATE TABLE IF NOT EXISTS games (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT 'فکری',
  mode TEXT NOT NULL DEFAULT 'solo' CHECK (mode IN ('solo', 'multi', 'both')),
  max_players INTEGER NOT NULL DEFAULT 1,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS chat_messages (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  content TEXT NOT NULL CHECK (length(content) BETWEEN 1 AND 1200),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_chat_messages_created_at ON chat_messages(created_at DESC);

CREATE TABLE IF NOT EXISTS support_requests (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  message TEXT NOT NULL CHECK (length(message) BETWEEN 5 AND 1500),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'reviewing', 'approved', 'rejected')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_support_user_created ON support_requests(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS game_scores (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  game_id TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  score INTEGER NOT NULL DEFAULT 0 CHECK (score >= 0),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_game_scores_user_game ON game_scores(user_id, game_id, score DESC);

CREATE TABLE IF NOT EXISTS auth_attempts (
  bucket_key TEXT PRIMARY KEY,
  attempts INTEGER NOT NULL DEFAULT 0,
  window_started_at INTEGER NOT NULL,
  blocked_until INTEGER NOT NULL DEFAULT 0
);

INSERT INTO games (id, title, description, category, mode, max_players, sort_order) VALUES
('tic_tac_toe', 'دوز', 'یک بازی دونفره‌ی سریع و کلاسیک.', 'فکری', 'multi', 2, 1),
('connect_four', 'چهار در یک ردیف', 'چهار مهره را زودتر از حریف کنار هم قرار بده.', 'فکری', 'multi', 2, 2),
('gomoku', 'پنج‌تایی', 'پنج علامت یکسان را در یک ردیف بچین.', 'فکری', 'multi', 2, 3),
('reversi', 'ریورسی', 'با محاصره‌ی مهره‌های حریف صفحه را تصاحب کن.', 'فکری', 'multi', 2, 4),
('dots_boxes', 'نقطه و مربع', 'با وصل‌کردن نقطه‌ها مربع بساز.', 'فکری', 'multi', 2, 5),
('memory_cards', 'کارت‌های حافظه', 'جفت کارت‌های مشابه را پیدا کن.', 'حافظه', 'solo', 1, 6),
('reaction_test', 'آزمون واکنش', 'در لحظه‌ی مناسب واکنش نشان بده.', 'سرعتی', 'solo', 1, 7),
('math_race', 'مسابقه ریاضی', 'مسئله‌های کوتاه را سریع حل کن.', 'آموزشی', 'both', 4, 8),
('word_chain', 'زنجیره کلمات', 'با آخرین حرف کلمه‌ی قبلی کلمه بساز.', 'کلمه‌ای', 'multi', 4, 9),
('word_guess', 'حدس کلمه', 'کلمه‌ی پنهان را با راهنمایی‌ها حدس بزن.', 'کلمه‌ای', 'solo', 1, 10),
('color_match', 'تشخیص رنگ', 'رنگ درست را از میان گزینه‌ها پیدا کن.', 'سرعتی', 'solo', 1, 11),
('sequence_memory', 'حافظه ترتیبی', 'ترتیب نمایش داده‌شده را به خاطر بسپار.', 'حافظه', 'solo', 1, 12),
('number_order', 'مرتب‌سازی اعداد', 'اعداد را به ترتیب درست انتخاب کن.', 'آموزشی', 'solo', 1, 13),
('puzzle_15', 'پازل پانزده', 'قطعه‌ها را مرتب کن تا تصویر کامل شود.', 'فکری', 'solo', 1, 14),
('maze_runner', 'هزارتو', 'راه خروج از مسیر پیچ‌درپیچ را پیدا کن.', 'آرکید', 'solo', 1, 15),
('snake', 'مار', 'مار را هدایت کن و امتیاز جمع کن.', 'آرکید', 'solo', 1, 16),
('ping_pong', 'پینگ‌پنگ', 'توپ را از سمت حریف عبور بده.', 'ورزشی', 'both', 2, 17),
('air_hockey', 'هاکی روی میز', 'در یک زمین کوچک امتیاز بگیر.', 'ورزشی', 'multi', 2, 18),
('car_race', 'مسابقه ماشین', 'در مسیر حرکت کن و از موانع دوری کن.', 'آرکید', 'solo', 1, 19),
('bowling', 'بولینگ', 'با پرتاب دقیق امتیاز بیشتری بگیر.', 'ورزشی', 'both', 4, 20),
('ludo', 'منچ', 'مهره‌هایت را به خانه برسان.', 'فکری', 'multi', 4, 21),
('checkers', 'چکرز', 'مهره‌های حریف را با حرکت‌های حساب‌شده بگیر.', 'فکری', 'multi', 2, 22),
('chess', 'شطرنج', 'با برنامه‌ریزی حریف را مات کن.', 'فکری', 'multi', 2, 23),
('sudoku', 'سودوکو', 'جدول اعداد را بدون تکرار کامل کن.', 'آموزشی', 'solo', 1, 24),
('tile_match', 'جورچین کاشی', 'کاشی‌های مشابه را پیدا و جفت کن.', 'حافظه', 'solo', 1, 25)
ON CONFLICT(id) DO NOTHING;
