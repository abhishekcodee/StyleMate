import uuid
from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, Response, UploadFile
from sqlalchemy import func, select

from app.core.config import get_settings
from app.core.deps import AiUser, CurrentUser, Db, owned
from app.core.errors import AppError
from app.core.ratelimit import check_limit
from app.models import StyleAnalysis, StyleReport, UploadedPhoto
from app.routers.profile import record_consent
from app.schemas.api import AnalyseIn, AnalysisOut, Ok, PhotoOut, ReportOut
from app.services import stylist
from app.services.context import member_context
from app.services.images import read_upload
from app.services.quota import activity, metered
from app.services.retention import delete_photo
from app.services.storage import get_storage, new_key

router = APIRouter(tags=["Photos and analysis"])
MAX_PHOTOS = 20


def image_response(key: str) -> Response:
    return Response(get_storage().get(key), media_type="image/jpeg",
                    headers={"Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff"})


@router.get("/photos")
def list_photos(user: CurrentUser, db: Db) -> list[PhotoOut]:
    return db.scalars(
        select(UploadedPhoto).where(UploadedPhoto.user_id == user.id).order_by(UploadedPhoto.created_at.desc())
    ).all()


@router.post("/photos", status_code=201)
def upload_photo(file: UploadFile, user: CurrentUser, db: Db) -> PhotoOut:
    check_limit("30/hour", "upload", str(user.id))
    total = db.scalar(select(func.count()).select_from(UploadedPhoto).where(UploadedPhoto.user_id == user.id))
    if total >= MAX_PHOTOS:
        raise AppError(f"You can keep up to {MAX_PHOTOS} photos. Delete one first.", code="photo_limit", status=409)
    data, width, height = read_upload(file, min_side=320)
    key = new_key(user.id, "photos")
    get_storage().put(key, data)
    photo = UploadedPhoto(
        user_id=user.id, storage_key=key, width=width, height=height,
        expires_at=datetime.now(UTC) + timedelta(days=user.preferences.photo_retention_days),
    )
    db.add(photo)
    activity(db, user.id, "photo_added")
    db.commit()
    db.refresh(photo)
    return photo


@router.get("/photos/{photo_id}/image")
def photo_image(photo_id: uuid.UUID, user: CurrentUser, db: Db) -> Response:
    return image_response(owned(db, UploadedPhoto, photo_id, user, "Photo").storage_key)


@router.delete("/photos/{photo_id}")
def remove_photo(photo_id: uuid.UUID, user: CurrentUser, db: Db) -> Ok:
    delete_photo(db, owned(db, UploadedPhoto, photo_id, user, "Photo"))
    return Ok()


@router.post("/photos/{photo_id}/analyse", status_code=201)
def analyse(photo_id: uuid.UUID, body: AnalyseIn, user: AiUser, db: Db) -> AnalysisOut:
    photo = owned(db, UploadedPhoto, photo_id, user, "Photo")
    stylist.require_ai()
    record_consent(db, user, "photo_analysis")
    member = member_context(db, user, with_wardrobe=False).text
    model = get_settings().anthropic_model
    with metered(db, user, "analysis", "anthropic", model) as meter:
        result = stylist.analyse_photo(get_storage().get(photo.storage_key), member, meter)
        row = StyleAnalysis(
            user_id=user.id, photo_id=photo_id, undertone=result.undertone, season=result.season,
            report=result.model_dump(), model=meter["usage"].get("model", model),
        )
        db.add(row)
        db.commit()
    db.refresh(row)
    return row


@router.get("/analyses")
def list_analyses(user: CurrentUser, db: Db) -> list[AnalysisOut]:
    return db.scalars(
        select(StyleAnalysis).where(StyleAnalysis.user_id == user.id).order_by(StyleAnalysis.created_at.desc()).limit(30)
    ).all()


@router.delete("/analyses/{analysis_id}")
def delete_analysis(analysis_id: uuid.UUID, user: CurrentUser, db: Db) -> Ok:
    db.delete(owned(db, StyleAnalysis, analysis_id, user, "Analysis"))
    db.commit()
    return Ok()


@router.get("/reports")
def list_reports(user: CurrentUser, db: Db) -> list[ReportOut]:
    return db.scalars(
        select(StyleReport).where(StyleReport.user_id == user.id).order_by(StyleReport.created_at.desc()).limit(20)
    ).all()


@router.post("/reports", status_code=201)
def create_report(user: AiUser, db: Db) -> ReportOut:
    stylist.require_ai()
    member = member_context(db, user).text
    model = get_settings().anthropic_model
    with metered(db, user, "report", "anthropic", model) as meter:
        content = stylist.write_report(member, meter)
        row = StyleReport(user_id=user.id, content=content.model_dump(), model=meter["usage"].get("model", model))
        db.add(row)
        db.commit()
    db.refresh(row)
    return row
