"""Tests for /items/* endpoints: CRUD, permissions, sharing."""

import pytest
from httpx import AsyncClient


# ─── Helpers ─────────────────────────────────────────────────────────────────

async def _create_note(
    client: AsyncClient,
    headers: dict,
    title: str = "My Note",
    content: str = "Hello world",
) -> dict:
    r = await client.post(
        "/items",
        json={"title": title, "content": content, "item_type": "note"},
        headers=headers,
    )
    assert r.status_code == 201, r.text
    return r.json()


# ─── List items ───────────────────────────────────────────────────────────────

async def test_list_items_empty(client: AsyncClient, auth_headers: dict) -> None:
    r = await client.get("/items", headers=auth_headers)
    assert r.status_code == 200
    assert r.json() == []


async def test_list_items_returns_own_items(client: AsyncClient, auth_headers: dict) -> None:
    await _create_note(client, auth_headers)
    r = await client.get("/items", headers=auth_headers)
    assert r.status_code == 200
    assert len(r.json()) == 1


async def test_list_items_unauthenticated_returns_401(client: AsyncClient) -> None:
    r = await client.get("/items")
    assert r.status_code == 401


# ─── Create items ─────────────────────────────────────────────────────────────

async def test_create_note_success(client: AsyncClient, auth_headers: dict) -> None:
    r = await client.post(
        "/items",
        json={"title": "Test Note", "content": "Some text", "item_type": "note"},
        headers=auth_headers,
    )
    assert r.status_code == 201
    body = r.json()
    assert body["title"] == "Test Note"
    assert body["content"] == "Some text"
    assert body["item_type"] == "note"
    assert "id" in body


async def test_create_list_with_checklist_items(client: AsyncClient, auth_headers: dict) -> None:
    r = await client.post(
        "/items",
        json={
            "title": "Shopping",
            "item_type": "list",
            "checklist_items": [
                {"text": "Milk", "checked": False},
                {"text": "Eggs", "checked": False},
            ],
        },
        headers=auth_headers,
    )
    assert r.status_code == 201
    body = r.json()
    assert body["item_type"] == "list"
    assert len(body["checklist_items"]) == 2
    texts = {ci["text"] for ci in body["checklist_items"]}
    assert texts == {"Milk", "Eggs"}


async def test_create_pinned_item(client: AsyncClient, auth_headers: dict) -> None:
    r = await client.post(
        "/items",
        json={"title": "Pinned", "content": "important", "item_type": "note", "pinned": True},
        headers=auth_headers,
    )
    assert r.status_code == 201
    assert r.json()["pinned"] is True


async def test_viewer_cannot_create_items(
    client: AsyncClient, admin_token: str, auth_headers: dict
) -> None:
    # Admin creates a viewer user
    r = await client.post(
        "/admin/users",
        json={"username": "vieweruser", "password": "viewpass99", "role": "viewer"},
        headers=auth_headers,
    )
    assert r.status_code == 201

    # Viewer logs in
    login = await client.post(
        "/auth/login", json={"username": "vieweruser", "password": "viewpass99"}
    )
    viewer_token = login.json()["access_token"]
    viewer_headers = {"Authorization": f"Bearer {viewer_token}"}

    r = await client.post(
        "/items",
        json={"title": "Not allowed", "content": "x", "item_type": "note"},
        headers=viewer_headers,
    )
    assert r.status_code == 403


# ─── Get single item ──────────────────────────────────────────────────────────

async def test_get_item_by_id(client: AsyncClient, auth_headers: dict) -> None:
    item = await _create_note(client, auth_headers, title="Detail Test")
    r = await client.get(f"/items/{item['id']}", headers=auth_headers)
    assert r.status_code == 200
    assert r.json()["title"] == "Detail Test"


async def test_get_item_not_found_returns_404(client: AsyncClient, auth_headers: dict) -> None:
    r = await client.get("/items/999999", headers=auth_headers)
    assert r.status_code == 404


