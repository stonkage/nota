# Configuration

All runtime configuration is supplied through environment variables. The `docker-compose.yml` reads from a `.env` file in the project root.

## `.env` variables

These are the variables you set in the `.env` file. Docker Compose interpolates them into the containers.

### Required

| Variable | Example | Description |
|----------|---------|-------------|
| `NOTA_APP_DOMAIN` | `notes.example.com` | Public hostname without `https://`. Used for Traefik routing and constructing callback URLs. |
| `NOTA_DATABASE_URL` | `postgresql+asyncpg://keepuser:pass@notes-db/keepclone` | Async SQLAlchemy connection string for the backend. Host must match the `notes-db` service name. |
| `NOTA_POSTGRES_DB` | `keepclone` | Database name passed to the PostgreSQL container. |
| `NOTA_POSTGRES_USER` | `keepuser` | PostgreSQL user. |
| `NOTA_POSTGRES_PASSWORD` | `...` | PostgreSQL password. Use a strong random value. |
| `NOTA_SESSION_SECRET` | `<64 hex chars>` | Signs iron-session cookies in the Next.js frontend. Generate with `openssl rand -hex 32`. |
| `NOTA_JWT_SECRET` | `<64 hex chars>` | Signs JWTs issued by the backend. Generate with `openssl rand -hex 32`. |

### Optional

| Variable | Default | Description |
|----------|---------|-------------|
| `NOTA_ENVIRONMENT` | _(unset = production)_ | Set to `development` to enable the FastAPI `/docs` UI and verbose SQL logging. |

## What each service receives

The compose file assembles the final environment for each container. This is what each service actually sees at runtime:

### `next-app`

| Container variable | Value |
|--------------------|-------|
| `NODE_ENV` | `production` |
| `NEXT_PUBLIC_APP_DOMAIN` | `$NOTA_APP_DOMAIN` |
| `NOTA_SESSION_SECRET` | `$NOTA_SESSION_SECRET` |
| `BACKEND_URL` | `http://fastapi-app:8000` |
| `NOTA_APP_ORIGIN` | `https://$NOTA_APP_DOMAIN` |

### `fastapi-app`

| Container variable | Value |
|--------------------|-------|
| `NOTA_DATABASE_URL` | `$NOTA_DATABASE_URL` |
| `NOTA_JWT_SECRET` | `$NOTA_JWT_SECRET` |
| `NOTA_ENVIRONMENT` | `$NOTA_ENVIRONMENT` |
| `NOTA_APP_ORIGIN` | `https://$NOTA_APP_DOMAIN` |

### `notes-db`

| Container variable | Value |
|--------------------|-------|
| `POSTGRES_DB` | `$NOTA_POSTGRES_DB` |
| `POSTGRES_USER` | `$NOTA_POSTGRES_USER` |
| `POSTGRES_PASSWORD` | `$NOTA_POSTGRES_PASSWORD` |

## App settings (admin UI)

Beyond environment variables, admins can configure additional behaviour at runtime through the admin panel. See [Admin Guide](Admin-Guide#app-settings) for the full list.

## Generating secrets

```bash
# SESSION_SECRET
openssl rand -hex 32

# JWT_SECRET
openssl rand -hex 32
```

Both secrets should be different values. If either is rotated, all active sessions will be invalidated.
