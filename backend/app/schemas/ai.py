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
    "shirt", "tshirt", "polo", "kurta", "sweatshirt", "hoodie", "sweater", "jacket", "blazer", "waistcoat", "blouse",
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


WardrobeCategory = Literal[
    "shirts", "tshirts", "jeans", "trousers", "formal_pants", "jackets", "hoodies", "kurtas", "shoes", "sneakers",
    "watches", "belts", "sunglasses", "accessories", "other",
]


class GarmentTag(BaseModel):
    is_clothing: bool
    name: str
    category: WardrobeCategory
    garment_type: GarmentType
    color: Swatch = Field(description="The main color of the item")
    other_colors: list[Swatch] = Field(
        description="Up to 3 other clearly visible colors on the item (stripes, print, trim); empty when solid"
    )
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


# --- My Wardrobe: everything here may only point at owned items, by W-number ---
class MissingPiece(BaseModel):
    name: str = Field(description="A specific piece to buy, e.g. 'Brown leather belt'")
    why: str = Field(description="One sentence on what it would unlock")


class RefNote(BaseModel):
    ref: str = Field(description="W-number of an owned item")
    why: str


class ClosetLook(BaseModel):
    title: str = Field(description="Under 6 words")
    style_category: str = Field(description="One to three words, e.g. 'Smart casual'")
    occasion: str = Field(description="Where to wear it, e.g. 'Office, client lunch'")
    item_refs: list[str] = Field(
        description="W-numbers of the owned items worn together: a top or one-piece, a bottom unless one-piece, "
                    "footwear, and the owned accessories that help. Only W-numbers present in member_data."
    )
    why_it_works: str = Field(description="Why these pieces match")
    color_story: str = Field(description="Why the colors work together")
    why_stylish: str = Field(description="What makes the combination look put together")
    alternatives: list[str] = Field(description="Two or three swaps that use other owned items, by name")
    missing: list[MissingPiece] = Field(description="Pieces they do not own that would finish this look; often empty")


class ClosetLooks(BaseModel):
    looks: list[ClosetLook]
    missing_essentials: list[MissingPiece] = Field(description="Wardrobe gaps that blocked better looks")


class WardrobeInsights(BaseModel):
    style_identity: str = Field(description="Two or three sentences on the style this wardrobe expresses")
    color_story: str = Field(description="How the colors owned work together, and what is over- or under-represented")
    strengths: list[str]
    versatile: list[RefNote] = Field(description="The 3 to 5 owned pieces that pair with the most other pieces")
    underused: list[RefNote] = Field(description="Owned pieces that are harder to pair, with how to wear them")
    matching_tips: list[str] = Field(description="Concrete pairing ideas naming owned pieces")
    gaps: list[MissingPiece] = Field(description="The few purchases that would add the most new outfits")


class ReferencePiece(BaseModel):
    slot: Slot
    garment_type: GarmentType
    color: Swatch
    detail: str = Field(description="Fit, fabric or pattern, under 12 words")


class ReferenceRead(BaseModel):
    is_fashion: bool = Field(description="False when the photo shows no clothing, shoes or accessories")
    kind: Literal["single_item", "full_outfit", "other"]
    summary: str = Field(description="One sentence describing what the photo shows")
    style: str = Field(description="One to three words, e.g. 'Smart casual'")
    colors: list[Swatch] = Field(description="The 2 to 4 main clothing colors in the photo")
    pieces: list[ReferencePiece]


class SlotPick(BaseModel):
    slot: Literal["top", "bottom", "outerwear", "footwear", "watch", "accessory"]
    ref: str = Field(description="W-number of an owned item")
    why: str


class PhotoMatch(BaseModel):
    reference: ReferenceRead
    similar: list[RefNote] = Field(description="Owned items that look like pieces in the photo")
    picks: list[SlotPick] = Field(
        description="The best owned items, by slot, to wear with the photographed piece or to recreate the look. "
                    "Up to 3 per slot, best first."
    )
    looks: list[ClosetLook] = Field(description="1 to 3 complete looks from owned items closest to the photo")
    missing: list[MissingPiece] = Field(description="Pieces they would need to recreate the photo more closely")
