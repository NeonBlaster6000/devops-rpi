#!/usr/bin/env bash
set -euo pipefail
umask 077

REPO_DIR="${HOME}/devops-rpi"
BACKUP_ROOT="${HOME}/backups/devops-rpi"
STAMP="$(date +%Y-%m-%d_%H%M%S)"
TARGET_DIR="${BACKUP_ROOT}/${STAMP}"
RETENTION_DAYS=14

mkdir -p "${TARGET_DIR}"
echo "[$(date -Is)] Starting backup to ${TARGET_DIR}"

# 1. Logical PostgreSQL dumps (safe while databases are running)
for db_container in web-db linkding-db; do
  echo "Dumping PostgreSQL container: ${db_container}"
  docker exec "${db_container}" sh -c \
    'pg_dump --no-owner --no-privileges -U "${POSTGRES_USER:-postgres}" -d "${POSTGRES_DB:-${POSTGRES_USER:-postgres}}"' \
    | gzip -9 > "${TARGET_DIR}/${db_container}.sql.gz"
done

# 2. Stateful Docker volume archives (owned by current user with 600 perms)
VOLUMES=(
  auth_authelia_data
  bookmarks_linkding_data
  monitoring_grafana_data
  files_copyparty_data
  files_copyparty_state
)

for vol in "${VOLUMES[@]}"; do
  echo "Archiving Docker volume: ${vol}"
  docker run --rm \
    -e VOL="${vol}" \
    -e HOST_UID="$(id -u)" \
    -e HOST_GID="$(id -g)" \
    -v "${vol}:/data:ro" \
    -v "${TARGET_DIR}:/backup" \
    alpine:3.21 \
    sh -c 'tar -czf "/backup/${VOL}.tar.gz" -C /data . && chown "${HOST_UID}:${HOST_GID}" "/backup/${VOL}.tar.gz" && chmod 600 "/backup/${VOL}.tar.gz"'
done

# 3. Untracked local secrets and .env files
mapfile -t SECRET_PATHS < <(
  cd "${REPO_DIR}" && find . -maxdepth 3 \( -name '.env' -o -path './auth/secrets' \) | sed 's|^\./||' | sort
)
if [ "${#SECRET_PATHS[@]}" -gt 0 ]; then
  echo "Archiving secrets and .env files: ${SECRET_PATHS[*]}"
  tar -czf "${TARGET_DIR}/secrets_and_env.tar.gz" -C "${REPO_DIR}" "${SECRET_PATHS[@]}"
fi

# 4. Generate SHA-256 checksums
(cd "${TARGET_DIR}" && sha256sum *.gz > SHA256SUMS)

# 5. Point 'latest' symlink here and prune backups older than RETENTION_DAYS
ln -sfn "${TARGET_DIR}" "${BACKUP_ROOT}/latest"
find "${BACKUP_ROOT}" -mindepth 1 -maxdepth 1 -type d -mtime +"${RETENTION_DAYS}" -exec rm -rf {} +

echo "[$(date -Is)] Backup completed successfully"
