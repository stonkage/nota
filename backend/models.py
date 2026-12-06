"""
models.py — ORM models: User + Item (notes / checklists).
"""

from datetime import datetime, timezone
from enum import Enum as PyEnum

from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Enum,
    ForeignKey,
    Integer,
    String,
    Text,
)
from sqlalchemy.dialects.postgresql import ARRAY
from sqlalchemy.orm import relationship

from database import Base


class AppSetting(Base):
    """Key-value store for application settings (admin-managed)."""

    __tablename__ = "app_settings"

    key = Column(String(100), primary_key=True)
    value = Column(Text, nullable=True)


def _now() -> datetime:
    return datetime.now(timezone.utc)


class ItemType(PyEnum):
    note = "note"
    list = "list"
    image = "image"
    drawing = "drawing"
    code = "code"
    richtext = "richtext"
    grocery = "grocery"


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    sub = Column(String(255), unique=True, nullable=False, index=True)  # username used as sub
    username = Column(String(255), nullable=False)
    email = Column(String(255), nullable=True)
    role = Column(String(50), nullable=False, default="viewer")
    password_hash = Column(String(255), nullable=True)
    display_name = Column(String(255), nullable=True)
    avatar = Column(Text, nullable=True)  # base64-encoded image
    theme = Column(String(20), nullable=True)          # "light" | "dark"
    accent_color = Column(String(20), nullable=True)   # hex colour, e.g. "#fbbc04"
    created_at = Column(DateTime(timezone=True), default=_now, nullable=False)
    last_login = Column(DateTime(timezone=True), default=_now, onupdate=_now, nullable=False)

    items = relationship("Item", back_populates="owner", cascade="all, delete-orphan")


class Item(Base):
    """A note or a checklist — modelled after Google Keep cards."""

    __tablename__ = "items"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(500), nullable=False, default="")
    content = Column(Text, nullable=True)          # body for notes
    item_type = Column(Enum(ItemType), nullable=False, default=ItemType.note)
    color = Column(String(30), nullable=False, default="default")
    pinned = Column(Boolean, nullable=False, default=False)
    archived = Column(Boolean, nullable=False, default=False)
    trashed = Column(Boolean, nullable=False, default=False)
    trashed_at = Column(DateTime(timezone=True), nullable=True)
    labels = Column(ARRAY(String), nullable=False, server_default="{}", default=list)
    code_language = Column(String(50), nullable=True)
    completed_behavior = Column(String(10), nullable=False, default="stay")
    created_at = Column(DateTime(timezone=True), default=_now, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=_now, onupdate=_now, nullable=False)

    owner_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    owner = relationship("User", back_populates="items")

    # Checklist items stored as JSON-serialised list in a child table
    checklist_items = relationship(
        "ChecklistItem", back_populates="item", cascade="all, delete-orphan"
    )
    shares = relationship("ItemShare", back_populates="item", cascade="all, delete-orphan")


class ItemShare(Base):
    """Grants a user access to an item they don't own."""

    __tablename__ = "item_shares"

    id = Column(Integer, primary_key=True, index=True)
    item_id = Column(Integer, ForeignKey("items.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    can_edit = Column(Boolean, nullable=False, default=True)

    item = relationship("Item", back_populates="shares")
    user = relationship("User")


class UserLabel(Base):
    """Per-user label colour registry."""

    __tablename__ = "user_labels"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    name = Column(String(100), nullable=False)
    color = Column(String(30), nullable=False, default="#fbbc04")

    user = relationship("User")


class ApiToken(Base):
    """A personal API token for scripts and other apps.

    Only the SHA-256 of the token is stored; the token itself is shown once when created.
    A token is limited to the notes in item_ids and can only list them and (when can_edit)
    update them: see auth.get_current_user.
    """

    __tablename__ = "api_tokens"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    name = Column(String(100), nullable=False)
    token_hash = Column(String(64), nullable=False, unique=True, index=True)
    prefix = Column(String(16), nullable=False)
    item_ids = Column(ARRAY(Integer), nullable=False, server_default="{}", default=list)
    can_edit = Column(Boolean, nullable=False, default=True)
    created_at = Column(DateTime(timezone=True), default=_now, nullable=False)
    last_used_at = Column(DateTime(timezone=True), nullable=True)

    user = relationship("User")


class ChecklistItem(Base):
    __tablename__ = "checklist_items"

    id = Column(Integer, primary_key=True, index=True)
    item_id = Column(Integer, ForeignKey("items.id", ondelete="CASCADE"), nullable=False)
    text = Column(String(1000), nullable=False)
    checked = Column(Boolean, nullable=False, default=False)
    position = Column(Integer, nullable=False, default=0)
    category = Column(String(100), nullable=True)

    item = relationship("Item", back_populates="checklist_items")
