from typing import Annotated

from fastapi import APIRouter, Query
from sqlalchemy import or_, select

from app.core.deps import CurrentUser, Db
from app.core.errors import QuotaExceeded
from app.models import Product
from app.schemas.api import ProductOut
from app.services.context import latest_analysis
from app.services.quota import current_plan

router = APIRouter(prefix="/products", tags=["Shopping"])


def _distance(a: str, b: str) -> float:
    return sum((int(a[i:i + 2], 16) - int(b[i:i + 2], 16)) ** 2 for i in (1, 3, 5)) ** 0.5


def palette_match(product: Product, palette: list[dict]) -> str | None:
    if not product.color_hex or not palette:
        return None
    nearest = min(palette, key=lambda c: _distance(c["hex"], product.color_hex))
    return nearest["name"] if _distance(nearest["hex"], product.color_hex) < 60 else None


@router.get("")
def search(
    user: CurrentUser, db: Db,
    q: Annotated[str, Query(max_length=80)] = "",
    category: Annotated[str, Query(max_length=60)] = "",
    brand: Annotated[str, Query(max_length=200, description="Comma-separated")] = "",
    color: Annotated[str, Query(max_length=60)] = "",
    size: Annotated[str, Query(max_length=20)] = "",
    style: Annotated[str, Query(max_length=80)] = "",
    min_price: Annotated[int | None, Query(ge=0)] = None,
    max_price: Annotated[int | None, Query(ge=0)] = None,
):
    """Real catalogue listings only. Those near the member's analysed colors come first."""
    plan = current_plan(db, user.id)
    if not plan.limits.get("shopping"):
        raise QuotaExceeded(f"The {plan.name} plan does not include the shopping assistant.", kind="shopping",
                            plan=plan.code)
    stmt = select(Product).where(Product.is_active)
    if q.strip():
        stmt = stmt.where(or_(*(c.icontains(q.strip(), autoescape=True)
                                for c in (Product.name, Product.brand, Product.description))))
    if category:
        stmt = stmt.where(Product.category == category)
    if brands := [b.strip() for b in brand.split(",") if b.strip()]:
        stmt = stmt.where(or_(*(Product.brand.icontains(b, autoescape=True) for b in brands)))
    if color.strip():
        stmt = stmt.where(Product.color_name.icontains(color.strip(), autoescape=True))
    if size.strip():
        stmt = stmt.where(Product.sizes.contains([size.strip().upper()]))
    if style:
        stmt = stmt.where(Product.style == style)
    if min_price is not None:
        stmt = stmt.where(Product.price >= min_price)
    if max_price is not None:
        stmt = stmt.where(Product.price <= max_price)
    rows = db.scalars(stmt.order_by(Product.updated_at.desc()).limit(120)).all()

    analysis = latest_analysis(db, user.id)
    palette = [c for k in ("best_colors", "neutrals", "accents") for c in analysis.report[k]] if analysis else []
    items = []
    for p in rows:
        out = ProductOut.model_validate(p)
        out.palette_match = palette_match(p, palette)
        items.append(out)
    items.sort(key=lambda o: o.palette_match is None)
    has_any = bool(items) or db.scalar(select(Product.id).where(Product.is_active).limit(1)) is not None
    return {"items": items, "catalogue_empty": not has_any}
