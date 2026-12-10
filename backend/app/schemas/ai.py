"""Shapes Claude must return. Field descriptions are part of the prompt."""
import re
from typing import Annotated, Literal

from pydantic import AfterValidator, BaseModel, Field


def check_hex(v: str) -> str:
    if not re.fullmatch(r"#[0-9a-fA-F]{6}", v):
        raise ValueError("Use a #rrggbb color")
    return v.lower()


Hex = Annotated[str, AfterValidator(check_hex), Field(description="#rrggbb")]

GarmentType = Literal[
    "shirt", "tshirt", "polo", "kurta", "sweatshirt", "sweater", "jacket", "blazer", "waistcoat", "blouse",
    "dress", "saree", "jeans", "trousers", "chinos", "joggers", "shorts", "skirt", "traditional_bottom",
    "sneakers", "formal_shoes", "loafers", "boots", "sandals", "heels",
    "watch", "belt", "sunglasses", "bracelet", "wallet", "bag", "jewellery", "scarf", "tie", "perfume", "other",
]
Slot = Literal["top", "bottom", "one_piece", "outerwear", "footwear", "accessory"]


class Swatch(BaseModel):
    name: str = Field(description="Plain color name a shopper would recognise, e.g. 'bottle green'")
    hex: Hex


class SwatchNote(Swatch):
    why: str = Field(description="One short sentence on how it behaves next to this person's visible coloring")


class Combination(BaseModel):
    name: str
    colors: list[Swatch]
    how_to_wear: str


class ImageQuality(BaseModel):
    usable: bool = Field(description="True only if one person's face is visible clearly enough for color advice")
    issues: list[str]
    lighting_note: str = Field(description="How the lighting in this photograph may have shifted the colors")


class Hairstyle(BaseModel):
    name: str
    why: str


class PhotoAnalysis(BaseModel):
    image_quality: ImageQuality
    visible_skin_color: str = Field(description="Neutral description of the color as it appears here")
    visible_skin_hex: Hex
    undertone: Literal["warm", "cool", "neutral", "unclear"]
    undertone_confidence: Literal["low", "medium", "high"]
    undertone_reasoning: str
    contrast: Literal["low", "medium", "high"] = Field(description="Contrast between visible hair, eyes and skin")
    harmony: str = Field(description="Two or three sentences on overall color harmony")
    season: Literal["spring", "summer", "autumn", "winter"]
    season_note: str
    face_shape: str | None = Field(description="Null when angle, hair or crop prevents a fair reading")
    hairstyles: list[Hairstyle]
    best_colors: list[SwatchNote]
    neutrals: list[SwatchNote]
    accents: list[SwatchNote]
    less_flattering: list[SwatchNote] = Field(description="Colors that may create less flattering contrast")
    combinations: list[Combination]
    styling_tips: list[str]


class Piece(BaseModel):
    slot: Slot
    garment_type: GarmentType
    name: str = Field(description="Specific and shoppable, e.g. 'Slim navy Oxford shirt'")
    color: Swatch
    detail: str = Field(description="Fabric, fit or styling note, under 20 words")
    wardrobe_ref: str | None = Field(description="The W-number of the owned item used, otherwise null")


class OutfitIdea(BaseModel):
    title: str = Field(description="Under 8 words")
    style_category: str = Field(description="One to three words, e.g. 'Smart casual'")
    why_it_works: str
    occasion_fit: str = Field(description="Why it suits the occasion, and when it would not")
    recommended_colors: list[Swatch]
    pieces: list[Piece]
    alternatives: list[str] = Field(description="Two or three concrete swaps")
    fragrance: str | None = Field(description="Scent family suggestion, or null when it does not apply")
    budget_note: str | None = Field(
        description="How to split the stated budget across pieces. Never a price claim for a real product."
    )


class OutfitSet(BaseModel):
    outfits: list[OutfitIdea]


WardrobeCategory = Literal["shirts", "tshirts", "jeans", "trousers", "shoes", "watches", "jackets", "accessories"]


class GarmentTag(BaseModel):
    is_clothing: bool
    name: str
    category: WardrobeCategory
    garment_type: GarmentType
    color: Swatch
    pattern: str = Field(description="'solid' when there is none")


class Pairing(BaseModel):
    garment_type: GarmentType
    name: str
    color: Swatch
    why: str
    wardrobe_ref: str | None


class Pairings(BaseModel):
    summary: str
    pairings: list[Pairing]


class ChatReply(BaseModel):
    message: str = Field(description="The conversational answer, plain text, usually under 120 words")
    outfits: list[OutfitIdea] = Field(description="Only when showing a full look helps; otherwise empty")
    product_refs: list[str] = Field(description="P-numbers of catalogue products worth showing; otherwise empty")


class ReportSection(BaseModel):
    heading: str
    body: str
    actions: list[str]


class LongReport(BaseModel):
    title: str
    summary: str
    sections: list[ReportSection]
    wardrobe_gaps: list[str]
