from fastapi import APIRouter
from sqlalchemy import select, text

from app.core.config import get_settings
from app.core.deps import Db, system_settings
from app.models import FashionCategory, Plan, SiteContent, Testimonial

router = APIRouter(tags=["Public"])


def plan_out(p: Plan) -> dict:
    return {"code": p.code, "name": p.name, "tagline": p.tagline, "price_inr": p.price_inr, "features": p.features,
            "limits": p.limits}


@router.get("/health")
def health(db: Db):
    db.execute(text("select 1"))
    return {"status": "ok"}


@router.get("/site")
def site(db: Db):
    s, system = get_settings(), system_settings(db)
    landing = db.get(SiteContent, "landing")
    categories: dict[str, list] = {"occasion": [], "product": [], "style": []}
    for c in db.scalars(select(FashionCategory).where(FashionCategory.is_active)
                        .order_by(FashionCategory.position, FashionCategory.label)):
        categories.setdefault(c.kind, []).append({"slug": c.slug, "label": c.label})
    return {
        "landing": landing.value if landing else None,
        "plans": [plan_out(p) for p in db.scalars(select(Plan).order_by(Plan.position))],
        "testimonials": [
            {"display_name": t.display_name, "quote": t.quote}
            for t in db.scalars(select(Testimonial).where(Testimonial.approved)
                                .order_by(Testimonial.updated_at.desc()).limit(6))
        ],
        "categories": categories,
        "notice": system["notice"],
        "registrations_open": system["registrations_open"],
        "features": {"ai": s.ai_configured and system["ai_enabled"], "tryon": s.fal_configured,
                     "payments": s.payments_configured},
    }
