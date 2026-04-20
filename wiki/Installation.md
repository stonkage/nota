# Installation

## Prerequisites

- Docker and the Compose plugin (`docker compose`) on the host
- A Traefik instance running with an external Docker network named **`nginx`**
- A DNS record pointing your chosen domain at the host
- `openssl` available locally to generate secrets

## 1. Clone the repository

```bash
git clone https://git.homenook.xyz/rob/keepclone.git
cd keepclone
```

## 2. Create the `.env` file

Copy the example below, fill in your values, and save it as `.env` in the project root. Never commit this file.

```env
# Public hostname (no https://)
NOTA_APP_DOMAIN=notes.example.com

# PostgreSQL
NOTA_POSTGRES_DB=keepclone
NOTA_POSTGRES_USER=keepuser
NOTA_POSTGRES_PASSWORD=<strong-password>

# Backend database URL — must match the postgres credentials above
NOTA_DATABASE_URL=postgresql+asyncpg://keepuser:<strong-password>@notes-db/keepclone

# Runtime mode: "production" or "development"
# development enables /docs and SQL query logging
NOTA_ENVIRONMENT=production

# Secrets — generate each with: openssl rand -hex 32
NOTA_SESSION_SECRET=<hex-string>
NOTA_JWT_SECRET=<hex-string>
```

> `NOTA_APP_ORIGIN` and `NOTA_APP_DOMAIN` are derived inside `docker-compose.yml` and do not need to be set separately in `.env`.

See [Configuration](Configuration) for the full variable reference.

## 3. Create the Traefik network (if it does not exist)

```bash
docker network create nginx
```

## 4. Build and start

```bash
docker compose up -d --build
```

The backend runs Alembic migrations automatically on every start before Uvicorn begins accepting requests. The first start may take 20–30 seconds while the database initialises.

## 5. Create the first user

Navigate to `https://<your-domain>/auth/register`. The first account registered becomes an **admin**. All subsequent accounts are **editors** by default; an admin can change roles at any time.

## Updating

```bash
git pull
docker compose up -d --build
```

Migrations run automatically on the next start.

## Services

| Service | Internal port | Exposed |
|---------|--------------|---------|
| `next-app` | 3000 | Yes (via Traefik on HTTPS) |
| `fastapi-app` | 8000 | No (internal network only) |
| `notes-db` | 5432 | No (internal network only) |

## Health checks

All three services expose health checks. Docker will restart any container that fails its check after three retries.

| Service | Health endpoint |
|---------|----------------|
| `next-app` | `GET /api/healthz` |
| `fastapi-app` | `GET /health` |
| `notes-db` | `psql SELECT 1` |
