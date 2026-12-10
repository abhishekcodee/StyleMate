import re
import uuid
from datetime import UTC, datetime, timedelta
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, File, Query, UploadFile
from sqlalchemy import Date, cast, delete, func, or_, select
from sqlalchemy.exc import IntegrityError

from app.core.config import get_settings
from app.core.deps import CurrentAdmin, Db, current_admin, system_settings
from app.core.errors import AppError, Conflict, NotFound
from app.models import (
    AdminUser, AuthSession, ErrorLog, FashionCategory, Payment, Plan, Product, SiteContent, Subscription,
    Testimonial, UsageLog, User,
)
from app.routers.public import plan_out
from app.schemas.api import AdminUserIn, CategoryIn, LandingContent, Ok, PlanIn, ProductIn, ProductOut, SystemContent
from app.services import catalogue
from app.services.payments import activate

router = APIRouter(prefix="/admin", tags=["Admin"], dependencies=[Depends(current_admin)])
PAGE = 25
Search = Annotated[str, Query(max_length=120)]
Page = Annotated[int, Query(ge=1)]


def get_or_404(db, model, key, label):
    row = db.get(model, key)
    if row is None:
        raise NotFound(f"{label} not found.")
    return row


def paginate(db, stmt, order, page: int):
    total = db.scalar(select(func.count()).select_from(stmt.subquery()))
    rows = db.scalars(stmt.order_by(order).offset((page - 1) * PAGE).limit(PAGE)).all()
    return rows, {"total": total, "page": page, "pages": max(1, -(-total // PAGE))}


def live_subscription():
    return (Subscription.status == "active",
            or_(Subscription.ends_at.is_(None), Subscription.ends_at > datetime.now(UTC)))


@router.get("/overview")
def overview(db: Db):
    now = datetime.now(UTC)

    def count(model, *where):
        return db.scalar(select(func.count()).select_from(model).where(*where))

    plans = db.execute(
        select(Subscription.plan_code, func.count()).where(*live_subscription()).group_by(Subscription.plan_code)
    )
    revenue = db.scalar(select(func.coalesce(func.sum(Payment.amount_paise), 0)).where(
        Payment.status == "paid", Payment.verified_at >= now - timedelta(days=30)))
    return {
        "users": count(User), "new_users_7d": count(User, User.created_at >= now - timedelta(days=7)),
        "active_24h": count(User, User.last_seen_at >= now - timedelta(days=1)),
        "active_30d": count(User, User.last_seen_at >= now - timedelta(days=30)),
        "subscriptions": {code: n for code, n in plans}, "revenue_inr_30d": int(revenue) / 100,
        "errors_24h": count(ErrorLog, ErrorLog.created_at >= now - timedelta(days=1)),
        "products": count(Product, Product.is_active),
        "reviews_waiting": count(Testimonial, Testimonial.approved.is_(False)),
    }


@router.get("/usage")
def usage(db: Db, days: Annotated[int, Query(ge=1, le=90)] = 30):
    since = datetime.now(UTC) - timedelta(days=days)
    where = (UsageLog.created_at >= since, UsageLog.provider.is_not(None))
    day = cast(func.timezone("UTC", UsageLog.created_at), Date).label("day")
    daily = db.execute(select(day, func.count()).where(*where).group_by("day").order_by("day")).all()
    kinds = db.execute(
        select(
            UsageLog.kind, UsageLog.provider, UsageLog.model, func.count(),
            func.count().filter(UsageLog.status == "failed"),
            func.coalesce(func.sum(UsageLog.input_tokens), 0), func.coalesce(func.sum(UsageLog.output_tokens), 0),
            func.avg(UsageLog.latency_ms),
        ).where(*where).group_by(UsageLog.kind, UsageLog.provider, UsageLog.model).order_by(func.count().desc())
    ).all()
    return {
        "daily": [{"date": d.isoformat(), "requests": n} for d, n in daily],
        "by_kind": [
            {"kind": k, "provider": p, "model": m, "requests": n, "failed": f, "input_tokens": int(i),
             "output_tokens": int(o), "avg_latency_ms": round(float(a)) if a else None}
            for k, p, m, n, f, i, o, a in kinds
        ],
    }


@router.get("/users")
def users(db: Db, q: Search = "", page: Page = 1):
    """Account data only. Photographs, wardrobes and chats are never visible to administrators."""
    stmt = select(User)
    if q.strip():
        stmt = stmt.where(or_(User.email.icontains(q.strip(), autoescape=True),
                              User.name.icontains(q.strip(), autoescape=True)))
    rows, meta = paginate(db, stmt, User.created_at.desc(), page)
    ids = [u.id for u in rows]
    subs = {s.user_id: s for s in
            db.scalars(select(Subscription).where(Subscription.user_id.in_(ids), *live_subscription()))}
    admins = set(db.scalars(select(AdminUser.user_id).where(AdminUser.user_id.in_(ids))))
    return {
        **meta,
        "items": [
            {"id": u.id, "name": u.name, "email": u.email, "is_active": u.is_active, "is_admin": u.id in admins,
             "created_at": u.created_at, "last_seen_at": u.last_seen_at,
             "plan": subs[u.id].plan_code if u.id in subs else "free",
             "plan_source": subs[u.id].source if u.id in subs else None,
             "plan_ends_at": subs[u.id].ends_at if u.id in subs else None}
            for u in rows
        ],
    }


@router.patch("/users/{user_id}")
def update_user(user_id: uuid.UUID, body: AdminUserIn, admin: CurrentAdmin, db: Db) -> Ok:
    user = get_or_404(db, User, user_id, "User")
    if user.id == admin.id and (body.is_active is False or body.is_admin is False):
        raise AppError("You can't remove your own access. Ask another administrator.", status=409)
    if body.is_active is not None:
        user.is_active = body.is_active
        if not body.is_active:
            db.execute(delete(AuthSession).where(AuthSession.user_id == user.id))
    if body.is_admin is True and not user.admin:
        db.add(AdminUser(user_id=user.id, granted_by=admin.id))
    elif body.is_admin is False:
        db.execute(delete(AdminUser).where(AdminUser.user_id == user.id))
    if body.plan == "free":
        sub = db.scalar(select(Subscription).where(Subscription.user_id == user.id, Subscription.status == "active"))
        if sub:
            sub.status, sub.ends_at = "cancelled", datetime.now(UTC)
    elif body.plan:
        activate(db, user.id, body.plan, "admin", timedelta(days=body.plan_days) if body.plan_days else None)
    db.commit()
    return Ok()


@router.get("/payments")
def payments(db: Db):
    rows = db.execute(
        select(Payment, User.email).outerjoin(User, User.id == Payment.user_id)
        .order_by(Payment.created_at.desc()).limit(100)
    )
    return [{"id": p.id, "email": email, "plan": p.plan_code, "amount_inr": p.amount_paise / 100, "status": p.status,
             "order_id": p.provider_order_id, "payment_id": p.provider_payment_id, "created_at": p.created_at}
            for p, email in rows]


# --- catalogue ---
@router.get("/products")
def products(db: Db, q: Search = "", page: Page = 1):
    stmt = select(Product)
    if q.strip():
        stmt = stmt.where(or_(Product.name.icontains(q.strip(), autoescape=True),
                              Product.brand.icontains(q.strip(), autoescape=True)))
    rows, meta = paginate(db, stmt, Product.updated_at.desc(), page)
    return {**meta, "items": [ProductOut.model_validate(p) for p in rows]}


def _save_product(db, product: Product, body: ProductIn) -> Product:
    catalogue.apply(product, body)
    db.add(product)
    try:
        db.commit()
    except IntegrityError:
        raise Conflict("A product with this ID already exists.") from None
    db.refresh(product)
    return product


@router.post("/products", status_code=201)
def add_product(body: ProductIn, db: Db) -> ProductOut:
    return _save_product(db, Product(source="manual"), body)


@router.put("/products/{product_id}")
def edit_product(product_id: uuid.UUID, body: ProductIn, db: Db) -> ProductOut:
    return _save_product(db, get_or_404(db, Product, product_id, "Product"), body)


@router.delete("/products/{product_id}")
def delete_product(product_id: uuid.UUID, db: Db) -> Ok:
    db.delete(get_or_404(db, Product, product_id, "Product"))
    db.commit()
    return Ok()


@router.post("/products/import")
def import_products(file: Annotated[UploadFile, File()], db: Db):
    raw = file.file.read(catalogue.MAX_BYTES + 1)
    if len(raw) > catalogue.MAX_BYTES:
        raise AppError("Choose a CSV under 20 MB.", status=413)
    return catalogue.import_csv(db, raw, "csv")


@router.post("/products/sync")
def sync_products(db: Db):
    return catalogue.sync_feed(db)


# --- categories, plans, content ---
@router.get("/categories")
def categories(db: Db):
    rows = db.scalars(select(FashionCategory).order_by(FashionCategory.kind, FashionCategory.position))
    return [{"id": c.id, "kind": c.kind, "slug": c.slug, "label": c.label, "position": c.position,
             "is_active": c.is_active} for c in rows]


@router.post("/categories", status_code=201)
def add_category(body: CategoryIn, db: Db) -> Ok:
    slug = re.sub(r"[^a-z0-9]+", "-", body.label.lower()).strip("-")[:60]
    if not slug:
        raise AppError("Use letters or numbers in the name.", status=422)
    db.add(FashionCategory(slug=slug, **body.model_dump()))
    try:
        db.commit()
    except IntegrityError:
        raise Conflict("This category already exists.") from None
    return Ok()


@router.put("/categories/{category_id}")
def edit_category(category_id: uuid.UUID, body: CategoryIn, db: Db) -> Ok:
    row = get_or_404(db, FashionCategory, category_id, "Category")
    row.label, row.position, row.is_active = body.label, body.position, body.is_active  # slug stays stable
    db.commit()
    return Ok()


@router.delete("/categories/{category_id}")
def delete_category(category_id: uuid.UUID, db: Db) -> Ok:
    db.delete(get_or_404(db, FashionCategory, category_id, "Category"))
    db.commit()
    return Ok()


@router.put("/plans/{code}")
def edit_plan(code: str, body: PlanIn, db: Db):
    plan = get_or_404(db, Plan, code, "Plan")
    if code == "free" and body.price_inr:
        raise AppError("The Free plan has to stay free.", status=422)
    for field, value in body.model_dump().items():
        setattr(plan, field, value)
    db.commit()
    return plan_out(plan)


def _put_content(db, key: str, value: dict) -> Ok:
    row = db.get(SiteContent, key) or SiteContent(key=key)
    row.value = value
    db.add(row)
    db.commit()
    return Ok()


@router.put("/content/landing")
def edit_landing(body: LandingContent, db: Db) -> Ok:
    return _put_content(db, "landing", body.model_dump())


@router.get("/system")
def system(db: Db):
    s = get_settings()

    def row(name, used_for, configured, detail, env):
        return {"name": name, "used_for": used_for, "configured": configured, "detail": detail, "env": env}

    return {
        "settings": system_settings(db),
        "integrations": [
            row("Anthropic Claude", "Photo analysis, outfits, wardrobe, assistant and reports", s.ai_configured,
                s.anthropic_model, "ANTHROPIC_API_KEY"),
            row("fal.ai", "Virtual try-on and outfit pictures", s.fal_configured,
                f"{s.fal_tryon_model}, {s.fal_image_model}", "FAL_KEY"),
            row("Cloudinary", "Private image storage", s.storage_backend == "cloudinary",
                f"Storing in: {s.storage_backend}", "STORAGE_BACKEND, CLOUDINARY_*"),
            row("Razorpay", "Paid plans", s.payments_configured,
                "Webhook secret set" if s.razorpay_webhook_secret else "Webhook secret not set", "RAZORPAY_*"),
            row("Email (SMTP)", "Password resets", s.email_configured, s.smtp_host or "No server set",
                "SMTP_*, EMAIL_FROM"),
            row("Affiliate feed", "Shopping catalogue sync", bool(s.product_feed_url),
                "CSV upload works without it", "PRODUCT_FEED_URL"),
        ],
    }


@router.put("/system")
def edit_system(body: SystemContent, db: Db) -> Ok:
    return _put_content(db, "system", body.model_dump())


@router.get("/errors")
def errors(db: Db):
    rows = db.scalars(select(ErrorLog).order_by(ErrorLog.created_at.desc()).limit(100))
    return [{"id": e.id, "method": e.method, "path": e.path, "kind": e.kind, "message": e.message,
             "detail": e.detail, "created_at": e.created_at} for e in rows]


@router.get("/testimonials")
def testimonials(db: Db):
    rows = db.scalars(select(Testimonial).order_by(Testimonial.approved, Testimonial.updated_at.desc()).limit(200))
    return [{"id": t.id, "display_name": t.display_name, "quote": t.quote, "approved": t.approved,
             "updated_at": t.updated_at} for t in rows]


@router.post("/testimonials/{testimonial_id}/{action}")
def moderate(testimonial_id: uuid.UUID, action: Literal["approve", "hide", "delete"], db: Db) -> Ok:
    row = get_or_404(db, Testimonial, testimonial_id, "Review")
    if action == "delete":
        db.delete(row)
    else:
        row.approved = action == "approve"
    db.commit()
    return Ok()
