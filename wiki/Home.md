# Nota — Self-Hosted Notes

Nota is a self-hosted, Google Keep-style note-taking app. It supports multiple content types, per-user labels, item sharing, role-based access, and optional SSO via OpenID Connect. The app ships as three Docker containers and is designed to sit behind a Traefik reverse proxy.

## Pages

| Page | Description |
|------|-------------|
| [Installation](Installation) | Deploy with Docker Compose |
| [Configuration](Configuration) | All environment variables |
| [User Guide](User-Guide) | Notes, lists, labels, sharing, offline use |
| [Admin Guide](Admin-Guide) | User management, roles, app settings |
| [OIDC Setup](OIDC-Setup) | Configure single sign-on with Authentik or another provider |
| [API](API) | Personal API tokens: let another app or script read and update chosen notes |

## Quick facts

- **Frontend:** Next.js 15 (Pages Router) · PWA-enabled · TypeScript
- **Backend:** FastAPI (Python 3.12) · async SQLAlchemy · Alembic
- **Database:** PostgreSQL 16
- **Auth:** Local username/password or OIDC (OpenID Connect)
- **Proxy:** Traefik (external network named `nginx`)
