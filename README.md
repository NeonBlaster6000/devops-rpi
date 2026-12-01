# Thousand Sunny — Self-Hosted DevOps Setup (Raspberry Pi 5)

Declarative Infrastructure-as-Code repository for a self-hosted production stack running on a **Raspberry Pi 5 (8 GB, Ubuntu Server arm64)** behind a student dorm network (CGNAT / zero open router ports), managed via Git from NixOS.

**Live URL:** `https://byfirebyforce.tail77c3dd.ts.net/`

---

## Hosted Services

| Route | Service | Database / Backend | Access Control | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| `/` | Static Info Page (`site/`) | Caddy static files | Public | Architecture overview, traffic diagram, and service manifest |
| `/app/` | Custom Tetris Web App (`devops-rpi-web`) | `web-db` (PostgreSQL 17, isolated) | Public | Custom Angular + Rust web app with persistent leaderboard, built via GitHub Actions |
| `/bookmarks/` | Linkding | `linkding-db` (PostgreSQL 16.6, isolated) | Authelia SSO | Self-hosted study and DevOps bookmark archive |
| `/files/` | Copyparty | Docker volumes (`copyparty_data`, `copyparty_state`) | Authelia SSO | Personal cloud file server for course PDFs and notes |
| `/monitoring/` | Grafana + Prometheus + Node Exporter | Docker volumes (`grafana_data`) | Authelia SSO | Real-time Pi 5 CPU, SoC temperature, RAM, disk, and uptime telemetry |
| `/auth/` | Authelia | SQLite (`authelia_data`) + Argon2id user file | Login Portal | Centralized Identity Provider and Caddy `forward_auth` SSO middleware |

---

## Architecture & Network Isolation

```text
Internet (HTTPS :443)
   |
   v
Tailscale Funnel (terminates public TLS for byfirebyforce.tail77c3dd.ts.net)
   |
   v
Caddy Reverse Proxy (127.0.0.1:8080 -> container :80)
   |-- /auth/*        -> Authelia (:9091) [Identity Provider]
   |-- /              -> Static Site (/srv/site) [Public]
   |-- /app/*         -> devops-rpi-web (:8000) [Public] -----> [web_default] -------> web-db (Postgres 17, internal)
   |-- /bookmarks/*   -> [forward_auth] -> linkding (:9090) --> [bookmarks_default] -> linkding-db (Postgres 16.6, internal)
   |-- /files/*       -> [forward_auth] -> copyparty (:3923)
   +-- /monitoring/*  -> [forward_auth] -> grafana (:3000) ---> [monitoring_default] -> prometheus + node-exporter
```

### Security & Container Hygiene
* **Zero Open Router Ports:** Tailscale Funnel terminates HTTPS and forwards traffic locally to Caddy on `127.0.0.1:8080`. UFW blocks all incoming LAN traffic except SSH (`22/tcp`).
* **Database Isolation:** `web-db` and `linkding-db` publish no host ports and are not attached to the `proxy` Docker network—only their respective app containers can reach them.
* **Pinned Images:** All external Docker images are pinned to exact versions and/or immutable SHA-256 digests (`copyparty`, `postgres`, `authelia`, `caddy`, `linkding`, `grafana`, `prometheus`, `node-exporter`).
* **Secrets Outside Git:** `.env` files and `auth/secrets/` are excluded via `.gitignore` and stored with `chmod 600` on the host.

---

## Repository Structure

```text
.
├── .env.example            # Template for all required environment variables
├── .github/workflows/      # CI/CD pipeline building & pushing devops-rpi-web to GHCR
├── proxy/                  # Caddy reverse proxy Compose stack & Caddyfile
├── auth/                   # Authelia SSO Compose stack & configuration (secrets untracked)
├── site/                   # Static landing page served at /
├── apps/
│   ├── web/                # Custom Tetris web app + PostgreSQL (web-db)
│   ├── bookmarks/          # Linkding + PostgreSQL (linkding-db)
│   ├── files/              # Copyparty personal cloud file server
│   └── monitoring/         # Grafana, Prometheus, and Node Exporter
└── scripts/
    ├── backup.sh           # Automated DB dumps, volume tarballs, SHA-256 checksums, 14-day retention
    └── verify-restore.sh   # Automated checksum check + isolated PostgreSQL restore test
```

