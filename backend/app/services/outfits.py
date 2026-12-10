import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models import Outfit, OutfitItem, OutfitRecommendation, SavedOutfit, WardrobeItem
from app.schemas.ai import OutfitIdea
from app.services import fal
from app.services.garments import slot_of
from app.services.quota import settle
from app.services.storage import get_storage, new_key


def link(outfit: Outfit, item_ids: list) -> None:
    """Records which owned items an outfit uses, once each."""
    for item_id in dict.fromkeys(filter(None, item_ids)):
        outfit.links.append(OutfitItem(wardrobe_item_id=uuid.UUID(str(item_id))))


def store_ideas(
    db: Session, user_id: uuid.UUID, occasion: str, source: str, request: dict,
    ideas: list[OutfitIdea], wardrobe: dict[str, WardrobeItem],
) -> OutfitRecommendation:
    rec = OutfitRecommendation(
        user_id=user_id, occasion=occasion, source=source, request=request, model=get_settings().anthropic_model
    )
    for n, idea in enumerate(ideas):
        details = idea.model_dump(exclude={"title", "style_category"})
        for piece in details["pieces"]:
            item = wardrobe.get(piece.pop("wardrobe_ref") or "")  # unknown references become plain suggestions
            piece["wardrobe_item_id"] = str(item.id) if item else None
        outfit = Outfit(
            user_id=user_id, position=n, title=idea.title[:160], style_category=idea.style_category[:80],
            details=details,
        )
        link(outfit, [p["wardrobe_item_id"] for p in details["pieces"]])
        rec.outfits.append(outfit)
    db.add(rec)
    db.flush()
    return rec




def store_matches(db: Session, user_id: uuid.UUID, occasion: str, looks: list[dict]) -> OutfitRecommendation:
    rec = OutfitRecommendation(user_id=user_id, occasion=occasion, source="wardrobe_rules", request={})
    for n, look in enumerate(looks):
        colors = [{"name": i.color_name or "", "hex": i.color_hex} for i in look["items"]]
        rec.outfits.append(outfit := Outfit(
            user_id=user_id, position=n, title=" + ".join(i.name for i in look["items"][:2])[:160],
            style_category="Color match",
            details={
                "why_it_works": look["why"], "occasion_fit": "", "recommended_colors": colors, "alternatives": [],
                "fragrance": None, "budget_note": None,
                "pieces": [
                    {"slot": slot_of(i), "garment_type": i.garment_type, "name": i.name,
                     "color": {"name": i.color_name or "", "hex": i.color_hex}, "detail": i.pattern or "",
                     "wardrobe_item_id": str(i.id)}
                    for i in look["items"]
                ],
            },
        ))
        link(outfit, [i.id for i in look["items"]])
    db.add(rec)
    db.flush()
    return rec


def saved_ids(db: Session, user_id: uuid.UUID) -> set[uuid.UUID]:
    return set(db.scalars(select(SavedOutfit.outfit_id).where(SavedOutfit.user_id == user_id)))


def visual_prompt(outfit: Outfit) -> str:
    pieces = "; ".join(f"{p['color']['name']} {p['name']}" for p in outfit.details["pieces"])
    return (
        "Editorial flat-lay photograph of one complete outfit arranged neatly on warm off-white linen, shot from "
        f"directly above in soft daylight, no person, no text, no logos. Pieces: {pieces}."
    )


def refresh_visual(db: Session, outfit: Outfit) -> None:
    if outfit.visual_status != "processing" or not outfit.visual_job:
        return
    usage_id = uuid.UUID(outfit.visual_job["usage_id"])
    try:
        image = fal.poll(outfit.visual_job)
    except fal.JobFailed:
        outfit.visual_status, outfit.visual_job = "failed", None
        db.commit()
        settle(db, usage_id, "failed")
        return
    if image:
        key = new_key(outfit.user_id, "visuals")
        get_storage().put(key, image)
        outfit.visual_key, outfit.visual_status, outfit.visual_job = key, "completed", None
        db.commit()
        settle(db, usage_id, "success")
