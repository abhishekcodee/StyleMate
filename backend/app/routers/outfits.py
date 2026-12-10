import uuid

from fastapi import APIRouter, Response
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload, selectinload

from app.core.config import get_settings
from app.core.deps import AiUser, CurrentUser, Db, owned
from app.core.errors import AppError, Conflict, NotFound
from app.core.ratelimit import check_limit
from app.models import Outfit, OutfitRecommendation, SavedOutfit, User
from app.routers.photos import image_response
from app.schemas.api import MatchIn, Ok, OutfitIn, OutfitOut, RecommendationOut, SavedOut, SaveIn
from app.services import fal, stylist
from app.services.colors import quick_match
from app.services.context import member_context, wardrobe_of
from app.services.outfits import refresh_visual, saved_ids, store_ideas, store_matches, visual_prompt
from app.services.quota import activity, current_plan, metered, reserve, settle
from app.services.storage import delete_many

router = APIRouter(prefix="/outfits", tags=["Outfits"])


def outfit_out(outfit: Outfit, saved: set[uuid.UUID]) -> OutfitOut:
    out = OutfitOut.model_validate(outfit)
    out.saved = outfit.id in saved
    return out


def recommendation_out(rec: OutfitRecommendation, saved: set[uuid.UUID]) -> RecommendationOut:
    out = RecommendationOut.model_validate(rec)
    for o in out.outfits:
        o.saved = o.id in saved
    return out


@router.post("/generate", status_code=201)
def generate(body: OutfitIn, user: AiUser, db: Db) -> RecommendationOut:
    stylist.require_ai()
    member = member_context(db, user)
    if body.wardrobe_only and len(member.wardrobe) < 2:
        raise AppError("Add at least two wardrobe items first, for example a shirt and trousers.",
                       code="wardrobe_too_small", status=422)
    labels = {"style": "Style", "color": "Color to include", "weather": "Weather", "notes": "Member's notes"}
    brief = [f"Occasion: {body.occasion}"]
    brief += [f"{label}: {getattr(body, f)}" for f, label in labels.items() if getattr(body, f)]
    if body.budget:
        brief.append(f"Total budget for pieces they would need to buy: ₹{body.budget:,}")
    count = current_plan(db, user.id).limits.get("outfit_options", 2)
    with metered(db, user, "outfits", "anthropic", get_settings().anthropic_model) as meter:
        result = stylist.suggest_outfits(member.text, "\n".join(brief), count, meter, owned_only=body.wardrobe_only)
        rec = store_ideas(db, user.id, body.occasion, "wardrobe_ai" if body.wardrobe_only else "ai",
                          body.model_dump(exclude_none=True), result.outfits, member.wardrobe)
        db.commit()
    db.refresh(rec)
    return recommendation_out(rec, set())


@router.post("/match-wardrobe", status_code=201)
def match_wardrobe(body: MatchIn, user: CurrentUser, db: Db) -> RecommendationOut:
    """Pairs owned clothes by color theory. Works without any AI service and is labelled that way."""
    check_limit("30/hour", "match", str(user.id))
    looks = quick_match(wardrobe_of(db, user.id))
    if not looks:
        raise AppError("Add at least one top and one bottom, each with a color, to match them.",
                       code="wardrobe_too_small", status=422)
    rec = store_matches(db, user.id, body.occasion, looks)
    activity(db, user.id, "wardrobe_match")
    db.commit()
    db.refresh(rec)
    return recommendation_out(rec, set())


@router.get("")
def history(user: CurrentUser, db: Db) -> list[RecommendationOut]:
    rows = db.scalars(
        select(OutfitRecommendation).where(OutfitRecommendation.user_id == user.id)
        .options(selectinload(OutfitRecommendation.outfits))
        .order_by(OutfitRecommendation.created_at.desc()).limit(20)
    ).all()
    saved = saved_ids(db, user.id)
    return [recommendation_out(r, saved) for r in rows]


@router.delete("/recommendations/{rec_id}")
def delete_recommendation(rec_id: uuid.UUID, user: CurrentUser, db: Db) -> Ok:
    rec = owned(db, OutfitRecommendation, rec_id, user, "Outfit set")
    if {o.id for o in rec.outfits} & saved_ids(db, user.id):
        raise Conflict("One of these looks is saved. Remove it from Saved looks first.")
    delete_many([o.visual_key for o in rec.outfits])
    db.delete(rec)
    db.commit()
    return Ok()


@router.get("/saved")
def list_saved(user: CurrentUser, db: Db) -> list[SavedOut]:
    rows = db.scalars(
        select(SavedOutfit).where(SavedOutfit.user_id == user.id)
        .options(joinedload(SavedOutfit.outfit).joinedload(Outfit.recommendation))
        .order_by(SavedOutfit.created_at.desc())
    ).all()
    return [
        SavedOut(id=s.id, note=s.note, created_at=s.created_at, occasion=s.outfit.recommendation.occasion,
                 source=s.outfit.recommendation.source, outfit=outfit_out(s.outfit, {s.outfit_id}))
        for s in rows
    ]


def _saved(db: Session, user: User, outfit_id: uuid.UUID) -> SavedOutfit | None:
    return db.scalar(select(SavedOutfit).where(SavedOutfit.user_id == user.id, SavedOutfit.outfit_id == outfit_id))


@router.put("/{outfit_id}/save")
def save(outfit_id: uuid.UUID, body: SaveIn, user: CurrentUser, db: Db) -> Ok:
    owned(db, Outfit, outfit_id, user, "Outfit")
    row = _saved(db, user, outfit_id)
    if not row:
        row = SavedOutfit(user_id=user.id, outfit_id=outfit_id)
        db.add(row)
        activity(db, user.id, "outfit_saved")
    if "note" in body.model_fields_set:
        row.note = body.note or None
    db.commit()
    return Ok()


@router.delete("/{outfit_id}/save")
def unsave(outfit_id: uuid.UUID, user: CurrentUser, db: Db) -> Ok:
    if row := _saved(db, user, outfit_id):
        db.delete(row)
        db.commit()
    return Ok()


@router.post("/{outfit_id}/visual", status_code=202)
def create_visual(outfit_id: uuid.UUID, user: AiUser, db: Db) -> OutfitOut:
    outfit = owned(db, Outfit, outfit_id, user, "Outfit")
    fal.require_fal("Outfit pictures")
    if outfit.visual_status not in ("processing", "completed"):
        usage, _ = reserve(db, user, "visual", "fal", get_settings().fal_image_model)
        try:
            job = fal.submit_image(visual_prompt(outfit))
        except Exception:
            settle(db, usage.id, "failed")
            raise
        outfit.visual_job, outfit.visual_status = {**job, "usage_id": str(usage.id)}, "processing"
        db.commit()
    return outfit_out(outfit, saved_ids(db, user.id))


@router.get("/{outfit_id}")
def get_outfit(outfit_id: uuid.UUID, user: CurrentUser, db: Db) -> OutfitOut:
    """Also advances a picture that is still being made."""
    outfit = owned(db, Outfit, outfit_id, user, "Outfit")
    refresh_visual(db, outfit)
    return outfit_out(outfit, saved_ids(db, user.id))


@router.get("/{outfit_id}/visual")
def visual_image(outfit_id: uuid.UUID, user: CurrentUser, db: Db) -> Response:
    outfit = owned(db, Outfit, outfit_id, user, "Outfit")
    if not outfit.visual_key:
        raise NotFound("This outfit has no picture yet.")
    return image_response(outfit.visual_key)
