import uuid
from datetime import datetime
from decimal import Decimal

from sqlalchemy import ForeignKey, Index, Numeric, String, Text, UniqueConstraint, func, text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.account import user_fk
from app.models.base import Base, IdMixin, TimestampMixin


class Product(IdMixin, TimestampMixin, Base):
    """Real listings only: typed in by an admin or imported from an affiliate feed."""

    __tablename__ = "products"
    __table_args__ = (
        UniqueConstraint("source", "external_id"),
        Index("ix_products_active_category_price", "is_active", "category", "price"),
    )

    source: Mapped[str] = mapped_column(String(80))
    external_id: Mapped[str] = mapped_column(String(200))
    name: Mapped[str] = mapped_column(String(300))
    brand: Mapped[str] = mapped_column(String(120), index=True)
    description: Mapped[str] = mapped_column(Text, default="")
    category: Mapped[str] = mapped_column(String(60))
    gender: Mapped[str | None] = mapped_column(String(40))
    style: Mapped[str | None] = mapped_column(String(80))
    color_name: Mapped[str | None] = mapped_column(String(60))
    color_hex: Mapped[str | None] = mapped_column(String(7))
    sizes: Mapped[list] = mapped_column(default=list, server_default="[]")
    price: Mapped[Decimal] = mapped_column(Numeric(10, 2))
    currency: Mapped[str] = mapped_column(String(3), default="INR")
    price_checked_at: Mapped[datetime] = mapped_column(server_default=func.now())
    image_url: Mapped[str] = mapped_column(Text)
    product_url: Mapped[str] = mapped_column(Text)
    is_active: Mapped[bool] = mapped_column(default=True, server_default="true")


class Plan(TimestampMixin, Base):
    __tablename__ = "plans"

    code: Mapped[str] = mapped_column(String(20), primary_key=True)  # free | pro | premium
    name: Mapped[str] = mapped_column(String(60))
    tagline: Mapped[str] = mapped_column(String(200), default="")
    price_inr: Mapped[int]  # whole rupees per 30 days
    features: Mapped[list]
    limits: Mapped[dict]
    position: Mapped[int]


class Subscription(IdMixin, TimestampMixin, Base):
    __tablename__ = "subscriptions"
    __table_args__ = (
        Index("uq_subscriptions_one_active", "user_id", unique=True, postgresql_where=text("status = 'active'")),
    )

    user_id: Mapped[uuid.UUID] = user_fk(index=True)
    plan_code: Mapped[str] = mapped_column(ForeignKey("plans.code"))
    status: Mapped[str] = mapped_column(String(20))  # active | expired | cancelled | replaced
    source: Mapped[str] = mapped_column(String(20))  # payment | admin
    starts_at: Mapped[datetime]
    ends_at: Mapped[datetime | None] = mapped_column(index=True)

    plan: Mapped[Plan] = relationship()


class Payment(IdMixin, TimestampMixin, Base):
    __tablename__ = "payments"

    # Kept without the user link after account deletion, for accounting.
    user_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), index=True)
    subscription_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("subscriptions.id", ondelete="SET NULL"))
    plan_code: Mapped[str] = mapped_column(ForeignKey("plans.code"))
    provider: Mapped[str] = mapped_column(String(20), default="razorpay")
    provider_order_id: Mapped[str] = mapped_column(String(80), unique=True)
    provider_payment_id: Mapped[str | None] = mapped_column(String(80), unique=True)
    amount_paise: Mapped[int]
    currency: Mapped[str] = mapped_column(String(3), default="INR")
    status: Mapped[str] = mapped_column(String(20))  # created | paid | failed
    verified_at: Mapped[datetime | None]
