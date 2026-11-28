PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS anime (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS episodes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  anime_id INTEGER NOT NULL REFERENCES anime(id) ON DELETE CASCADE,
  season_number INTEGER NOT NULL CHECK (season_number > 0),
  episode_number INTEGER NOT NULL CHECK (episode_number > 0),
  title TEXT NOT NULL,
  original_filename TEXT NOT NULL,
  stream_uid TEXT NOT NULL UNIQUE,
  upload_status TEXT NOT NULL DEFAULT 'processing'
    CHECK (upload_status IN ('pending_upload', 'processing', 'ready', 'error')),
  stream_state TEXT,
  processing_percent REAL NOT NULL DEFAULT 0,
  error_code TEXT,
  error_message TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (anime_id, season_number, episode_number)
);

CREATE INDEX IF NOT EXISTS idx_episodes_ready
  ON episodes(upload_status, anime_id, season_number, episode_number);
