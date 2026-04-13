"""Tests for GET /health and GET /settings/public."""

import pytest
from httpx import AsyncClient


async def test_health_ok(client: AsyncClient) -> None:
    r = await client.get("/health")
    assert r.status_code == 200
    body = r.json()
    assert body["status"] == "ok"
    assert body["db"] == "connected"


async def test_public_settings_returns_categories(client: AsyncClient) -> None:
    r = await client.get("/settings/public")
    assert r.status_code == 200
    body = r.json()
    assert "grocery_categories" in body
    assert isinstance(body["grocery_categories"], list)


async def test_public_settings_no_auth_required(client: AsyncClient) -> None:
    """Public settings must be reachable without a token."""
    r = await client.get("/settings/public", headers={})
    assert r.status_code == 200
