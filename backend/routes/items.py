"""
routes/items.py — CRUD for notes / checklists / images + sharing.
"""

from datetime import datetime, timedelta, timezone
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, field_validator
from sqlalchemy import delete, or_, select
from sqlalchemy.orm import selectinload
from sqlalchemy.ext.asyncio import AsyncSession

from app_settings import get_all_settings, get_setting_raw
from auth import CurrentUser, Role, get_current_user, require_role
from database import get_db
from models import ChecklistItem, Item, ItemShare, ItemType, User, UserLabel

router = APIRouter(tags=["items"])


# ─── Schemas ───────────────────────────────────────────────────────────────

class ChecklistItemSchema(BaseModel):
    id: int | None = None
    text: str
    checked: bool = False
    position: int = 0
    category: str | None = None

    class Config:
        from_attributes = True


class ShareInfo(BaseModel):
    user_id: int
    username: str
    display_name: str | None
    can_edit: bool

    class Config:
        from_attributes = True


class ItemBase(BaseModel):
    title: str = ""
    content: str | None = None
    item_type: ItemType = ItemType.note
    color: str = "default"
    pinned: bool = False
    archived: bool = False
    trashed: bool = False
    labels: list[str] = []
    checklist_items: list[ChecklistItemSchema] = []
    code_language: str | None = None
    completed_behavior: str = "stay"


class ItemCreate(ItemBase):
    @field_validator("title")
    @classmethod
    def title_or_content_required(cls, v: str, info: Any) -> str:
        return v


class ItemUpdate(BaseModel):
    title: str | None = None
    content: str | None = None
    color: str | None = None
    pinned: bool | None = None
    archived: bool | None = None
    trashed: bool | None = None
    labels: list[str] | None = None
    checklist_items: list[ChecklistItemSchema] | None = None
    code_language: str | None = None
    completed_behavior: str | None = None


class ShareRequest(BaseModel):
    username: str
    can_edit: bool = True


class ItemResponse(ItemBase):
    id: int
    owner_id: int
    owner_username: str = ""
    trashed_at: datetime | None
    created_at: datetime
    updated_at: datetime
    shares: list[ShareInfo] = []
    is_shared_with_me: bool = False

    class Config:
        from_attributes = True


# ─── Helpers ───────────────────────────────────────────────────────────────

async def _get_db_user(sub: str, db: AsyncSession) -> User:
    result = await db.execute(select(User).where(User.sub == sub))
    user = result.scalar_one_or_none()
    if user is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User not found")
    return user


async def _get_item_or_404(item_id: int, db: AsyncSession) -> Item:
    result = await db.execute(
        select(Item)
        .where(Item.id == item_id)
        .options(
            selectinload(Item.checklist_items),
            selectinload(Item.shares).selectinload(ItemShare.user),
            selectinload(Item.owner),
        )
    )
    item = result.scalar_one_or_none()
    if item is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Item not found")
    return item


def _assert_can_view(item: Item, db_user: User, current_user: CurrentUser) -> None:
    if current_user.role == Role.admin:
        return
    if item.owner_id == db_user.id:
        return
    if any(s.user_id == db_user.id for s in item.shares):
        return
    raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="No access")


def _assert_can_edit(item: Item, db_user: User, current_user: CurrentUser) -> None:
    if current_user.role == Role.admin:
        return
    if item.owner_id == db_user.id:
        return
    share = next((s for s in item.shares if s.user_id == db_user.id), None)
    if share and share.can_edit:
        return
    raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="No edit access")


def _build_response(item: Item, db_user_id: int) -> dict:
    checklist_items = [
        {"id": ci.id, "text": ci.text, "checked": ci.checked, "position": ci.position, "category": ci.category}
        for ci in item.checklist_items
    ]
    shares = [
        {"user_id": s.user_id, "username": s.user.username, "display_name": s.user.display_name, "can_edit": s.can_edit}
        for s in item.shares
    ]
    return {
        "id": item.id,
        "title": item.title,
        "content": item.content,
        "item_type": item.item_type.value,
        "color": item.color,
        "pinned": item.pinned,
        "archived": item.archived,
        "trashed": item.trashed,
        "trashed_at": item.trashed_at,
        "labels": item.labels,
        "code_language": item.code_language,
        "completed_behavior": item.completed_behavior,
        "created_at": item.created_at,
        "updated_at": item.updated_at,
        "owner_id": item.owner_id,
        "owner_username": item.owner.username if item.owner else "",
        "checklist_items": checklist_items,
        "shares": shares,
        "is_shared_with_me": item.owner_id != db_user_id,
    }


async def _cleanup_expired_trash(owner_id: int, retention_days: int, db: AsyncSession) -> None:
    if retention_days <= 0:
        return
    cutoff = datetime.now(timezone.utc) - timedelta(days=retention_days)
    await db.execute(
        delete(Item).where(
            Item.owner_id == owner_id,
            Item.trashed == True,  # noqa: E712
            Item.trashed_at < cutoff,
        )
    )


# ─── Routes ────────────────────────────────────────────────────────────────

