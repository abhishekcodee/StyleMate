import uuid
from datetime import datetime
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, HttpUrl, StringConstraints, field_validator

from app.schemas.ai import GarmentType, Hex, WardrobeCategory

Text = lambda n, m=0: Annotated[str, StringConstraints(strip_whitespace=True, min_length=m, max_length=n)]  # noqa: E731
Password = Annotated[str, StringConstraints(min_length=10, max_length=128)]
Tags = Annotated[list[Text(60, 1)], Field(max_length=20)]


class Out(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class Ok(BaseModel):
    ok: bool = True


# --- auth and profile ---
class LowerEmail(BaseModel):
    email: EmailStr

    @field_validator("email")
    @classmethod
    def lower(cls, v: str) -> str:
        return v.lower()


class RegisterIn(LowerEmail):
    name: Text(120, 1)
    password: Password


class LoginIn(LowerEmail):
    password: Annotated[str, StringConstraints(max_length=128)]


class ResetIn(BaseModel):
    token: Text(200, 10)
    password: Password


class ChangePasswordIn(BaseModel):
    current_password: Annotated[str, StringConstraints(max_length=128)]
    new_password: Password


class DeleteAccountIn(BaseModel):
    password: Annotated[str, StringConstraints(max_length=128)]


class Measurements(BaseModel):
    model_config = ConfigDict(extra="forbid")
    chest: int | None = Field(None, ge=40, le=200)
    waist: int | None = Field(None, ge=40, le=200)
    hips: int | None = Field(None, ge=40, le=200)
    inseam: int | None = Field(None, ge=30, le=130)
    shoulder: int | None = Field(None, ge=20, le=90)


class ProfileIn(BaseModel):
    """Every field is optional: only those sent are changed, and null clears one."""

    name: Text(120, 1) | None = None
    age_range: Literal["under_18", "18_24", "25_34", "35_44", "45_54", "55_plus"] | None = None
    clothing_category: Literal["menswear", "womenswear", "both", "unisex"] | None = None
    height_cm: int | None = Field(None, ge=90, le=250)
    measurements: Measurements | None = None
    country: Text(80) | None = None
    city: Text(120) | None = None
    styles: Tags | None = None
    favorite_colors: Tags | None = None
    occasions: Tags | None = None
    fashion_notes: Text(1000) | None = None
    budget_range: Literal["under_500", "500_1000", "1000_2000", "2000_5000", "above_5000"] | None = None
    onboarded: bool | None = None


class PrivacyIn(BaseModel):
    photo_retention_days: Literal[7, 30, 90, 365] | None = None
    training_consent: bool | None = None


class TestimonialIn(BaseModel):
    display_name: Text(80, 2)
    quote: Text(400, 20)


# --- style ---
class PhotoOut(Out):
    id: uuid.UUID
    width: int
    height: int
    expires_at: datetime
    created_at: datetime


class AnalyseIn(BaseModel):
    consent: Literal[True]


class AnalysisOut(Out):
    id: uuid.UUID
    photo_id: uuid.UUID | None
    undertone: str
    season: str | None
    report: dict
    model: str
    created_at: datetime


class ReportOut(Out):
    id: uuid.UUID
    content: dict
    model: str
    created_at: datetime


class SwatchIn(BaseModel):
    name: Text(60, 1)
    hex: Hex


class PaletteIn(BaseModel):
    name: Text(120, 1)
    colors: Annotated[list[SwatchIn], Field(min_length=1, max_length=12)]
    source: Literal["analysis", "guide", "custom"] = "custom"
    analysis_id: uuid.UUID | None = None


class PaletteOut(Out):
    id: uuid.UUID
    name: str
    colors: list
    source: str
    analysis_id: uuid.UUID | None
    created_at: datetime


class OutfitIn(BaseModel):
    occasion: Text(80, 1)
    style: Text(80) | None = None
    color: Text(60) | None = None
    budget: int | None = Field(None, ge=100, le=1_000_000)
    weather: Text(120) | None = None
    notes: Text(500) | None = None
    wardrobe_only: bool = False


class MatchIn(BaseModel):
    occasion: Text(80, 1) = "Everyday"


class OutfitOut(Out):
    id: uuid.UUID
    title: str
    style_category: str
    details: dict
    visual_status: str | None
    saved: bool = False


class RecommendationOut(Out):
    id: uuid.UUID
    occasion: str
    source: str
    request: dict
    created_at: datetime
    outfits: list[OutfitOut]


class SaveIn(BaseModel):
    note: Text(500) | None = None


class SavedOut(Out):
    id: uuid.UUID
    note: str | None
    created_at: datetime
    occasion: str
    source: str
    outfit: OutfitOut


class WardrobeIn(BaseModel):
    name: Text(160, 1)
    category: WardrobeCategory
    garment_type: GarmentType
    color_name: Text(60) | None = None
    color_hex: Hex | None = None
    pattern: Text(60) | None = None
    brand: Text(80) | None = None
    notes: Text(500) | None = None
    other_colors: Annotated[list[SwatchIn], Field(max_length=4)] = []


class WardrobeOut(Out):
    id: uuid.UUID
    name: str
    category: str
    garment_type: str
    color_name: str | None
    color_hex: str | None
    pattern: str | None
    brand: str | None
    notes: str | None
    other_colors: list
    color_family: str | None
    families: list[str] = []
    has_image: bool
    matches: dict | None
    created_at: datetime
    updated_at: datetime


class ClosetIn(BaseModel):
    occasion: Text(80) | None = None
    style: Text(80) | None = None
    count: int = Field(4, ge=1, le=6)
    use_ai: bool = False


class AnotherIn(BaseModel):
    use_ai: bool = False


class WardrobeAnalysisIn(BaseModel):
    use_ai: bool = False


class WardrobeAnalysisOut(Out):
    id: uuid.UUID
    source: str
    item_count: int
    inventory: dict
    insights: dict | None
    created_at: datetime
    stale: bool = False


class TryOnOut(Out):
    id: uuid.UUID
    photo_id: uuid.UUID | None
    garment_category: str
    description: str | None
    status: str
    error: str | None
    has_garment: bool
    created_at: datetime


class ChatIn(BaseModel):
    message: Text(2000, 1)
    conversation_id: uuid.UUID | None = None


class ConversationOut(Out):
    id: uuid.UUID
    title: str
    updated_at: datetime


# --- commerce ---
class ProductOut(Out):
    id: uuid.UUID
    source: str
    name: str
    brand: str
    description: str
    category: str
    gender: str | None
    style: str | None
    color_name: str | None
    color_hex: str | None
    sizes: list
    price: float
    currency: str
    price_checked_at: datetime
    image_url: str
    product_url: str
    is_active: bool
    palette_match: str | None = None


class MessageOut(Out):
    id: uuid.UUID
    role: str
    content: str
    created_at: datetime
    recommendation: RecommendationOut | None = None
    products: list[ProductOut] = []


class ConversationDetail(ConversationOut):
    messages: list[MessageOut]




class ProductIn(BaseModel):
    external_id: Text(200, 1) | None = None
    name: Text(300, 1)
    brand: Text(120, 1)
    description: Text(4000) = ""
    category: Text(60, 1)
    gender: Text(40) | None = None
    style: Text(80) | None = None
    color_name: Text(60) | None = None
    color_hex: Hex | None = None
    sizes: Tags = []
    price: float = Field(gt=0, le=10_000_000)
    currency: Literal["INR"] = "INR"
    image_url: Text(2000, 9)
    product_url: Text(2000, 9)
    is_active: bool = True

    @field_validator("image_url", "product_url")
    @classmethod
    def https_only(cls, v: str) -> str:
        url = HttpUrl(v)
        if url.scheme != "https":
            raise ValueError("Use an https:// link")
        return str(url)


class CheckoutIn(BaseModel):
    plan: Literal["pro", "premium"]


class VerifyIn(BaseModel):
    order_id: Text(80, 1)
    payment_id: Annotated[str, StringConstraints(pattern=r"^pay_[A-Za-z0-9]+$", max_length=80)]
    signature: Text(200, 1)


# --- admin ---
class AdminUserIn(BaseModel):
    is_active: bool | None = None
    is_admin: bool | None = None
    plan: Literal["free", "pro", "premium"] | None = None
    plan_days: int | None = Field(None, ge=1, le=3650)


class PlanIn(BaseModel):
    name: Text(60, 1)
    tagline: Text(200) = ""
    price_inr: int = Field(ge=0, le=1_000_000)
    features: Annotated[list[Text(160, 1)], Field(max_length=15)]
    limits: "PlanLimits"


class PlanLimits(BaseModel):
    model_config = ConfigDict(extra="forbid")
    analysis: int = Field(ge=0, le=100_000)
    outfits: int = Field(ge=0, le=100_000)
    chat: int = Field(ge=0, le=100_000)
    wardrobe_ai: int = Field(ge=0, le=100_000)
    tryon: int = Field(ge=0, le=100_000)
    visual: int = Field(ge=0, le=100_000)
    report: int = Field(ge=0, le=100_000)
    wardrobe_items: int = Field(ge=0, le=100_000)
    outfit_options: int = Field(ge=1, le=5)
    advanced_color: bool
    shopping: bool
    effort: Literal["low", "medium", "high"]


class CategoryIn(BaseModel):
    kind: Literal["occasion", "product", "style"]
    label: Text(80, 1)
    position: int = Field(0, ge=0, le=1000)
    is_active: bool = True


class Faq(BaseModel):
    question: Text(200, 1)
    answer: Text(1500, 1)


class LandingContent(BaseModel):
    headline: Text(120, 1)
    subtitle: Text(400, 1)
    faqs: Annotated[list[Faq], Field(max_length=20)]


class SystemContent(BaseModel):
    registrations_open: bool
    ai_enabled: bool
    notice: Text(300) = ""


PlanIn.model_rebuild()
