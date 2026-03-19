-- Visbase schema — paste this into Supabase SQL Editor and click Run

CREATE TABLE IF NOT EXISTS entities (
  id          TEXT PRIMARY KEY,
  type        TEXT NOT NULL CHECK (type IN ('note', 'person', 'event')),
  title       TEXT NOT NULL,
  body        TEXT NOT NULL DEFAULT '',
  event_date  TEXT,
  tags        TEXT[] NOT NULL DEFAULT '{}',
  created_at  TIMESTAMPTZ NOT NULL,
  updated_at  TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS links (
  id          TEXT PRIMARY KEY,
  from_id     TEXT NOT NULL REFERENCES entities(id) ON DELETE CASCADE,
  to_id       TEXT NOT NULL REFERENCES entities(id) ON DELETE CASCADE,
  created_at  TIMESTAMPTZ NOT NULL,
  UNIQUE (from_id, to_id)
);

CREATE TABLE IF NOT EXISTS board_nodes (
  entity_id   TEXT PRIMARY KEY REFERENCES entities(id) ON DELETE CASCADE,
  x           FLOAT NOT NULL,
  y           FLOAT NOT NULL,
  updated_at  TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS clumps (
  id          TEXT PRIMARY KEY,
  title       TEXT NOT NULL,
  entity_ids  TEXT[] NOT NULL DEFAULT '{}',
  created_at  TIMESTAMPTZ NOT NULL,
  updated_at  TIMESTAMPTZ NOT NULL
);

-- Disable RLS so the app works without login (personal use)
ALTER TABLE entities    DISABLE ROW LEVEL SECURITY;
ALTER TABLE links       DISABLE ROW LEVEL SECURITY;
ALTER TABLE board_nodes DISABLE ROW LEVEL SECURITY;
ALTER TABLE clumps      DISABLE ROW LEVEL SECURITY;
