from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, Response
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.core.deps import CurrentUser, Db
from app.core.errors import AppError
from app.core.ratelimit import check_limit
from app.core.security import COOKIE_NAME, verify_password
from app.models import (
    ColorPalette, ConsentRecord, Notification, OutfitRecommendation, SavedOutfit, StyleAnalysis, StyleReport,
    Testimonial, UploadedPhoto, UsageLog, User, WardrobeAnalysis, WardrobeItem,
)
from app.schemas.api import DeleteAccountIn, Ok, PrivacyIn, ProfileIn, TestimonialIn
from app.services.context import describe
from app.services.quota import current_plan, current_subscription, usage_summary
from app.services.retention import delete_account

router = APIRouter(prefix="/me", tags=["Profile"])
POLICY_VERSION = "2026-12"
PROFILE_FIELDS = ("age_range", "clothing_category", "height_cm", "measurements", "country", "city")
PREFERENCE_FIELDS = ("styles", "favorite_colors", "occasions", "fashion_notes", "budget_range")
COMPLETION = ("age_range", "clothing_category", "height_cm", "country", "styles", "favorite_colors", "occasions",
              "budget_range")
EMPTY = {"measurements": dict, "styles": list, "favorite_colors": list, "occasions": list}


def me_payload(db: Session, user: User) -> dict:
    db.refresh(user)
    profile = {f: getattr(user.profile, f) for f in PROFILE_FIELDS}
    profile |= {f: getattr(user.preferences, f) for f in PREFERENCE_FIELDS}
    plan, sub = current_plan(db, user.id), current_subscription(db, user.id)
    missing = [f for f in COMPLETION if not profile[f]]
    return {
        "id": user.id, "name": user.name, "email": user.email, "created_at": user.created_at,
        "is_admin": bool(user.admin), "onboarded": bool(user.profile.onboarded_at), "profile": profile,
        "completion": round(100 * (1 - len(missing) / len(COMPLETION))), "missing": missing,
        "privacy": {"photo_retention_days": user.preferences.photo_retention_days,
                    "training_consent": user.preferences.training_consent},
        "plan": {"code": plan.code, "name": plan.name, "limits": plan.limits, "ends_at": sub.ends_at if sub else None},
        "usage": usage_summary(db, user.id, plan),
    }


@router.get("")
def get_me(user: CurrentUser, db: Db):
    return me_payload(db, user)


@router.patch("")
def update_me(body: ProfileIn, user: CurrentUser, db: Db):
    data = body.model_dump(exclude_unset=True)
    if data.get("name"):
        user.name = data["name"]
    for fields, target in ((PROFILE_FIELDS, user.profile), (PREFERENCE_FIELDS, user.preferences)):
        for field in fields:
            if field in data:
                value = data[field]
                if field == "measurements" and value:
                    value = {k: v for k, v in value.items() if v is not None}
                setattr(target, field, value or (EMPTY[field]() if field in EMPTY else None))
    if data.get("onboarded") and not user.profile.onboarded_at:
        user.profile.onboarded_at = datetime.now(UTC)
    db.commit()
    return me_payload(db, user)


@router.patch("/privacy")
def update_privacy(body: PrivacyIn, user: CurrentUser, db: Db):
    if body.photo_retention_days:
        user.preferences.photo_retention_days = body.photo_retention_days
        db.execute(
            update(UploadedPhoto).where(UploadedPhoto.user_id == user.id)
            .values(expires_at=UploadedPhoto.created_at + timedelta(days=body.photo_retention_days))
        )
    if body.training_consent is not None and body.training_consent != user.preferences.training_consent:
        user.preferences.training_consent = body.training_consent
        record_consent(db, user, "model_training", body.training_consent)
    db.commit()
    return me_payload(db, user)


def record_consent(db: Session, user: User, kind: str, granted: bool = True) -> None:
    db.add(ConsentRecord(user_id=user.id, kind=kind, granted=granted, policy_version=POLICY_VERSION))


@router.get("/export")
def export_data(user: CurrentUser, db: Db):
    """Everything we hold about the member, except image files (viewable in the app)."""
    def rows(model, *fields):
        found = db.scalars(select(model).where(model.user_id == user.id))
        return [{f: getattr(r, f) for f in fields} for r in found]

    return {
        "account": me_payload(db, user),
        "photos": rows(UploadedPhoto, "id", "created_at", "expires_at"),
        "analyses": rows(StyleAnalysis, "created_at", "report"),
        "reports": rows(StyleReport, "created_at", "content"),
        "palettes": rows(ColorPalette, "name", "colors", "created_at"),
        "wardrobe": [describe(i) for i in db.scalars(select(WardrobeItem).where(WardrobeItem.user_id == user.id))],
        "wardrobe_analyses": rows(WardrobeAnalysis, "created_at", "source", "inventory", "insights"),
        "outfits": [
            {"occasion": r.occasion, "created_at": r.created_at,
             "outfits": [{"title": o.title, "details": o.details} for o in r.outfits]}
            for r in db.scalars(select(OutfitRecommendation).where(OutfitRecommendation.user_id == user.id))
        ],
        "consents": rows(ConsentRecord, "kind", "granted", "policy_version", "created_at"),
    }


@router.delete("")
def delete_me(body: DeleteAccountIn, user: CurrentUser, response: Response, db: Db) -> Ok:
    check_limit("10/hour", "delete-account", str(user.id))
    if not verify_password(body.password, user.password_hash):
        raise AppError("That password is not right, so nothing was deleted.", code="bad_password")
    delete_account(db, user)
    response.delete_cookie(COOKIE_NAME, path="/")
    return Ok()


@router.get("/activity")
def activity(user: CurrentUser, db: Db):
    rows = db.scalars(
        select(UsageLog).where(UsageLog.user_id == user.id, UsageLog.status == "success")
        .order_by(UsageLog.created_at.desc()).limit(8)
    )
    return [{"id": r.id, "kind": r.kind, "created_at": r.created_at} for r in rows]


@router.get("/counts")
def counts(user: CurrentUser, db: Db):
    def count(model):
        return db.scalar(select(func.count()).select_from(model).where(model.user_id == user.id))

    return {"photos": count(UploadedPhoto), "analyses": count(StyleAnalysis), "wardrobe": count(WardrobeItem),
            "saved": count(SavedOutfit)}


@router.get("/notifications")
def notifications(user: CurrentUser, db: Db):
    rows = db.scalars(
        select(Notification).where(Notification.user_id == user.id).order_by(Notification.created_at.desc()).limit(20)
    )
    return [{"id": n.id, "title": n.title, "body": n.body, "link": n.link, "read": bool(n.read_at),
             "created_at": n.created_at} for n in rows]


@router.post("/notifications/read")
def read_notifications(user: CurrentUser, db: Db) -> Ok:
    db.execute(update(Notification).where(Notification.user_id == user.id, Notification.read_at.is_(None))
               .values(read_at=datetime.now(UTC)))
    db.commit()
    return Ok()


@router.get("/testimonial")
def get_testimonial(user: CurrentUser, db: Db):
    row = db.scalar(select(Testimonial).where(Testimonial.user_id == user.id))
    return {"display_name": row.display_name, "quote": row.quote, "approved": row.approved} if row else None


@router.put("/testimonial")
def put_testimonial(body: TestimonialIn, user: CurrentUser, db: Db) -> Ok:
    row = db.scalar(select(Testimonial).where(Testimonial.user_id == user.id)) or Testimonial(user_id=user.id)
    row.display_name, row.quote, row.approved = body.display_name, body.quote, False
    db.add(row)
    db.commit()
    return Ok()
