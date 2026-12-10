import uuid
from typing import Annotated

from fastapi import APIRouter, File, Query, Response, UploadFile
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.deps import AiUser, CurrentUser, Db, owned
from app.core.errors import NotFound, QuotaExceeded
from app.core.ratelimit import check_limit
from app.models import User, WardrobeItem
from app.routers.photos import image_response
from app.schemas.ai import GarmentTag
from app.schemas.api import Ok, WardrobeIn, WardrobeOut
from app.services import stylist
from app.services.context import member_context
from app.services.images import read_upload
from app.services.quota import activity, current_plan, metered
from app.services.storage import delete_many, get_storage, new_key

router = APIRouter(prefix="/wardrobe", tags=["Wardrobe"])


def item_out(item: WardrobeItem) -> WardrobeOut:
    data = {f: getattr(item, f) for f in WardrobeOut.model_fields if f != "has_image"}
    return WardrobeOut(**data, has_image=bool(item.image_key))


@router.get("")
def list_items(
    user: CurrentUser, db: Db, q: Annotated[str, Query(max_length=80)] = "", category: str = "",
) -> list[WardrobeOut]:
    stmt = select(WardrobeItem).where(WardrobeItem.user_id == user.id).order_by(WardrobeItem.created_at.desc())
    if category:
        stmt = stmt.where(WardrobeItem.category == category)
    if term := q.strip():
        stmt = stmt.where(or_(*(
            c.icontains(term, autoescape=True)
            for c in (WardrobeItem.name, WardrobeItem.color_name, WardrobeItem.brand, WardrobeItem.notes,
                      WardrobeItem.pattern)
        )))
    return [item_out(i) for i in db.scalars(stmt)]


def _check_space(db: Session, user: User) -> None:
    plan = current_plan(db, user.id)
    limit = plan.limits.get("wardrobe_items", 0)
    if db.scalar(select(func.count()).select_from(WardrobeItem).where(WardrobeItem.user_id == user.id)) >= limit:
        raise QuotaExceeded(f"Your {plan.name} wardrobe holds {limit} items and is full.", kind="wardrobe_items",
                            plan=plan.code)


@router.post("", status_code=201)
def add_item(body: WardrobeIn, user: CurrentUser, db: Db) -> WardrobeOut:
    _check_space(db, user)
    item = WardrobeItem(user_id=user.id, **body.model_dump())
    db.add(item)
    activity(db, user.id, "wardrobe_added")
    db.commit()
    db.refresh(item)
    return item_out(item)


@router.post("/identify")
def identify(file: Annotated[UploadFile, File()], user: AiUser, db: Db) -> GarmentTag:
    """Reads a clothing photo and suggests the form values. Nothing is stored."""
    stylist.require_ai()
    data, _, _ = read_upload(file)
    with metered(db, user, "wardrobe_ai", "anthropic", get_settings().anthropic_model) as meter:
        return stylist.tag_garment(data, meter)


@router.put("/{item_id}")
def edit_item(item_id: uuid.UUID, body: WardrobeIn, user: CurrentUser, db: Db) -> WardrobeOut:
    item = owned(db, WardrobeItem, item_id, user, "Item")
    if body.color_hex != item.color_hex or body.garment_type != item.garment_type:
        item.matches = None  # pairings were written for the old description
    for field, value in body.model_dump().items():
        setattr(item, field, value)
    db.commit()
    db.refresh(item)
    return item_out(item)


@router.put("/{item_id}/image")
def set_image(item_id: uuid.UUID, file: Annotated[UploadFile, File()], user: CurrentUser, db: Db) -> WardrobeOut:
    check_limit("120/hour", "wardrobe-upload", str(user.id))
    item = owned(db, WardrobeItem, item_id, user, "Item")
    data, _, _ = read_upload(file)
    old, key = item.image_key, new_key(user.id, "wardrobe")
    get_storage().put(key, data)
    item.image_key = key
    db.commit()
    delete_many([old])
    db.refresh(item)
    return item_out(item)


@router.get("/{item_id}/image")
def get_image(item_id: uuid.UUID, user: CurrentUser, db: Db) -> Response:
    item = owned(db, WardrobeItem, item_id, user, "Item")
    if not item.image_key:
        raise NotFound("This item has no photo.")
    return image_response(item.image_key)


@router.delete("/{item_id}")
def delete_item(item_id: uuid.UUID, user: CurrentUser, db: Db) -> Ok:
    item = owned(db, WardrobeItem, item_id, user, "Item")
    delete_many([item.image_key])
    db.delete(item)
    db.commit()
    return Ok()


@router.post("/{item_id}/matches")
def suggest_matches(item_id: uuid.UUID, user: AiUser, db: Db) -> WardrobeOut:
    item = owned(db, WardrobeItem, item_id, user, "Item")
    stylist.require_ai()
    member = member_context(db, user)
    own_ref = next(ref for ref, i in member.wardrobe.items() if i.id == item.id)
    with metered(db, user, "wardrobe_ai", "anthropic", get_settings().anthropic_model) as meter:
        prompt = f"The item is {own_ref} in their wardrobe ({item.garment_type}). Do not pair it with itself."
        result = stylist.pair_item(prompt, member.text, meter).model_dump()
        for pairing in result["pairings"]:
            match = member.wardrobe.get(pairing.pop("wardrobe_ref") or "")
            pairing["wardrobe_item_id"] = str(match.id) if match and match.id != item.id else None
        item.matches = result
        db.commit()
    db.refresh(item)
    return item_out(item)
