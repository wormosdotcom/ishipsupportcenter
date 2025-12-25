# iShip Support Center — Production Deployment Guide

This guide describes how to deploy the monorepo (Next.js web + NestJS API + workers) on a VPS with Docker/Compose.

## 1) Prerequisites
- Ubuntu 22.04+ (or similar) with sudo
- Docker Engine + docker-compose plugin
- Git installed
- Domain pointing to the VPS (e.g., `support.example.com`)
- Open ports 80/443

Install Docker + compose:
```bash
sudo apt-get update
sudo apt-get install -y ca-certificates curl gnupg git
curl -fsSL https://download.docker.com/linux/ubuntu/gpg | sudo gpg --dearmor -o /usr/share/keyrings/docker-archive-keyring.gpg
echo "deb [arch=$(dpkg --print-architecture) signed-by=/usr/share/keyrings/docker-archive-keyring.gpg] https://download.docker.com/linux/ubuntu $(lsb_release -cs) stable" | sudo tee /etc/apt/sources.list.d/docker.list
sudo apt-get update && sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-compose-plugin
```

## 2) Clone repo and envs
```bash
git clone <repo-url> iship-support-center
cd iship-support-center
cp deploy/.env.prod.example deploy/.env.prod
# Edit deploy/.env.prod with real secrets (DB, Redis, IMAP/SMTP, OpenAI, WhatsApp)
```

Key env notes:
- `DATABASE_URL` and `REDIS_URL` point to docker service names `postgres` and `redis`.
- `WHATSAPP_SESSION_DIR=/app/apps/api/.wwebjs_auth` must stay under the mounted volume.
- `APP_BASE_URL` / `API_BASE_URL` should use your domain with HTTPS.
- Set `ENABLE_WORKERS=false` for the `api` service (already in compose) and keep workers enabled for the `worker` service.

## 3) Build & start
```bash
./deploy/scripts/deploy.sh
```
This builds images, runs Postgres/Redis, API, worker, web, and nginx.

## 4) Run migrations & seed (optional)
```bash
./deploy/scripts/migrate.sh
./deploy/scripts/seed.sh   # optional demo data
```

## 5) SSL
- Place `fullchain.pem` and `privkey.pem` under `deploy/nginx/certs/` (mounted to `/etc/nginx/certs`).
- Or install certbot on host and symlink certs into `deploy/nginx/certs`.
- Reload nginx: `docker compose -f docker-compose.prod.yml restart nginx`.

## 6) WhatsApp connection
1) Ensure `WHATSAPP_SESSION_DIR` volume exists (already mounted).
2) Bring up services, then open the app (`/settings/whatsapp`).
3) Scan the QR code once; session persists in the `whatsapp_data` volume.

## 7) IMAP/SMTP verification
- Set IMAP_* and SMTP_* in `deploy/.env.prod`.
- Call `/admin/email/ingestion/run-once` (authenticated) to test ingestion.
- Send a test ticket reply to verify SMTP threading.

## 8) AI verification
- Set `OPENAI_API_KEY`.
- From a ticket, run AI Rewrite or Knowledge Ask; confirm AILog entries and UI response.

## 9) Backups & logs
```bash
# DB backup
./deploy/scripts/backup_db.sh
# Tail logs (api/web/worker/nginx/redis/postgres)
./deploy/scripts/logs.sh api
```

## 10) Health checks
- API: `/health` (nginx proxies `/api/health`)
- nginx healthcheck: `nginx -t` via docker health
- Queues/IMAP/WA status: `/admin/health` page in UI

## 11) Common issues
- Puppeteer deps: base image installs Chromium; if WA fails, ensure `/app/apps/api/.wwebjs_auth` is writable.
- Ports in use: stop other services using 80/443.
- Migrations fail: confirm DB reachable (`docker compose exec postgres pg_isready`).
- Large uploads: nginx `client_max_body_size 50m` already set; adjust env `UPLOAD_MAX_MB` and rebuild if needed.
