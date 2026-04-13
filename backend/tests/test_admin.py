"""Tests for /admin/* endpoints: stats, settings, user management."""

import pytest
from httpx import AsyncClient


# ─── Helpers ─────────────────────────────────────────────────────────────────

async def _create_editor(client: AsyncClient, auth_headers: dict, username: str = "newuser") -> dict:
    r = await client.post(
        "/admin/users",
        json={"username": username, "password": "newuserpass1", "role": "editor"},
        headers=auth_headers,
    )
    assert r.status_code == 201, r.text
    return r.json()


# ─── Access control ───────────────────────────────────────────────────────────

async def test_non_admin_cannot_access_admin_stats(
    client: AsyncClient, editor_headers: dict
) -> None:
    r = await client.get("/admin", headers=editor_headers)
    assert r.status_code == 403


async def test_unauthenticated_cannot_access_admin(client: AsyncClient) -> None:
    r = await client.get("/admin")
    assert r.status_code == 401


# ─── Stats ───────────────────────────────────────────────────────────────────

async def test_admin_stats_initial(client: AsyncClient, auth_headers: dict) -> None:
    """After registering one user (admin) with no items."""
    r = await client.get("/admin", headers=auth_headers)
    assert r.status_code == 200
    body = r.json()
    assert body["total_users"] == 1
    assert body["total_items"] == 0


async def test_admin_stats_after_creating_user_and_item(
    client: AsyncClient, auth_headers: dict
) -> None:
    await _create_editor(client, auth_headers)
    await client.post(
        "/items",
        json={"title": "A note", "content": "x", "item_type": "note"},
        headers=auth_headers,
    )
    r = await client.get("/admin", headers=auth_headers)
    assert r.status_code == 200
    body = r.json()
    assert body["total_users"] == 2
    assert body["total_items"] == 1


# ─── Settings ─────────────────────────────────────────────────────────────────

async def test_get_admin_settings_defaults(client: AsyncClient, auth_headers: dict) -> None:
    r = await client.get("/admin/settings", headers=auth_headers)
    assert r.status_code == 200
    body = r.json()
    assert body["min_password_length"] == 8
    assert body["oidc_enabled"] is False
    assert isinstance(body["trash_retention_days"], int)


async def test_update_admin_settings(client: AsyncClient, auth_headers: dict) -> None:
    r = await client.put(
        "/admin/settings",
        json={"min_password_length": 12, "trash_retention_days": 60},
        headers=auth_headers,
    )
    assert r.status_code == 200
    body = r.json()
    assert body["min_password_length"] == 12
    assert body["trash_retention_days"] == 60


async def test_update_settings_invalid_value_returns_422(
    client: AsyncClient, auth_headers: dict
) -> None:
    r = await client.put(
        "/admin/settings",
        json={"min_password_length": 999},  # max is 128
        headers=auth_headers,
    )
    assert r.status_code == 422


# ─── User management ─────────────────────────────────────────────────────────

async def test_list_users(client: AsyncClient, auth_headers: dict) -> None:
    r = await client.get("/admin/users", headers=auth_headers)
    assert r.status_code == 200
    users = r.json()
    assert len(users) == 1
    assert users[0]["username"] == "adminuser"


async def test_create_user_via_admin(client: AsyncClient, auth_headers: dict) -> None:
    r = await client.post(
        "/admin/users",
        json={"username": "neweditor", "password": "neweditor99", "role": "editor"},
        headers=auth_headers,
    )
    assert r.status_code == 201
    body = r.json()
    assert body["username"] == "neweditor"
    assert body["role"] == "editor"


async def test_create_user_duplicate_returns_409(client: AsyncClient, auth_headers: dict) -> None:
    await _create_editor(client, auth_headers, username="dupuser")
    r = await client.post(
        "/admin/users",
        json={"username": "dupuser", "password": "dupuserpass1", "role": "editor"},
        headers=auth_headers,
    )
    assert r.status_code == 409


async def test_change_user_role(client: AsyncClient, auth_headers: dict) -> None:
    user = await _create_editor(client, auth_headers, username="roletest")
    r = await client.patch(
        f"/admin/users/{user['id']}/role",
        json={"role": "viewer"},
        headers=auth_headers,
    )
    assert r.status_code == 200
    assert r.json()["role"] == "viewer"


async def test_change_user_role_invalid_returns_422(
    client: AsyncClient, auth_headers: dict
) -> None:
    user = await _create_editor(client, auth_headers, username="roletest2")
    r = await client.patch(
        f"/admin/users/{user['id']}/role",
        json={"role": "superuser"},
        headers=auth_headers,
    )
    assert r.status_code == 422


async def test_reset_user_password(client: AsyncClient, auth_headers: dict) -> None:
    user = await _create_editor(client, auth_headers, username="pwreset")
    r = await client.post(
        f"/admin/users/{user['id']}/reset-password",
        json={"new_password": "brandnew99"},
        headers=auth_headers,
    )
    assert r.status_code == 204
    # Verify new password works
    login = await client.post(
        "/auth/login", json={"username": "pwreset", "password": "brandnew99"}
    )
    assert login.status_code == 200


async def test_delete_user(client: AsyncClient, auth_headers: dict) -> None:
    user = await _create_editor(client, auth_headers, username="todelete")
    r = await client.delete(f"/admin/users/{user['id']}", headers=auth_headers)
    assert r.status_code == 204

    # Should no longer appear in user list
    users_r = await client.get("/admin/users", headers=auth_headers)
    usernames = [u["username"] for u in users_r.json()]
    assert "todelete" not in usernames


async def test_delete_nonexistent_user_returns_404(
    client: AsyncClient, auth_headers: dict
) -> None:
    r = await client.delete("/admin/users/999999", headers=auth_headers)
    assert r.status_code == 404


async def test_set_oidc_links_user(client: AsyncClient, auth_headers: dict) -> None:
    user = await _create_editor(client, auth_headers, username="oidcuser")
    r = await client.patch(
        f"/admin/users/{user['id']}/set-oidc",
        json={"oidc_sub": "provider-uuid-abc123"},
        headers=auth_headers,
    )
    assert r.status_code == 200
    assert r.json()["sub"] == "oidc_provider-uuid-abc123"


async def test_set_oidc_conflict_returns_409(client: AsyncClient, auth_headers: dict) -> None:
    user1 = await _create_editor(client, auth_headers, username="oidcuser1")
    user2 = await _create_editor(client, auth_headers, username="oidcuser2")
    sub = "same-provider-uuid"
    r1 = await client.patch(
        f"/admin/users/{user1['id']}/set-oidc",
        json={"oidc_sub": sub},
        headers=auth_headers,
    )
    assert r1.status_code == 200
    r2 = await client.patch(
        f"/admin/users/{user2['id']}/set-oidc",
        json={"oidc_sub": sub},
        headers=auth_headers,
    )
    assert r2.status_code == 409
