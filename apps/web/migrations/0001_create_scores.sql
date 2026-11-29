CREATE TABLE IF NOT EXISTS scores (
    id SERIAL PRIMARY KEY,
    player_name VARCHAR(20) NOT NULL,
    score INTEGER NOT NULL CHECK (score >= 0),
    lines INTEGER NOT NULL CHECK (lines >= 0),
    level INTEGER NOT NULL CHECK (level >= 1),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_scores_top
    ON scores (score DESC, created_at ASC);
