# Admin Guide

Admin controls are available via the side drawer → **Admin** (visible to admin-role accounts only).

---

## Roles

| Role | Permissions |
|------|-------------|
| **admin** | Everything: create/edit/delete own items, manage all users, change app settings, view all items |
| **editor** | Create, edit, and delete own items; share items with others |
| **viewer** | Read-only access to items shared with them; cannot create items |

The first account registered on a new instance is automatically assigned the **admin** role. All subsequent registrations default to **editor**.

---

## User management

**Admin → Users**

### Listing users

The user list shows each account's username, display name, email, role, and registration date.

### Creating a user

Click **Add user**. Supply a username, password, optional email address, and role. Useful for pre-provisioning accounts or creating service accounts.

### Changing a user's role

Click the role badge next to the user and select a new role from the dropdown.

### Resetting a password

Click **Reset password** next to the user and enter the new password. The user will need to log in again with their new credentials.

### Linking an OIDC identity

If OIDC is enabled and a user already has a local account, you can link it to an OIDC subject:

1. Click **Set OIDC** next to the user
2. Enter the OIDC `sub` claim for that user

Once linked, the user can log in via SSO and their session will be associated with their existing local account.

### Deleting a user

Click **Delete** next to the user. You cannot delete your own account. Deleted users' owned items are also removed.

---

## App settings

**Admin → Settings**

| Setting | Default | Description |
|---------|---------|-------------|
| **Minimum password length** | 8 | Enforced on registration and password changes. Range: 0–128. Set to 0 to disable enforcement. |
| **Case-insensitive usernames** | Enabled | When enabled, `Alice` and `alice` are treated as the same username at login and registration. |
| **Session lifetime (days)** | 30 | How long a JWT token remains valid before the user must log in again. Range: 1–365. |
| **Trash retention (days)** | 30 | Trashed items are permanently deleted after this many days. Set to 0 to disable automatic deletion. Range: 0–3650. |
| **Auto-archive completed lists** | Disabled | When enabled, a list item is automatically archived once all its checklist items are checked. |
| **Grocery categories** | _(empty)_ | Comma-separated list of categories for the grocery list type (e.g. `Produce,Dairy,Bakery`). |
| **OIDC settings** | — | See [OIDC Setup](OIDC-Setup) |

---

## Debug export

**Admin → Debug export** downloads a sanitised JSON snapshot of the instance (stats, settings, version, uptime). Secrets are not included. Useful for attaching to bug reports.

---

## Statistics

The admin overview shows:
- Total registered users
- Total items across all users

---

## Security notes

- Admin credentials should use a strong, unique password
- Rotate `NOTA_SESSION_SECRET` and `NOTA_JWT_SECRET` periodically; this invalidates all active sessions
- OIDC client secrets are stored in the database — treat database access as equivalent to credential access
- The FastAPI `/docs` endpoint is disabled in production (`NOTA_ENVIRONMENT` ≠ `development`)
