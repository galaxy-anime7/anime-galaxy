-- مجرة الأنمي: جداول كتالوج الأنميات والأفلام فقط.
-- آمن لإعادة التشغيل: لا يحذف أو يغيّر أي جدول موجود.
-- لا يتضمن جدول episodes ولا ينفّذ أي حذف للبيانات.

CREATE TABLE IF NOT EXISTS anime (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title_ar TEXT NOT NULL,
  title_original TEXT,
  synopsis TEXT,
  genres TEXT DEFAULT '[]',
  release_year INTEGER,
  cover_url TEXT,
  rating REAL DEFAULT 0,
  status TEXT DEFAULT 'unknown',
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS movies (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title_ar TEXT NOT NULL,
  title_original TEXT,
  synopsis TEXT,
  genres TEXT DEFAULT '[]',
  release_year INTEGER,
  cover_url TEXT,
  rating REAL DEFAULT 0,
  runtime_minutes INTEGER,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_anime_title_ar ON anime(title_ar);
CREATE INDEX IF NOT EXISTS idx_anime_release_year ON anime(release_year);
CREATE INDEX IF NOT EXISTS idx_movies_title_ar ON movies(title_ar);
CREATE INDEX IF NOT EXISTS idx_movies_release_year ON movies(release_year);
