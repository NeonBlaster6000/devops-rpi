export interface ScoreEntry {
  id: number;
  player_name: string;
  score: number;
  lines: number;
  level: number;
  created_at: number;
}

export interface NewScore {
  player_name: string;
  score: number;
  lines: number;
  level: number;
}