async def test_get_other_users_item_returns_403(
    client: AsyncClient, auth_headers: dict, editor_headers: dict
) -> None:
    item = await _create_note(client, auth_headers, title="Admin only")
    # Editor tries to fetch admin's item
    r = await client.get(f"/items/{item['id']}", headers=editor_headers)
    assert r.status_code == 403


# ─── Update items ─────────────────────────────────────────────────────────────

async def test_update_note_title(client: AsyncClient, auth_headers: dict) -> None:
    item = await _create_note(client, auth_headers, title="Old Title")
    r = await client.put(
        f"/items/{item['id']}",
        json={"title": "New Title"},
        headers=auth_headers,
    )
    assert r.status_code == 200
    assert r.json()["title"] == "New Title"


async def test_update_item_pin(client: AsyncClient, auth_headers: dict) -> None:
    item = await _create_note(client, auth_headers)
    r = await client.put(
        f"/items/{item['id']}",
        json={"pinned": True},
        headers=auth_headers,
    )
    assert r.status_code == 200
    assert r.json()["pinned"] is True


async def test_update_checklist_items(client: AsyncClient, auth_headers: dict) -> None:
    item = await client.post(
        "/items",
        json={
            "title": "List",
            "item_type": "list",
            "checklist_items": [{"text": "Task A", "checked": False}],
        },
        headers=auth_headers,
    )
    item_id = item.json()["id"]
    r = await client.put(
        f"/items/{item_id}",
        json={"checklist_items": [{"text": "Task A", "checked": True}]},
        headers=auth_headers,
    )
    assert r.status_code == 200
    assert r.json()["checklist_items"][0]["checked"] is True


# ─── Trash / delete ───────────────────────────────────────────────────────────

async def test_trash_item(client: AsyncClient, auth_headers: dict) -> None:
    item = await _create_note(client, auth_headers)
    r = await client.put(
        f"/items/{item['id']}",
        json={"trashed": True},
        headers=auth_headers,
    )
    assert r.status_code == 200
    assert r.json()["trashed"] is True
    assert r.json()["trashed_at"] is not None


async def test_hard_delete_item(client: AsyncClient, auth_headers: dict) -> None:
    item = await _create_note(client, auth_headers)
    r = await client.delete(f"/items/{item['id']}", headers=auth_headers)
    assert r.status_code == 204
    # Confirm it's gone
    r2 = await client.get(f"/items/{item['id']}", headers=auth_headers)
    assert r2.status_code == 404


async def test_editor_cannot_delete_other_users_item(
    client: AsyncClient, auth_headers: dict, editor_headers: dict
) -> None:
    item = await _create_note(client, auth_headers, title="Admin item")
    r = await client.delete(f"/items/{item['id']}", headers=editor_headers)
    assert r.status_code == 403


# ─── Sharing ──────────────────────────────────────────────────────────────────

async def test_share_item_with_another_user(
    client: AsyncClient, auth_headers: dict, editor_token: str
) -> None:
    item = await _create_note(client, auth_headers)
    r = await client.post(
        f"/items/{item['id']}/shares",
        json={"username": "editoruser", "can_edit": True},
        headers=auth_headers,
    )
    assert r.status_code == 201

    # Editor should now see the item
    editor_headers = {"Authorization": f"Bearer {editor_token}"}
    r2 = await client.get("/items", headers=editor_headers)
    ids = [i["id"] for i in r2.json()]
    assert item["id"] in ids


async def test_unshare_item(
    client: AsyncClient, auth_headers: dict, editor_token: str
) -> None:
    item = await _create_note(client, auth_headers)
    # Share first
    share_r = await client.post(
        f"/items/{item['id']}/shares",
        json={"username": "editoruser", "can_edit": True},
        headers=auth_headers,
    )
    assert share_r.status_code == 201
    user_id = share_r.json()["user_id"]

    # Unshare
    r = await client.delete(
        f"/items/{item['id']}/shares/{user_id}",
        headers=auth_headers,
    )
    assert r.status_code == 204

    # Editor should no longer see it
    editor_headers = {"Authorization": f"Bearer {editor_token}"}
    r2 = await client.get("/items", headers=editor_headers)
    ids = [i["id"] for i in r2.json()]
    assert item["id"] not in ids
