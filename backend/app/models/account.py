import uuid
from datetime import datetime

from sqlalchemy import ForeignKey, Index, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, IdMixin, TimestampMixin


def user_fk(**kw):
    return mapped_column(ForeignKey("users.id", ondelete="CASCADE"), **kw)


class User(IdMixin, TimestampMixin, Base):
    __tablename__ = "users"

    email: Mapped[str] = mapped_column(String(320), unique=True)  # stored lower-case
    password_hash: Mapped[str] = mapped_column(String(255))
    name: Mapped[str] = mapped_column(String(120))
    is_active: Mapped[bool] = mapped_column(default=True, server_default="true")
    last_seen_at: Mapped[datetime | None] = mapped_column(index=True)

    profile: Mapped["UserProfile"] = relationship(back_populates="user", cascade="all, delete-orphan")
    preferences: Mapped["UserPreferences"] = relationship(back_populates="user", cascade="all, delete-orphan")
    admin: Mapped["AdminUser | None"] = relationship(foreign_keys="AdminUser.user_id", passive_deletes=True)


class UserProfile(TimestampMixin, Base):
    __tablename__ = "user_profiles"

    user_id: Mapped[uuid.UUID] = user_fk(primary_key=True)
    age_range: Mapped[str | None] = mapped_column(String(20))
    clothing_category: Mapped[str | None] = mapped_column(String(40))
    height_cm: Mapped[int | None]
    measurements: Mapped[dict] = mapped_column(default=dict, server_default="{}")
    country: Mapped[str | None] = mapped_column(String(80))
    city: Mapped[str | None] = mapped_column(String(120))
    onboarded_at: Mapped[datetime | None]

    user: Mapped[User] = relationship(back_populates="profile")


class UserPreferences(TimestampMixin, Base):
    __tablename__ = "user_preferences"

    user_id: Mapped[uuid.UUID] = user_fk(primary_key=True)
    styles: Mapped[list] = mapped_column(default=list, server_default="[]")
    favorite_colors: Mapped[list] = mapped_column(default=list, server_default="[]")
    occasions: Mapped[list] = mapped_column(default=list, server_default="[]")
    fashion_notes: Mapped[str | None] = mapped_column(Text)
    budget_range: Mapped[str | None] = mapped_column(String(40))
    photo_retention_days: Mapped[int] = mapped_column(default=90, server_default="90")
    # Separate, explicit opt-in. Nothing in this codebase trains on photographs.
    training_consent: Mapped[bool] = mapped_column(default=False, server_default="false")

    user: Mapped[User] = relationship(back_populates="preferences")


class AuthSession(IdMixin, Base):
    """One row per sign-in, so logging out really revokes the JWT."""

    __tablename__ = "auth_sessions"

    user_id: Mapped[uuid.UUID] = user_fk(index=True)
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())
    expires_at: Mapped[datetime] = mapped_column(index=True)


class PasswordResetToken(IdMixin, Base):
    __tablename__ = "password_reset_tokens"

    user_id: Mapped[uuid.UUID] = user_fk(index=True)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())
    expires_at: Mapped[datetime]
    used_at: Mapped[datetime | None]


class ConsentRecord(IdMixin, Base):
    __tablename__ = "consent_records"

    user_id: Mapped[uuid.UUID] = user_fk(index=True)
    kind: Mapped[str] = mapped_column(String(40))  # photo_analysis | virtual_tryon | model_training
    granted: Mapped[bool]
    policy_version: Mapped[str] = mapped_column(String(20))
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())


class AdminUser(IdMixin, TimestampMixin, Base):
    __tablename__ = "admin_users"

    user_id: Mapped[uuid.UUID] = user_fk(unique=True)
    granted_by: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))


class Notification(IdMixin, Base):
    __tablename__ = "notifications"
    __table_args__ = (Index("ix_notifications_user_created", "user_id", "created_at"),)

    user_id: Mapped[uuid.UUID] = user_fk()
    title: Mapped[str] = mapped_column(String(160))
    body: Mapped[str] = mapped_column(Text)
    link: Mapped[str | None] = mapped_column(String(200))
    read_at: Mapped[datetime | None]
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())
