# KeepClone — Google Keep-style Notes & Lists

A self-hosted note-taking app with full OIDC auth via Authentik, protected
by Traefik ForwardAuth, with a PWA-capable Next.js frontend and a FastAPI
backend backed by PostgreSQL.

---

## Prerequisites

The following must already be running externally before you `docker compose up`:

| Service    | Purpose                                  |
|------------|------------------------------------------|
| **Traefik v3** | Reverse proxy + TLS termination      |
| **Authentik**  | OIDC provider + ForwardAuth outpost  |

Traefik must be attached to a Docker network called `nginx` (configurable
via `TRAEFIK_NETWORK` in `.env`).

---

## Required Authentik Setup

In your Authentik admin UI:

1. **Create a Provider** → OAuth2/OpenID Provider
   - Client type: **Confidential**
   - Redirect URIs: `https://<APP_DOMAIN>/auth/callback`
   - Scopes: `openid`, `profile`, `email`, `groups`, `offline_access`

2. **Create an Application** → assign the provider above
   - Note the **Client ID** and **Client Secret** — paste into `.env`

3. **Create groups** (optional, for RBAC):
   - `admins` → full access
   - `editors` → create / edit / delete notes
   - (default) → viewer (read-only)

4. **Create/assign an Outpost** → Traefik ForwardAuth
   - Ensure the outpost covers `<APP_DOMAIN>`
   - The middleware is already registered in Traefik as `authentik@docker`

---

## Environment Variables

Copy `.env.example` to `.env` and fill in every value:

| Variable | Description | Example |
|---|---|---|
| `APP_DOMAIN` | Public hostname for this app | `keep.homenook.xyz` |
| `AUTHENTIK_CLIENT_ID` | OAuth2 client ID from Authentik | `abc123` |
| `AUTHENTIK_CLIENT_SECRET` | OAuth2 client secret | `s3cr3t` |
| `AUTHENTIK_ISSUER_URL` | Full OIDC issuer URL (trailing slash) | `https://auth.homenook.xyz/application/o/keepclone/` |
| `AUTHENTIK_JWKS_URL` | JWKS endpoint for JWT verification | `https://auth.homenook.xyz/application/o/keepclone/jwks/` |
| `TRAEFIK_NETWORK` | External Docker network Traefik uses | `nginx` |
| `POSTGRES_DB` | Database name | `keepclone` |
| `POSTGRES_USER` | Database user | `keepuser` |
| `POSTGRES_PASSWORD` | Database password | `str0ngpass` |
| `DATABASE_URL` | Full async SQLAlchemy URL | `postgresql+asyncpg://keepuser:pass@postgresql/keepclone` |
| `SESSION_SECRET` | 32-byte hex secret for cookies | `openssl rand -hex 32` |
| `ENVIRONMENT` | `production` or `development` | `production` |

---

## Running

### Production

```bash
cp .env.example .env
# fill in .env values
docker compose up -d
```

### Development (hot reload)

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml up
```

---

## Architecture

```
Browser
  └─► Traefik (nginx network)
        ├─► next-app :3000          (no ForwardAuth — handles own OIDC flow)
        └─► fastapi-app :8000 /api  (ForwardAuth via authentik@docker)
              └─► postgresql :5432  (internal network only — never exposed)
```

### Network isolation

| Container     | traefik network | internal network |
|---------------|:-:|:-:|
| `next-app`    | ✅ | ❌ |
| `fastapi-app` | ✅ | ✅ |
| `postgresql`  | ❌ | ✅ |

---

## Authentication Flow

```
1. User visits /dashboard → middleware.ts detects no session → redirect /auth/login
2. /auth/login (SSR):
   - Generate code_verifier (random 96-char base64url)
   - Derive code_challenge = BASE64URL(SHA256(verifier))
   - Generate state token
   - Store {codeVerifier, state} in HttpOnly iron-session cookie
   - Redirect → Authentik /authorize with PKCE params
3. User authenticates in Authentik → redirected to /auth/callback?code=…&state=…
4. /auth/callback (SSR):
   - Validate state matches session
   - POST to Authentik /token with code + verifier → get access_token + id_token
   - Decode id_token claims → build SessionUser
   - Store SessionUser in iron-session cookie (HttpOnly, Secure, SameSite=Strict)
   - Redirect → /dashboard
5. All /api/* requests:
   - Traefik ForwardAuth validates session with Authentik outpost
   - Authentik injects X-authentik-* headers
   - FastAPI reads + validates X-authentik-jwt (signature, expiry, issuer, audience)
   - User upserted in DB; request proceeds
```

---

## Adding a New Protected Route

### Backend (FastAPI)

```python
# routes/myroute.py
from fastapi import APIRouter, Depends
from auth import CurrentUser, Role, require_role, get_current_user

router = APIRouter()

# Viewer and above
@router.get("/myroute")
async def get_things(user: CurrentUser = Depends(get_current_user)):
    ...

# Editor and above
@router.post("/myroute")
async def create_thing(user: CurrentUser = Depends(require_role(Role.editor, Role.admin))):
    ...

# Admin only
@router.delete("/myroute/{id}")
async def delete_thing(user: CurrentUser = Depends(require_role(Role.admin))):
    ...
```

Register in `main.py`:
```python
from routes import myroute
app.include_router(myroute.router)
```

### Frontend (Next.js)

```tsx
// pages/dashboard/mypage.tsx
import { withAuth } from "@/lib/auth";
import type { SessionUser } from "@/lib/auth";

function MyPage({ user }: { user: SessionUser }) {
  return <div>Hello {user.username}</div>;
}

export default withAuth(MyPage);               // any authenticated user
// export default withAuth(MyPage, "editor");  // editors + admins only
```

---

## Adding a New Role

1. Add the group in Authentik (e.g. `moderators`)
2. Update `_groups_to_role()` in `backend/auth.py`:
   ```python
   if "moderators" in groups:
       return Role.moderator
   ```
3. Add to the `Role` enum:
   ```python
   moderator = "moderator"
   ```
4. Use in routes:
   ```python
   Depends(require_role(Role.moderator, Role.admin))
   ```

---

## PWA

The app registers a service worker (`/sw.js`) that:
- Caches static assets (cache-first)
- Network-first for all `/api/*` requests
- Serves `/offline` for failed navigations
- Queues offline POST/PUT/DELETE mutations for background sync

Install prompt appears automatically on supported browsers.

---

## Database Migrations

```bash
# Inside the fastapi-app container (or locally with DATABASE_URL set):
alembic upgrade head          # apply all migrations
alembic revision --autogenerate -m "add column x"  # new migration
alembic downgrade -1          # roll back one step
```
