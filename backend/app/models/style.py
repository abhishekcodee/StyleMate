import uuid
from datetime import datetime

from sqlalchemy import ForeignKey, Index, String, Text, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.account import user_fk
from app.models.base import Base, IdMixin, TimestampMixin


class UploadedPhoto(IdMixin, Base):
    __tablename__ = "uploaded_photos"

    user_id: Mapped[uuid.UUID] = user_fk(index=True)
    storage_key: Mapped[str] = mapped_column(String(255), unique=True)
    width: Mapped[int]
    height: Mapped[int]
    expires_at: Mapped[datetime] = mapped_column(index=True)
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())


class StyleAnalysis(IdMixin, Base):
    __tablename__ = "style_analysis"
    __table_args__ = (Index("ix_style_analysis_user_created", "user_id", "created_at"),)

    user_id: Mapped[uuid.UUID] = user_fk()
    # The report outlives the photograph it came from.
    photo_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("uploaded_photos.id", ondelete="SET NULL"), index=True
    )
    undertone: Mapped[str] = mapped_column(String(20))
    season: Mapped[str | None] = mapped_column(String(40))
    report: Mapped[dict]
    model: Mapped[str] = mapped_column(String(80))
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())


class StyleReport(IdMixin, Base):
    """Premium long-form report written from the profile, analysis and wardrobe."""

    __tablename__ = "style_reports"

    user_id: Mapped[uuid.UUID] = user_fk(index=True)
    content: Mapped[dict]
    model: Mapped[str] = mapped_column(String(80))
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())


class ColorPalette(IdMixin, TimestampMixin, Base):
    __tablename__ = "color_palettes"

    user_id: Mapped[uuid.UUID] = user_fk(index=True)
    analysis_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("style_analysis.id", ondelete="SET NULL"), index=True
    )
    name: Mapped[str] = mapped_column(String(120))
    colors: Mapped[list]  # [{name, hex}]
    source: Mapped[str] = mapped_column(String(20))  # analysis | guide | custom


class OutfitRecommendation(IdMixin, Base):
    """One request to the stylist; it owns the outfit options that came back."""

    __tablename__ = "outfit_recommendations"
    __table_args__ = (Index("ix_outfit_recommendations_user_created", "user_id", "created_at"),)

    user_id: Mapped[uuid.UUID] = user_fk()
    occasion: Mapped[str] = mapped_column(String(80))
    source: Mapped[str] = mapped_column(String(20))  # ai | wardrobe_ai | wardrobe_rules | chat
    request: Mapped[dict] = mapped_column(default=dict, server_default="{}")
    model: Mapped[str | None] = mapped_column(String(80))
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())

    outfits: Mapped[list["Outfit"]] = relationship(
        back_populates="recommendation", cascade="all, delete-orphan", order_by="Outfit.position"
    )


class Outfit(IdMixin, Base):
    __tablename__ = "outfits"

    user_id: Mapped[uuid.UUID] = user_fk(index=True)
    recommendation_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("outfit_recommendations.id", ondelete="CASCADE"), index=True
    )
    position: Mapped[int] = mapped_column(default=0)
    title: Mapped[str] = mapped_column(String(160))
    style_category: Mapped[str] = mapped_column(String(80))
    details: Mapped[dict]
    visual_status: Mapped[str | None] = mapped_column(String(20))  # processing | completed | failed
    visual_job: Mapped[dict | None]
    visual_key: Mapped[str | None] = mapped_column(String(255))
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())

    recommendation: Mapped[OutfitRecommendation] = relationship(back_populates="outfits")
    # The owned pieces in this look, as real foreign keys; details["pieces"] keeps the display copy.
    links: Mapped[list["OutfitItem"]] = relationship(cascade="all, delete-orphan", passive_deletes=True)


class OutfitItem(Base):
    """Joins an outfit to the wardrobe items it uses. Deleting either side removes the link."""

    __tablename__ = "outfit_items"

    outfit_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("outfits.id", ondelete="CASCADE"), primary_key=True)
    wardrobe_item_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("wardrobe_items.id", ondelete="CASCADE"), primary_key=True, index=True
    )


