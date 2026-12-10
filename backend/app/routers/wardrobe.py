import uuid
from copy import deepcopy
from typing import Annotated, Literal

from fastapi import APIRouter, File, Query, Response, UploadFile
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.deps import AiUser, CurrentUser, Db, owned
from app.core.errors import NotFound, QuotaExceeded
from app.core.ratelimit import check_limit
from app.models import Outfit, User, WardrobeItem
from app.routers.photos import image_response
from app.schemas.ai import GarmentTag
from app.schemas.api import Ok, WardrobeIn, WardrobeOut
from app.services import stylist
from app.services.colors import family
from app.services.context import member_context
from app.services.images import read_upload
from app.services.quota import activity, current_plan, metered
from app.services.storage import delete_many, get_storage, new_key

router = APIRouter(prefix="/wardrobe", tags=["Wardrobe"])


def item_out(item: WardrobeItem) -> WardrobeOut:
    data = {f: getattr(item, f) for f in WardrobeOut.model_fields if f not in ("has_image", "color_family", "families")}
    return WardrobeOut(**data, has_image=bool(item.image_key), color_family=family(item.color_hex),
                       families=sorted(item_families(item)))


def item_families(item: WardrobeItem) -> set[str]:
    return {f for f in (family(item.color_hex), *(family(c.get("hex")) for c in item.other_colors or [])) if f}


SORTS = {
    "recent": (WardrobeItem.created_at.desc(),), "oldest": (WardrobeItem.created_at,),
    "name": (func.lower(WardrobeItem.name), WardrobeItem.created_at.desc()),
    "category": (WardrobeItem.category, WardrobeItem.created_at.desc()),
}


@router.get("")
def list_items(
    user: CurrentUser, db: Db, q: Annotated[str, Query(max_length=80)] = "", category: str = "",
    color: Annotated[str, Query(max_length=20)] = "",
    sort: Literal["recent", "oldest", "name", "category"] = "recent",
) -> list[WardrobeOut]:
    """Every item the member has ever added and not deleted. Nothing here expires."""
    stmt = select(WardrobeItem).where(WardrobeItem.user_id == user.id).order_by(*SORTS[sort])
    if category:
        stmt = stmt.where(WardrobeItem.category == category)
    if term := q.strip():
        stmt = stmt.where(or_(*(
            c.icontains(term, autoescape=True)
            for c in (WardrobeItem.name, WardrobeItem.color_name, WardrobeItem.brand, WardrobeItem.notes,
                      WardrobeItem.pattern)
        )))
    items = list(db.scalars(stmt))
    if color:  # by color family of the main or any other visible color
        items = [i for i in items if color.lower() in {f.lower() for f in item_families(i)}]
    return [item_out(i) for i in items]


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


@router.get("/{item_id}")
def get_item(item_id: uuid.UUID, user: CurrentUser, db: Db) -> WardrobeOut:
    return item_out(owned(db, WardrobeItem, item_id, user, "Item"))


def forget_item(db: Session, user: User, item: WardrobeItem) -> None:
    """Marks the item as gone in every look and pairing that showed it, so none presents it as owned."""
    ref = str(item.id)
    looks = db.scalars(select(Outfit).where(
        Outfit.user_id == user.id, Outfit.details["pieces"].contains([{"wardrobe_item_id": ref}])
    ))
    for outfit in looks:
        details = deepcopy(outfit.details)
        for piece in details["pieces"]:
            if piece.get("wardrobe_item_id") == ref:
                piece["wardrobe_item_id"], piece["removed"] = None, True
        outfit.details = details
    others = db.scalars(select(WardrobeItem).where(
        WardrobeItem.user_id == user.id, WardrobeItem.id != item.id, WardrobeItem.matches.is_not(None)
    ))
    for other in others:
        matches = deepcopy(other.matches)
        for pairing in matches.get("pairings", []):
            if pairing.get("wardrobe_item_id") == ref:
                pairing["wardrobe_item_id"] = None
        other.matches = matches


@router.delete("/{item_id}")
def delete_item(item_id: uuid.UUID, user: CurrentUser, db: Db) -> Ok:
    """Only this item goes, and only when the member asks. Its outfit links are removed by the database."""
    item = owned(db, WardrobeItem, item_id, user, "Item")
    delete_many([item.image_key])
    forget_item(db, user, item)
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
