use axum::{extract::State, http::StatusCode, Json};
use sqlx::PgPool;
use std::time::{SystemTime, UNIX_EPOCH};

use crate::models::{NewScore, ScoreEntry, ServerInfo};

pub async fn health(State(db): State<PgPool>) -> Result<&'static str, StatusCode> {
    sqlx::query("SELECT 1")
        .execute(&db)
        .await
        .map(|_| "ok")
        .map_err(|err| {
            eprintln!("health check failed: {err}");
            StatusCode::SERVICE_UNAVAILABLE
        })
}

pub async fn get_info() -> Json<ServerInfo> {
    let unix_time = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);

    Json(ServerInfo {
        service: "devops-rpi-web",
        version: std::env::var("APP_VERSION").unwrap_or_else(|_| "local".into()),
        hostname: std::env::var("HOSTNAME").unwrap_or_else(|_| "unknown".into()),
        unix_time,
    })
}

pub async fn list_scores(
    State(db): State<PgPool>,
) -> Result<Json<Vec<ScoreEntry>>, StatusCode> {
    let scores = sqlx::query_as::<_, ScoreEntry>(
        r#"
        SELECT id, player_name, score, lines, level,
               EXTRACT(EPOCH FROM created_at)::BIGINT AS created_at
        FROM scores
        ORDER BY score DESC, created_at ASC
        LIMIT 10
        "#,
    )
    .fetch_all(&db)
    .await
    .map_err(|err| {
        eprintln!("failed to list scores: {err}");
        StatusCode::INTERNAL_SERVER_ERROR
    })?;

    Ok(Json(scores))
}

pub async fn create_score(
    State(db): State<PgPool>,
    Json(payload): Json<NewScore>,
) -> Result<(StatusCode, Json<ScoreEntry>), StatusCode> {
    let name = payload.player_name.trim();
    if name.is_empty()
        || name.chars().count() > 20
        || payload.score < 0
        || payload.lines < 0
        || payload.level < 1
    {
        return Err(StatusCode::BAD_REQUEST);
    }

    let saved = sqlx::query_as::<_, ScoreEntry>(
        r#"
        INSERT INTO scores (player_name, score, lines, level)
        VALUES ($1, $2, $3, $4)
        RETURNING id, player_name, score, lines, level,
                  EXTRACT(EPOCH FROM created_at)::BIGINT AS created_at
        "#,
    )
    .bind(name)
    .bind(payload.score)
    .bind(payload.lines)
    .bind(payload.level)
    .fetch_one(&db)
    .await
    .map_err(|err| {
        eprintln!("failed to insert score: {err}");
        StatusCode::INTERNAL_SERVER_ERROR
    })?;

    Ok((StatusCode::CREATED, Json(saved)))
}
