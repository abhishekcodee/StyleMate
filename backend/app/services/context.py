"""Turns a member's own records into the context the stylist reads, and maps its references back."""
import json
import uuid
from dataclasses import dataclass

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Product, StyleAnalysis, User, WardrobeItem


@dataclass
class MemberContext:
    text: str
    wardrobe: dict[str, WardrobeItem]  # "W1" -> item


def wardrobe_of(db: Session, user_id: uuid.UUID) -> list[WardrobeItem]:
    return list(db.scalars(
        select(WardrobeItem).where(WardrobeItem.user_id == user_id).order_by(WardrobeItem.created_at)
    ))


def latest_analysis(db: Session, user_id: uuid.UUID) -> StyleAnalysis | None:
    return db.scalar(
        select(StyleAnalysis).where(StyleAnalysis.user_id == user_id).order_by(StyleAnalysis.created_at.desc()).limit(1)
    )


def describe(item: WardrobeItem) -> dict:
    data = {
        "name": item.name, "category": item.category, "type": item.garment_type, "color": item.color_name,
        "hex": item.color_hex, "other_colors": [c.get("name") for c in item.other_colors or []],
        "pattern": item.pattern, "brand": item.brand, "notes": item.notes,
    }
    return {k: v for k, v in data.items() if v}


def member_context(db: Session, user: User, *, with_wardrobe: bool = True) -> MemberContext:
    p, pref = user.profile, user.preferences
    profile = {
        "first_name": user.name.split()[0], "age_range": p.age_range, "clothing_category": p.clothing_category,
        "height_cm": p.height_cm, "measurements_cm": p.measurements, "city": p.city, "country": p.country,
        "styles": pref.styles, "favorite_colors": pref.favorite_colors, "occasions": pref.occasions,
        "budget_range": pref.budget_range, "notes": pref.fashion_notes,
    }
    data: dict = {"profile": {k: v for k, v in profile.items() if v}}
    if analysis := latest_analysis(db, user.id):
        r = analysis.report
        data["color_analysis"] = {
            "undertone": f"{r['undertone']} ({r['undertone_confidence']} confidence)", "season": r["season"],
            "best": [c["name"] for c in r["best_colors"]], "neutrals": [c["name"] for c in r["neutrals"]],
            "accents": [c["name"] for c in r["accents"]],
            "less_flattering": [c["name"] for c in r["less_flattering"]],
        }
    refs: dict[str, WardrobeItem] = {}
    if with_wardrobe:
        refs = {f"W{n}": item for n, item in enumerate(wardrobe_of(db, user.id), 1)}
        data["wardrobe"] = {ref: describe(item) for ref, item in refs.items()}
    body = json.dumps(data, ensure_ascii=False).replace("<", "\\u003c")  # cannot close the tag below
    return MemberContext(f"<member_data>{body}</member_data>", refs)


def catalogue_context(products: list[Product]) -> tuple[str, dict[str, Product]]:
    refs = {f"P{n}": p for n, p in enumerate(products, 1)}
    if not refs:
        return "The product catalogue is empty, so recommend types of garments, never specific listings.", refs
    rows = {
        ref: {"name": p.name, "brand": p.brand, "category": p.category, "color": p.color_name,
              "price_inr": float(p.price)}
        for ref, p in refs.items()
    }
    body = json.dumps(rows, ensure_ascii=False).replace("<", "\\u003c")
    return f"Products you may reference by P-number:\n<catalogue>{body}</catalogue>", refs
