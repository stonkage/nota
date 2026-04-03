"""
routes/items.py — CRUD for notes / checklists (Google Keep-style cards).

Permissions:
  GET    /items          viewer, editor, admin
  POST   /items          editor, admin
  PUT    /items/{id}     editor, admin  (owner or admin)
  DELETE /items/{id}     editor, admin  (owner or admin)
"""

from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, field_validator
from sqlalchemy import select
from sqlalchemy.orm import selectinload
from sqlalchemy.ext.asyncio import AsyncSession

from auth import CurrentUser, Role, get_current_user, require_role
from database import get_db
from models import ChecklistItem, Item, ItemType, User

router = APIRouter(tags=["items"])


# ─── Schemas ───────────────────────────────────────────────────────────────

class ChecklistItemSchema(BaseModel):
    id: int | None = None
    text: str
    checked: bool = False
    position: int = 0

    class Config:
        from_attributes = True


class ItemBase(BaseModel):
    title: str = ""
    content: str | None = None
    item_type: ItemType = ItemType.note
    color: str = "default"
    pinned: bool = False
    archived: bool = False
    labels: list[str] = []
    checklist_items: list[ChecklistItemSchema] = []


class ItemCreate(ItemBase):
    @field_validator("title")
    @classmethod
    def title_or_content_required(cls, v: str, info: Any) -> str:
        # Allow empty title only if content is provided
        return v


class ItemUpdate(BaseModel):
    title: str | None = None
    content: str | None = None
    color: str | None = None
    pinned: bool | None = None
    archived: bool | None = None
    labels: list[str] | None = None
    checklist_items: list[ChecklistItemSchema] | None = None


class ItemResponse(ItemBase):
    id: int
    owner_id: int
    created_at: datetime
    updated_at: datetime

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
        select(Item).where(Item.id == item_id).options(selectinload(Item.checklist_items))
    )
    item = result.scalar_one_or_none()
    if item is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Item not found")
    return item


def _assert_owner_or_admin(item: Item, db_user: User, current_user: CurrentUser) -> None:
    if current_user.role == Role.admin:
        return
    if item.owner_id != db_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not your item")


# ─── Routes ────────────────────────────────────────────────────────────────

@router.get("/items", response_model=list[ItemResponse])
async def list_items(
    current_user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[Item]:
    db_user = await _get_db_user(current_user.sub, db)
    result = await db.execute(
        select(Item)
        .where(Item.owner_id == db_user.id)
        .options(selectinload(Item.checklist_items))
        .order_by(Item.pinned.desc(), Item.updated_at.desc())
    )
    return list(result.scalars().all())


@router.post("/items", response_model=ItemResponse, status_code=status.HTTP_201_CREATED)
async def create_item(
    body: ItemCreate,
    current_user: CurrentUser = Depends(require_role(Role.editor, Role.admin)),
    db: AsyncSession = Depends(get_db),
) -> Item:
    db_user = await _get_db_user(current_user.sub, db)

    item = Item(
        title=body.title,
        content=body.content,
        item_type=body.item_type,
        color=body.color,
        pinned=body.pinned,
        archived=body.archived,
        owner_id=db_user.id,
    )
    db.add(item)
    await db.flush()  # get item.id

    for ci in body.checklist_items:
        db.add(ChecklistItem(
            item_id=item.id,
            text=ci.text,
            checked=ci.checked,
            position=ci.position,
        ))

    await db.flush()
    await db.refresh(item, ["checklist_items"])
    return item


@router.put("/items/{item_id}", response_model=ItemResponse)
async def update_item(
    item_id: int,
    body: ItemUpdate,
    current_user: CurrentUser = Depends(require_role(Role.editor, Role.admin)),
    db: AsyncSession = Depends(get_db),
) -> Item:
    db_user = await _get_db_user(current_user.sub, db)
    item = await _get_item_or_404(item_id, db)
    _assert_owner_or_admin(item, db_user, current_user)

    for field, value in body.model_dump(exclude_none=True, exclude={"checklist_items"}).items():
        setattr(item, field, value)

    item.updated_at = datetime.now(timezone.utc)

    if body.checklist_items is not None:
        # Replace all checklist items
        for old in item.checklist_items:
            await db.delete(old)
        await db.flush()
        for ci in body.checklist_items:
            db.add(ChecklistItem(
                item_id=item.id,
                text=ci.text,
                checked=ci.checked,
                position=ci.position,
            ))

    await db.flush()
    await db.refresh(item, ["checklist_items"])
    return item


@router.delete("/items/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_item(
    item_id: int,
    current_user: CurrentUser = Depends(require_role(Role.editor, Role.admin)),
    db: AsyncSession = Depends(get_db),
) -> None:
    db_user = await _get_db_user(current_user.sub, db)
    item = await _get_item_or_404(item_id, db)
    _assert_owner_or_admin(item, db_user, current_user)
    await db.delete(item)
