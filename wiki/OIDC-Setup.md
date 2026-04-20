# OIDC Setup

Nota supports OpenID Connect (OIDC) for single sign-on. Any compliant provider works. The steps below use **Authentik** as the example, but the same principles apply to Keycloak, Zitadel, Auth0, etc.

---

## How it works

1. User clicks the SSO button on the login page
2. Browser redirects to the OIDC provider's authorisation endpoint
3. After authentication, the provider redirects back to `/auth/callback?code=...`
4. Nota exchanges the code for tokens, reads the `sub`, `preferred_username`, and `email` claims
5. If no local account exists with that `sub`, a new account is created automatically (role: editor, unless it is the first account)
6. A JWT session is issued and the user lands on the dashboard

---

## 1. Create an OIDC application in your provider

In Authentik (or equivalent):

1. Create a new **OAuth2/OIDC Provider**
2. Set the **Redirect URI** to:
   ```
   https://<your-domain>/auth/callback
   ```
3. Note down the **Client ID**, **Client Secret**, and **Issuer URL** (discovery document base)

Required scopes: `openid email profile`

---

## 2. Configure OIDC in Nota

Log in as an admin → **Admin → Settings → OIDC**.

| Field | Value |
|-------|-------|
| **Enable OIDC** | Toggle on |
| **Provider URL** | The issuer URL (e.g. `https://authentik.example.com/application/o/nota/`) |
| **Client ID** | From your provider |
| **Client secret** | From your provider |
| **Scopes** | `openid email profile` _(default, change only if your provider requires it)_ |
| **Button label** | Label shown on the login page (e.g. `Sign in with Authentik`) |

Click **Save**. The SSO button will appear on the login page immediately.

---

## 3. Link existing local accounts (optional)

If a user already has a local account and you want them to use SSO without losing their data:

1. Find their OIDC `sub` claim (shown in the provider's user detail or in a decoded ID token)
2. **Admin → Users** → click **Set OIDC** next to the user → paste the `sub` value

The user can then log in via SSO and will be mapped to their existing account.

---

## Username provisioning

When a new account is created via OIDC:

- The username is taken from the `preferred_username` claim
- Special characters are stripped (only `a-z`, `0-9`, `.`, `-` are kept)
- Usernames are truncated to 50 characters
- If the sanitised username is already taken, login is rejected — an admin must either rename the existing user or pre-link the account using **Set OIDC**

---

## Disabling local login

There is no built-in toggle to disable local password login. If you want SSO-only access, stop registering local accounts and rely on OIDC provisioning. Existing local accounts will continue to work.

---

## Troubleshooting

**SSO button does not appear**
→ Confirm OIDC is enabled in Admin → Settings and the page has been reloaded.

**"Invalid redirect URI" from the provider**
→ The redirect URI configured in the provider must exactly match `https://<your-domain>/auth/callback`. Check for trailing slashes or `http` vs `https`.

**New user gets wrong role**
→ The first account on the instance is admin; all others are editor. Promote the user via Admin → Users → change role.

**Username conflict on first SSO login**
→ The `preferred_username` from the provider matches an existing local account. Either rename the local account or use **Set OIDC** to link them.

**OIDC login works but the user's display name is wrong**
→ Nota reads `preferred_username` from the claims. Update the claim in your provider or change the display name in Profile settings.
