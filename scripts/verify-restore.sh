#!/usr/bin/env bash
set -euo pipefail

BACKUP_DIR="${1:-${HOME}/backups/devops-rpi/latest}"
TEMP_CONTAINERS=()

cleanup() {
  for c in "${TEMP_CONTAINERS[@]}"; do
    docker rm -f "${c}" >/dev/null 2>&1 || true
  done
}
trap cleanup EXIT

if [ ! -d "${BACKUP_DIR}" ]; then
  echo "Backup directory not found: ${BACKUP_DIR}" >&2
  exit 1
fi

echo "Verifying SHA-256 checksums in $(readlink -f "${BACKUP_DIR}")"
(cd "${BACKUP_DIR}" && sha256sum -c SHA256SUMS)

echo "Checking tar.gz archive integrity"
for archive in "${BACKUP_DIR}"/*.tar.gz; do
  tar -tzf "${archive}" >/dev/null
  echo "  OK: $(basename "${archive}")"
done

for db_container in web-db linkding-db; do
  PG_IMAGE="$(docker inspect --format '{{.Config.Image}}' "${db_container}")"
  TEST_CONTAINER="restore-verify-${db_container}-$$"
  TEMP_CONTAINERS+=("${TEST_CONTAINER}")

  echo "Starting isolated restore test for ${db_container} (${PG_IMAGE})"
  docker run -d --name "${TEST_CONTAINER}" \
    -e POSTGRES_PASSWORD=verifypass \
    -e POSTGRES_DB=restore_test \
    "${PG_IMAGE}" >/dev/null

  READY=0
  for _ in $(seq 1 30); do
    if docker exec "${TEST_CONTAINER}" pg_isready -U postgres -d restore_test >/dev/null 2>&1; then
      READY=1
      break
    fi
    sleep 1
  done
  if [ "${READY}" -ne 1 ]; then
    echo "Timed out waiting for ${TEST_CONTAINER}" >&2
    exit 1
  fi

  gunzip -c "${BACKUP_DIR}/${db_container}.sql.gz" \
    | docker exec -i "${TEST_CONTAINER}" psql -v ON_ERROR_STOP=1 -U postgres -d restore_test >/dev/null

  echo "Restored tables for ${db_container}:"
  docker exec "${TEST_CONTAINER}" psql -U postgres -d restore_test -c \
    "ANALYZE; SELECT n.nspname AS schema, c.relname AS table_name, c.reltuples::bigint AS rows FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE c.relkind = 'r' AND n.nspname = 'public' ORDER BY c.relname;"

  docker rm -f "${TEST_CONTAINER}" >/dev/null 2>&1 || true
done

echo "Restore verification PASSED for $(readlink -f "${BACKUP_DIR}")"