@router.get("/items", response_model=list[dict])
async def list_items(
    current_user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[dict]:
    db_user = await _get_db_user(current_user.sub, db)

    # An API token only sees the notes it was made for, and never empties the trash.
    scoped = current_user.token_items is not None
    if not scoped:
        settings = await get_all_settings(db)
        await _cleanup_expired_trash(db_user.id, settings["trash_retention_days"], db)

    # Own items + items shared with me
    conditions = [or_(
        Item.owner_id == db_user.id,
        Item.id.in_(select(ItemShare.item_id).where(ItemShare.user_id == db_user.id)),
    )]
    if scoped:
        conditions.append(Item.id.in_(current_user.token_items or [-1]))
    result = await db.execute(
        select(Item)
        .where(*conditions)
        .options(
            selectinload(Item.checklist_items),
            selectinload(Item.shares).selectinload(ItemShare.user),
            selectinload(Item.owner),
        )
        .order_by(Item.pinned.desc(), Item.updated_at.desc())
    )
    items = result.scalars().all()
    return [_build_response(item, db_user.id) for item in items]


@router.post("/items", response_model=dict, status_code=status.HTTP_201_CREATED)
async def create_item(
    body: ItemCreate,
    current_user: CurrentUser = Depends(require_role(Role.editor, Role.admin)),
    db: AsyncSession = Depends(get_db),
) -> dict:
    db_user = await _get_db_user(current_user.sub, db)

    item = Item(
        title=body.title,
        content=body.content,
        item_type=body.item_type,
        color=body.color,
        pinned=body.pinned,
        archived=body.archived,
        labels=body.labels,
        code_language=body.code_language,
        completed_behavior=body.completed_behavior,
        owner_id=db_user.id,
    )
    db.add(item)
    await db.flush()

    for ci in body.checklist_items:
        db.add(ChecklistItem(
            item_id=item.id,
            text=ci.text,
            checked=ci.checked,
            position=ci.position,
            category=ci.category,
        ))

    await db.flush()
    item = await _get_item_or_404(item.id, db)
    return _build_response(item, db_user.id)


@router.put("/items/{item_id}", response_model=dict)
async def update_item(
    item_id: int,
    body: ItemUpdate,
    current_user: CurrentUser = Depends(require_role(Role.editor, Role.admin)),
    db: AsyncSession = Depends(get_db),
) -> dict:
    db_user = await _get_db_user(current_user.sub, db)
    item = await _get_item_or_404(item_id, db)
    _assert_can_edit(item, db_user, current_user)

    for field, value in body.model_dump(
        exclude_none=True, exclude={"checklist_items", "trashed"}
    ).items():
        setattr(item, field, value)

    if body.trashed is not None:
        item.trashed = body.trashed
        item.trashed_at = datetime.now(timezone.utc) if body.trashed else None
        if body.trashed:
            item.archived = False

    item.updated_at = datetime.now(timezone.utc)

    if body.checklist_items is not None:
        for old in item.checklist_items:
            await db.delete(old)
        await db.flush()
        for ci in body.checklist_items:
            db.add(ChecklistItem(
                item_id=item.id,
                text=ci.text,
                checked=ci.checked,
                position=ci.position,
                category=ci.category,
            ))

    await db.flush()

    # Re-query so all nested relationships (shares.user, owner) are loaded
    item = await _get_item_or_404(item_id, db)

    if (
        item.item_type == ItemType.list
        and not item.archived
        and not item.trashed
        and item.checklist_items
    ):
        settings = await get_all_settings(db)
        if settings["auto_archive_completed_lists"]:
            if all(ci.checked for ci in item.checklist_items):
                item.archived = True
                await db.flush()

    # Commit before returning so the response is only sent after the data
    # is visible to other sessions — prevents the client's follow-up GET
    # from reading stale (pre-commit) data.
    await db.commit()
    # Reload from the database: without this the session hands back the item it already
    # loaded, and the response showed the checklist from before a replace.
    db.expire_all()
    item = await _get_item_or_404(item_id, db)
    return _build_response(item, db_user.id)


@router.delete("/items/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_item(
    item_id: int,
    current_user: CurrentUser = Depends(require_role(Role.editor, Role.admin)),
    db: AsyncSession = Depends(get_db),
) -> None:
    db_user = await _get_db_user(current_user.sub, db)
    item = await _get_item_or_404(item_id, db)
    # Only owner or admin can permanently delete
    if current_user.role != Role.admin and item.owner_id != db_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only the owner can delete")
    await db.delete(item)


# ─── Share routes ───────────────────────────────────────────────────────────

@router.get("/items/{item_id}/shares", response_model=list[ShareInfo])
async def get_shares(
    item_id: int,
    current_user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[ShareInfo]:
    db_user = await _get_db_user(current_user.sub, db)
    item = await _get_item_or_404(item_id, db)
    _assert_can_view(item, db_user, current_user)
    return [
        ShareInfo(
            user_id=s.user_id,
            username=s.user.username,
            display_name=s.user.display_name,
            can_edit=s.can_edit,
        )
        for s in item.shares
    ]


@router.post("/items/{item_id}/shares", status_code=status.HTTP_201_CREATED, response_model=ShareInfo)
async def share_item(
    item_id: int,
    body: ShareRequest,
    current_user: CurrentUser = Depends(require_role(Role.editor, Role.admin)),
    db: AsyncSession = Depends(get_db),
) -> ShareInfo:
    db_user = await _get_db_user(current_user.sub, db)
    item = await _get_item_or_404(item_id, db)

    if current_user.role != Role.admin and item.owner_id != db_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only the owner can share")

    # Respect case_insensitive_usernames setting when looking up the share target
    lookup_name = body.username.strip()
    if await get_setting_raw(db, "case_insensitive_usernames") == "true":
        lookup_name = lookup_name.lower()
    target = (await db.execute(select(User).where(User.sub == lookup_name))).scalar_one_or_none()
    if target is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    if target.id == db_user.id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Cannot share with yourself")

    existing = (await db.execute(
        select(ItemShare).where(ItemShare.item_id == item_id, ItemShare.user_id == target.id)
    )).scalar_one_or_none()

    if existing:
        existing.can_edit = body.can_edit
        share = existing
    else:
        share = ItemShare(item_id=item_id, user_id=target.id, can_edit=body.can_edit)
        db.add(share)

    await db.flush()
    await db.refresh(share)
    return ShareInfo(
        user_id=target.id,
        username=target.username,
        display_name=target.display_name,
        can_edit=share.can_edit,
    )


@router.delete("/items/{item_id}/shares/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
async def remove_share(
    item_id: int,
    user_id: int,
    current_user: CurrentUser = Depends(require_role(Role.editor, Role.admin)),
    db: AsyncSession = Depends(get_db),
) -> None:
    db_user = await _get_db_user(current_user.sub, db)
    item = await _get_item_or_404(item_id, db)

    # Only the item owner or an admin may remove any share.
    # A shared user may only remove themselves (self-removal from a share).
    if current_user.role != Role.admin and item.owner_id != db_user.id:
        if db_user.id != user_id:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not allowed")


    await db.execute(
        delete(ItemShare).where(ItemShare.item_id == item_id, ItemShare.user_id == user_id)
    )


# ─── Backup / Restore ──────────────────────────────────────────────────────

class BackupOptions(BaseModel):
    include_trashed: bool = True
    include_archived: bool = True


@router.get("/backup")
async def backup_items(
    include_trashed: bool = True,
    include_archived: bool = True,
    current_user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    """Export the current user's own items as a JSON blob."""
    db_user = await _get_db_user(current_user.sub, db)

    query = (
        select(Item)
        .where(Item.owner_id == db_user.id)
        .options(
            selectinload(Item.checklist_items),
            selectinload(Item.shares).selectinload(ItemShare.user),
            selectinload(Item.owner),
        )
        .order_by(Item.created_at.asc())
    )
    result = await db.execute(query)
    items = result.scalars().all()

    exported = []
    for item in items:
        if not include_trashed and item.trashed:
            continue
        if not include_archived and item.archived and not item.trashed:
            continue
        exported.append(_build_response(item, db_user.id))

    return {
        "version": 1,
        "exported_by": current_user.username,
        "item_count": len(exported),
        "items": exported,
    }


@router.post("/restore", status_code=status.HTTP_200_OK)
async def restore_items(
    body: dict,
    current_user: CurrentUser = Depends(require_role(Role.editor, Role.admin)),
    db: AsyncSession = Depends(get_db),
) -> dict:
    """Import items from a backup blob. Creates new items; never overwrites."""
    db_user = await _get_db_user(current_user.sub, db)

    raw_items = body.get("items")
    if not isinstance(raw_items, list):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid backup format")

    created = 0
    now = datetime.now(timezone.utc)

    for raw in raw_items:
        if not isinstance(raw, dict):
            continue

        # Resolve item_type safely
        try:
            item_type = ItemType(raw.get("item_type", "note"))
        except ValueError:
            item_type = ItemType.note

        item = Item(
            title=str(raw.get("title", ""))[:500],
            content=raw.get("content"),
            item_type=item_type,
            color=str(raw.get("color", "default"))[:30],
            pinned=bool(raw.get("pinned", False)),
            archived=bool(raw.get("archived", False)),
            trashed=bool(raw.get("trashed", False)),
            trashed_at=None,
            labels=[str(l)[:100] for l in raw.get("labels", []) if isinstance(l, str)][:20],
            completed_behavior=str(raw.get("completed_behavior", "stay")) if raw.get("completed_behavior") in ("stay", "hide", "bottom") else "stay",
            created_at=now,
            updated_at=now,
            owner_id=db_user.id,
        )
        db.add(item)
        await db.flush()  # get item.id

        for pos, ci in enumerate(raw.get("checklist_items", [])):
            if not isinstance(ci, dict):
                continue
            db.add(ChecklistItem(
                item_id=item.id,
                text=str(ci.get("text", ""))[:1000],
                checked=bool(ci.get("checked", False)),
                position=pos,
                category=str(ci.get("category", ""))[:100] or None,
            ))

        created += 1

    await db.flush()
    return {"restored": created}
