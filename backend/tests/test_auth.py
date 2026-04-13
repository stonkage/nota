"""Tests for /auth/* endpoints: register, login, password change."""

import pytest
from httpx import AsyncClient


# ─── Registration ─────────────────────────────────────────────────────────────

async def test_register_first_user_becomes_admin(client: AsyncClient) -> None:
    r = await client.post(
        "/auth/register",
        json={"username": "alice", "password": "password123"},
    )
    assert r.status_code == 201
    body = r.json()
    assert body["user"]["role"] == "admin"
    assert body["user"]["username"] == "alice"
    assert "access_token" in body


async def test_register_second_user_becomes_editor(client: AsyncClient) -> None:
    await client.post("/auth/register", json={"username": "alice", "password": "password123"})
    r = await client.post("/auth/register", json={"username": "bob", "password": "password123"})
    assert r.status_code == 201
    assert r.json()["user"]["role"] == "editor"


async def test_register_duplicate_username_returns_409(client: AsyncClient) -> None:
    await client.post("/auth/register", json={"username": "alice", "password": "password123"})
    r = await client.post("/auth/register", json={"username": "alice", "password": "password123"})
    assert r.status_code == 409


async def test_register_username_case_insensitive(client: AsyncClient) -> None:
    """Default setting: case_insensitive_usernames=true, so Alice == alice."""
    await client.post("/auth/register", json={"username": "Alice", "password": "password123"})
    r = await client.post("/auth/register", json={"username": "alice", "password": "password123"})
    assert r.status_code == 409


async def test_register_username_too_short_returns_422(client: AsyncClient) -> None:
    r = await client.post("/auth/register", json={"username": "ab", "password": "password123"})
    assert r.status_code == 422


async def test_register_password_too_short_returns_422(client: AsyncClient) -> None:
    """Default min_password_length is 8."""
    r = await client.post("/auth/register", json={"username": "alice", "password": "short"})
    assert r.status_code == 422


async def test_register_with_email(client: AsyncClient) -> None:
    r = await client.post(
        "/auth/register",
        json={"username": "alice", "password": "password123", "email": "alice@example.com"},
    )
    assert r.status_code == 201
    assert r.json()["user"]["email"] == "alice@example.com"


# ─── Login ────────────────────────────────────────────────────────────────────

async def test_login_success(client: AsyncClient) -> None:
    await client.post("/auth/register", json={"username": "alice", "password": "password123"})
    r = await client.post("/auth/login", json={"username": "alice", "password": "password123"})
    assert r.status_code == 200
    body = r.json()
    assert "access_token" in body
    assert body["user"]["username"] == "alice"


async def test_login_wrong_password_returns_401(client: AsyncClient) -> None:
    await client.post("/auth/register", json={"username": "alice", "password": "password123"})
    r = await client.post("/auth/login", json={"username": "alice", "password": "wrongpass"})
    assert r.status_code == 401


async def test_login_nonexistent_user_returns_401(client: AsyncClient) -> None:
    r = await client.post("/auth/login", json={"username": "nobody", "password": "password123"})
    assert r.status_code == 401


async def test_login_case_insensitive_username(client: AsyncClient) -> None:
    await client.post("/auth/register", json={"username": "Alice", "password": "password123"})
    r = await client.post("/auth/login", json={"username": "alice", "password": "password123"})
    assert r.status_code == 200


# ─── Password change ──────────────────────────────────────────────────────────

async def test_change_password_success(client: AsyncClient, admin_token: str) -> None:
    r = await client.put(
        "/auth/password",
        json={"current_password": "adminpass123", "new_password": "newpassword99"},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert r.status_code == 204
    # Verify new password works
    login = await client.post(
        "/auth/login",
        json={"username": "adminuser", "password": "newpassword99"},
    )
    assert login.status_code == 200


async def test_change_password_wrong_current_returns_400(
    client: AsyncClient, admin_token: str
) -> None:
    r = await client.put(
        "/auth/password",
        json={"current_password": "wrongcurrent", "new_password": "newpassword99"},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert r.status_code == 400


async def test_change_password_unauthenticated_returns_401(client: AsyncClient) -> None:
    r = await client.put(
        "/auth/password",
        json={"current_password": "anything", "new_password": "newpassword99"},
    )
    assert r.status_code == 401
