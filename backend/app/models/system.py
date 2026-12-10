import uuid
from datetime import datetime

from sqlalchemy import ForeignKey, Index, String, Text, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column

from app.models.account import user_fk
from app.models.base import Base, IdMixin, TimestampMixin


class UsageLog(IdMixin, Base):
    """Every metered action. Quotas are counted from here, so failures never cost the user."""

    __tablename__ = "usage_logs"
    __table_args__ = (Index("ix_usage_logs_user_kind_created", "user_id", "kind", "created_at"),)

    user_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    kind: Mapped[str] = mapped_column(String(40))
    status: Mapped[str] = mapped_column(String(12))  # pending | success | failed
    provider: Mapped[str | None] = mapped_column(String(40))
    model: Mapped[str | None] = mapped_column(String(80))
    input_tokens: Mapped[int | None]
    output_tokens: Mapped[int | None]
    latency_ms: Mapped[int | None]
    created_at: Mapped[datetime] = mapped_column(server_default=func.now(), index=True)


class ErrorLog(IdMixin, Base):
    __tablename__ = "error_logs"

    method: Mapped[str] = mapped_column(String(10))
    path: Mapped[str] = mapped_column(String(300))
    kind: Mapped[str] = mapped_column(String(120))
    message: Mapped[str] = mapped_column(Text)
    detail: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(server_default=func.now(), index=True)


class FashionCategory(IdMixin, TimestampMixin, Base):
    __tablename__ = "fashion_categories"
    __table_args__ = (UniqueConstraint("kind", "slug"),)

    kind: Mapped[str] = mapped_column(String(20))  # occasion | wardrobe | product | style
    slug: Mapped[str] = mapped_column(String(60))
    label: Mapped[str] = mapped_column(String(80))
    position: Mapped[int] = mapped_column(default=0)
    is_active: Mapped[bool] = mapped_column(default=True, server_default="true")


class SiteContent(TimestampMixin, Base):
    """Admin-editable copy and runtime switches. Secrets live in the environment, never here."""

    __tablename__ = "site_content"

    key: Mapped[str] = mapped_column(String(60), primary_key=True)
    value: Mapped[dict]


class Testimonial(IdMixin, TimestampMixin, Base):
    __tablename__ = "testimonials"

    user_id: Mapped[uuid.UUID] = user_fk(unique=True)
    display_name: Mapped[str] = mapped_column(String(80))
    quote: Mapped[str] = mapped_column(String(400))
    approved: Mapped[bool] = mapped_column(default=False, server_default="false", index=True)


class StoredImage(Base):
    """Used when STORAGE_BACKEND=database."""

    __tablename__ = "stored_images"
    key: Mapped[str] = mapped_column(String(200), primary_key=True)
    data: Mapped[bytes]
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())
