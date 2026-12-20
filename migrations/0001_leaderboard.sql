CREATE TABLE IF NOT EXISTS players (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
);

CREATE TABLE IF NOT EXISTS runs (
  id TEXT PRIMARY KEY,
  cup_id TEXT NOT NULL,
  player_id TEXT NOT NULL REFERENCES players(id),
  started_at INTEGER NOT NULL,
  ended_at INTEGER,
  status TEXT NOT NULL CHECK (status IN ('pending', 'complete')),
  coins INTEGER,
  distance INTEGER
);

CREATE INDEX IF NOT EXISTS runs_player_cup ON runs(player_id, cup_id);
CREATE INDEX IF NOT EXISTS runs_cup_score ON runs(cup_id, status, coins DESC, distance DESC);
