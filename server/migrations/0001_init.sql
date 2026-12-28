-- Fitnie server schema (Cloudflare D1 / SQLite)
CREATE TABLE users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  salt TEXT NOT NULL,
  hash TEXT NOT NULL,
  seq INTEGER NOT NULL DEFAULT 0,          -- last sequence number handed out to this user's docs
  tz TEXT NOT NULL DEFAULT 'Asia/Bangkok',
  created INTEGER NOT NULL,
  fails INTEGER NOT NULL DEFAULT 0,
  lock_until INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  device TEXT,
  created INTEGER NOT NULL,
  last_seen INTEGER NOT NULL
);
CREATE INDEX sessions_user ON sessions(user_id);
-- every document of a user (profile, settings, food entries, activities, body logs ...), newest write wins
CREATE TABLE docs (
  user_id TEXT NOT NULL,
  id TEXT NOT NULL,
  type TEXT NOT NULL,
  data TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted INTEGER NOT NULL DEFAULT 0,
  seq INTEGER NOT NULL,
  PRIMARY KEY (user_id, id)
);
CREATE INDEX docs_seq ON docs(user_id, seq);
-- barcode products shared by everyone: Open Food Facts cache + products people added from labels.
-- source: off = Open Food Facts, user = typed in, ai = read from a label photo, miss = not found (re-checked later)
CREATE TABLE products (
  code TEXT PRIMARY KEY,
  name TEXT NOT NULL DEFAULT '',
  brand TEXT NOT NULL DEFAULT '',
  serving TEXT NOT NULL DEFAULT '',
  serving_g REAL NOT NULL DEFAULT 0,
  kcal REAL NOT NULL DEFAULT 0,           -- per serving
  protein REAL NOT NULL DEFAULT 0,
  carb REAL NOT NULL DEFAULT 0,
  fat REAL NOT NULL DEFAULT 0,
  sugar REAL NOT NULL DEFAULT 0,
  sodium REAL NOT NULL DEFAULT 0,         -- mg
  image TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL,
  added_by TEXT,
  updated INTEGER NOT NULL
);
-- AI calls per user per day (daily limit + token count for the cost estimate)
CREATE TABLE ai_usage (
  user_id TEXT NOT NULL,
  day TEXT NOT NULL,
  n INTEGER NOT NULL DEFAULT 0,
  in_tok INTEGER NOT NULL DEFAULT 0,
  out_tok INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, day)
);
CREATE INDEX ai_usage_day ON ai_usage(day);