---

## Reproducing From Scratch

### 1. Clone and configure environment variables
```bash
git clone <your-repo-url> ~/devops-rpi
cd ~/devops-rpi
cp .env.example .env
chmod 600 .env
# Edit .env with your domain and strong random passwords
```

### 2. Generate Authelia secrets (kept outside Git)
```bash
mkdir -p auth/secrets
openssl rand -hex 32 > auth/secrets/jwt_secret
openssl rand -hex 32 > auth/secrets/session_secret
openssl rand -hex 32 > auth/secrets/storage_encryption_key
```

Generate an Argon2id password hash and place it in `auth/secrets/users_database.yml`:
```bash
docker run --rm authelia/authelia:4.39 authelia crypto hash generate argon2 --password 'YOUR_STRONG_PASSWORD'
```
```yaml
# auth/secrets/users_database.yml
users:
  youruser:
    disabled: false
    displayname: "Admin"
    password: "$argon2id$v=19$m=65536,t=3,p=4$..."
    email: "admin@example.com"
    groups:
      - admins
```
```bash
chmod 600 auth/secrets/*
```

### 3. Create the shared proxy network and start all stacks
```bash
docker network create proxy

for dir in proxy auth apps/web apps/bookmarks apps/files apps/monitoring; do
  docker compose --env-file .env -f "$dir/compose.yaml" up -d
done
```

### 4. Expose Caddy over HTTPS with Tailscale Funnel
```bash
sudo tailscale funnel --bg 8080
```

---

## Backup, Verification & Disaster Recovery

### Automated Nightly Backups
A host cron job runs `scripts/backup.sh` daily at **03:00**:
```cron
0 3 * * * /home/neonstar/devops-rpi/scripts/backup.sh >> /home/neonstar/backups/backup.log 2>&1
```
Each backup snapshot under `~/backups/devops-rpi/<TIMESTAMP>/` contains:
* Online `pg_dump` exports for `web-db` and `linkding-db` (`.sql.gz`)
* Compressed archives of all stateful Docker volumes (`auth_authelia_data`, `bookmarks_linkding_data`, `files_copyparty_data`, `files_copyparty_state`, `monitoring_grafana_data`)
* Untracked host secrets and `.env` (`secrets_and_env.tar.gz`)
* Cryptographic `SHA256SUMS` manifest (backups older than 14 days are pruned automatically)

### Automated Restore Verification
Run an isolated, non-destructive end-to-end restore test (verifies all SHA-256 checksums and restores both SQL dumps into temporary PostgreSQL containers):
```bash
./scripts/verify-restore.sh
```

### Off-Site Backup Sync (LAN)
Pull snapshots off the Raspberry Pi to a separate machine and verify integrity:
```bash
rsync -avz --delete neonstar@<PI_LAN_IP>:~/backups/devops-rpi/ ~/backups/devops-rpi-offsite/
(cd ~/backups/devops-rpi-offsite/<TIMESTAMP> && sha256sum -c SHA256SUMS)
```

### Full Restore Procedure
1. Clone this repository on a fresh host and extract `secrets_and_env.tar.gz` to restore `.env` and `auth/secrets/`.
2. Recreate the Docker volumes and extract each `*.tar.gz` archive into its matching volume.
3. Start `web-db` and `linkding-db`, then pipe `web-db.sql.gz` and `linkding-db.sql.gz` back into `psql`.
4. Start the remaining Compose stacks (`proxy`, `auth`, `apps/*`) and re-enable `tailscale funnel --bg 8080`.
