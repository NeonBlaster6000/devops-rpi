mod db;
mod handlers;
mod models;

use axum::{routing::get, Router};
use tokio::signal;
use tower_http::services::{ServeDir, ServeFile};

#[tokio::main]
async fn main() {
    let pool = db::init_pool().await;
    let static_dir =
        std::env::var("STATIC_DIR").unwrap_or_else(|_| "./frontend/dist/frontend/browser".into());

    let spa = ServeDir::new(&static_dir)
        .fallback(ServeFile::new(format!("{static_dir}/index.html")));

    let app = Router::new()
        .route("/health", get(handlers::health))
        .route("/api/info", get(handlers::get_info))
        .route(
            "/api/scores",
            get(handlers::list_scores).post(handlers::create_score),
        )
        .fallback_service(spa)
        .with_state(pool);

    let listener = tokio::net::TcpListener::bind("0.0.0.0:8000")
        .await
        .expect("Failed to bind port 8000");

    println!("Listening on http://0.0.0.0:8000 (serving {static_dir})");
    axum::serve(listener, app)
        .with_graceful_shutdown(shutdown_signal())
        .await
        .expect("Server error");
}

async fn shutdown_signal() {
    let ctrl_c = async {
        signal::ctrl_c()
            .await
            .expect("Failed to install Ctrl+C handler");
    };

    #[cfg(unix)]
    let terminate = async {
        signal::unix::signal(signal::unix::SignalKind::terminate())
            .expect("Failed to install SIGTERM handler")
            .recv()
            .await;
    };

    #[cfg(not(unix))]
    let terminate = std::future::pending::<()>();

    tokio::select! {
        _ = ctrl_c => {},
        _ = terminate => {},
    }
    println!("Shutting down cleanly...");
}