class SavedOutfit(IdMixin, TimestampMixin, Base):
    __tablename__ = "saved_outfits"
    __table_args__ = (UniqueConstraint("user_id", "outfit_id"),)

    user_id: Mapped[uuid.UUID] = user_fk()
    outfit_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("outfits.id", ondelete="CASCADE"), index=True)
    note: Mapped[str | None] = mapped_column(String(500))

    outfit: Mapped[Outfit] = relationship()


class WardrobeItem(IdMixin, TimestampMixin, Base):
    __tablename__ = "wardrobe_items"
    __table_args__ = (Index("ix_wardrobe_items_user_category", "user_id", "category"),)

    user_id: Mapped[uuid.UUID] = user_fk()
    name: Mapped[str] = mapped_column(String(160))
    category: Mapped[str] = mapped_column(String(40))
    garment_type: Mapped[str] = mapped_column(String(40))
    color_name: Mapped[str | None] = mapped_column(String(60))
    color_hex: Mapped[str | None] = mapped_column(String(7))
    pattern: Mapped[str | None] = mapped_column(String(60))
    brand: Mapped[str | None] = mapped_column(String(80))
    notes: Mapped[str | None] = mapped_column(String(500))
    image_key: Mapped[str | None] = mapped_column(String(255))
    other_colors: Mapped[list] = mapped_column(default=list, server_default="[]")  # [{name, hex}] besides the main one
    matches: Mapped[dict | None]  # AI pairing suggestions for this piece


class WardrobeAnalysis(IdMixin, Base):
    """One "Analyse my entire wardrobe" run. The inventory is counted from the database; insights may be AI."""

    __tablename__ = "wardrobe_analyses"
    __table_args__ = (Index("ix_wardrobe_analyses_user_created", "user_id", "created_at"),)

    user_id: Mapped[uuid.UUID] = user_fk()
    source: Mapped[str] = mapped_column(String(20))  # ai | rules
    item_count: Mapped[int]
    inventory: Mapped[dict]
    insights: Mapped[dict | None]
    model: Mapped[str | None] = mapped_column(String(80))
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())


class VirtualTryOn(IdMixin, TimestampMixin, Base):
    __tablename__ = "virtual_tryons"
    __table_args__ = (Index("ix_virtual_tryons_user_created", "user_id", "created_at"),)

    user_id: Mapped[uuid.UUID] = user_fk()
    photo_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("uploaded_photos.id", ondelete="SET NULL"), index=True
    )
    garment_category: Mapped[str] = mapped_column(String(40))
    description: Mapped[str | None] = mapped_column(String(400))
    garment_key: Mapped[str | None] = mapped_column(String(255))
    result_key: Mapped[str | None] = mapped_column(String(255))
    # garment: drawing the described garment; tryon: fitting it; then completed | failed
    status: Mapped[str] = mapped_column(String(20), index=True)
    provider: Mapped[str] = mapped_column(String(80))
    job: Mapped[dict | None]
    error: Mapped[str | None] = mapped_column(Text)
    usage_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usage_logs.id", ondelete="SET NULL"))


class ChatConversation(IdMixin, TimestampMixin, Base):
    __tablename__ = "chat_conversations"
    __table_args__ = (Index("ix_chat_conversations_user_updated", "user_id", "updated_at"),)

    user_id: Mapped[uuid.UUID] = user_fk()
    title: Mapped[str] = mapped_column(String(120))

    messages: Mapped[list["ChatMessage"]] = relationship(
        cascade="all, delete-orphan", order_by="ChatMessage.created_at"
    )


class ChatMessage(IdMixin, Base):
    __tablename__ = "chat_messages"
    __table_args__ = (Index("ix_chat_messages_conversation_created", "conversation_id", "created_at"),)

    conversation_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("chat_conversations.id", ondelete="CASCADE"))
    role: Mapped[str] = mapped_column(String(12))  # user | assistant
    content: Mapped[str] = mapped_column(Text)
    recommendation_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("outfit_recommendations.id", ondelete="SET NULL")
    )
    product_ids: Mapped[list] = mapped_column(default=list, server_default="[]")
    # clock_timestamp: both halves of an exchange can be written in one transaction
    created_at: Mapped[datetime] = mapped_column(server_default=func.clock_timestamp())

    recommendation: Mapped[OutfitRecommendation | None] = relationship()
