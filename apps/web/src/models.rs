use serde::{Deserialize, Serialize};
use sqlx::FromRow;

#[derive(Serialize)]
pub struct ServerInfo {
    pub service: &'static str,
    pub version: String,
    pub hostname: String,
    pub unix_time: u64,
}

#[derive(Serialize, FromRow)]
pub struct ScoreEntry {
    pub id: i32,
    pub player_name: String,
    pub score: i32,
    pub lines: i32,
    pub level: i32,
    pub created_at: i64,
}

#[derive(Deserialize)]
pub struct NewScore {
    pub player_name: String,
    pub score: i32,
    pub lines: i32,
    pub level: i32,
}
