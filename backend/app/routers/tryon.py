import uuid
from typing import Annotated, Literal

from fastapi import APIRouter, File, Form, Response, UploadFile
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.deps import AiUser, CurrentUser, Db, owned
from app.core.errors import AppError, NotFound
from app.models import UploadedPhoto, VirtualTryOn, WardrobeItem
from app.routers.photos import image_response
from app.routers.profile import record_consent
from app.schemas.api import Ok, TryOnOut
from app.services import fal
from app.services.images import read_upload
from app.services.notify import notify
from app.services.quota import reserve, settle
from app.services.storage import delete_many, get_storage, new_key

router = APIRouter(prefix="/tryons", tags=["Virtual try-on"])

Category = Literal["shirt", "tshirt", "jacket", "jeans", "trousers", "dress", "traditional"]
MODEL_CATEGORY = {"shirt": "tops", "tshirt": "tops", "jacket": "tops", "jeans": "bottoms", "trousers": "bottoms",
                  "dress": "one-pieces", "traditional": "auto"}
NOUN = {"shirt": "shirt", "tshirt": "T-shirt", "jacket": "jacket", "jeans": "pair of jeans",
        "trousers": "pair of trousers", "dress": "dress", "traditional": "Indian traditional garment"}
RUNNING = ("garment", "tryon")


def tryon_out(t: VirtualTryOn) -> TryOnOut:
    data = {f: getattr(t, f) for f in TryOnOut.model_fields if f != "has_garment"}
    return TryOnOut(**data, has_garment=bool(t.garment_key))


@router.get("/status")
def status(_: CurrentUser):
    s = get_settings()
    return {"configured": s.fal_configured, "provider": "fal.ai", "model": s.fal_tryon_model}


@router.get("")
def list_tryons(user: CurrentUser, db: Db) -> list[TryOnOut]:
    rows = db.scalars(
        select(VirtualTryOn).where(VirtualTryOn.user_id == user.id).order_by(VirtualTryOn.created_at.desc()).limit(40)
    )
    return [tryon_out(t) for t in rows]


@router.post("", status_code=202)
def create_tryon(
    user: AiUser, db: Db,
    photo_id: Annotated[uuid.UUID, Form()],
    category: Annotated[Category, Form()],
    consent: Annotated[Literal["true"], Form()],
    garment: Annotated[UploadFile | None, File()] = None,
    wardrobe_item_id: Annotated[uuid.UUID | None, Form()] = None,
    description: Annotated[str, Form(max_length=400)] = "",
) -> TryOnOut:
    """Give exactly one garment source: an uploaded picture, a wardrobe item with a photo, or a description."""
    photo = owned(db, UploadedPhoto, photo_id, user, "Photo")
    description = description.strip()
    if sum(map(bool, (garment, wardrobe_item_id, description))) != 1:
        raise AppError("Choose one garment: upload a picture, pick from your wardrobe, or describe it.", status=422)
    fal.require_fal("Virtual try-on")

    garment_bytes = None
    if garment:
        garment_bytes, _, _ = read_upload(garment)
    elif wardrobe_item_id:
        item = owned(db, WardrobeItem, wardrobe_item_id, user, "Item")
        if not item.image_key:
            raise AppError("This wardrobe item has no photo. Add one, then try it on.", status=422)
        garment_bytes = get_storage().get(item.image_key)

    record_consent(db, user, "virtual_tryon")
    model = get_settings().fal_tryon_model
    usage, _ = reserve(db, user, "tryon", "fal", model)
    usage_id = usage.id
    row = VirtualTryOn(
        user_id=user.id, photo_id=photo.id, garment_category=category, description=description or None,
        status="garment", provider=model, usage_id=usage_id,
    )
    try:
        if garment_bytes:
            _start_fitting(row, get_storage().get(photo.storage_key), garment_bytes)
        else:
            row.job = fal.submit_image(
                f"Catalogue flat-lay photograph of a single {NOUN[category]}: {description}. Full garment visible, "
                "front view, plain white background, no person, no text."
            )
        db.add(row)
        db.commit()
    except Exception:
        db.rollback()
        settle(db, usage_id, "failed")
        raise
    db.refresh(row)
    return tryon_out(row)


def _start_fitting(row: VirtualTryOn, person: bytes, garment: bytes) -> None:
    key = new_key(row.user_id, "garments")
    get_storage().put(key, garment)
    try:
        row.job = fal.submit_tryon(person, garment, MODEL_CATEGORY[row.garment_category])
    except Exception:
        delete_many([key])
        raise
    row.garment_key, row.status = key, "tryon"


def _advance(db: Session, tryon_id: uuid.UUID) -> None:
    """Moves a running job on by one step. The row lock keeps two open tabs from both doing it."""
    row = db.scalar(
        select(VirtualTryOn).where(VirtualTryOn.id == tryon_id, VirtualTryOn.status.in_(RUNNING))
        .with_for_update(skip_locked=True).execution_options(populate_existing=True)
    )
    if row is None:
        return
    usage_id = row.usage_id
    try:
        image = fal.poll(row.job)
        if image is None:
            return
        if row.status == "garment":
            photo = db.get(UploadedPhoto, row.photo_id) if row.photo_id else None
            if not photo:
                raise fal.JobFailed("The photo for this try-on was deleted.")
            try:
                person = get_storage().get(photo.storage_key)
            except NotFound as exc:
                raise fal.JobFailed("The photo for this try-on is no longer stored.") from exc
            _start_fitting(row, person, image)
            db.commit()
            return
        key = new_key(row.user_id, "tryons")
        get_storage().put(key, image)
        row.result_key, row.status, row.job = key, "completed", None
        notify(db, row.user_id, "Your try-on is ready", "See how it looks.", "/app/try-on")
        db.commit()
        settle(db, usage_id, "success")
    except fal.JobFailed as exc:
        row.status, row.error, row.job = "failed", str(exc), None
        db.commit()
        settle(db, usage_id, "failed")


@router.get("/{tryon_id}")
def get_tryon(tryon_id: uuid.UUID, user: CurrentUser, db: Db) -> TryOnOut:
    row = owned(db, VirtualTryOn, tryon_id, user, "Try-on")
    if row.status in RUNNING:
        _advance(db, row.id)
        db.refresh(row)
    return tryon_out(row)


@router.get("/{tryon_id}/image")
def result_image(tryon_id: uuid.UUID, user: CurrentUser, db: Db) -> Response:
    row = owned(db, VirtualTryOn, tryon_id, user, "Try-on")
    if not row.result_key:
        raise NotFound("This try-on has no result yet.")
    return image_response(row.result_key)


@router.get("/{tryon_id}/garment")
def garment_image(tryon_id: uuid.UUID, user: CurrentUser, db: Db) -> Response:
    row = owned(db, VirtualTryOn, tryon_id, user, "Try-on")
    if not row.garment_key:
        raise NotFound("The garment picture is not ready.")
    return image_response(row.garment_key)


@router.delete("/{tryon_id}")
def delete_tryon(tryon_id: uuid.UUID, user: CurrentUser, db: Db) -> Ok:
    row = owned(db, VirtualTryOn, tryon_id, user, "Try-on")
    if row.status in RUNNING:
        raise AppError("This try-on is still being made. Delete it when it finishes.", status=409)
    delete_many([row.result_key, row.garment_key])
    db.delete(row)
    db.commit()
    return Ok()
