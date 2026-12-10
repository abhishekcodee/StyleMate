"""Affiliate feed import. Affiliate networks export product listings as CSV."""
import csv
import io
import uuid
from datetime import UTC, datetime

import httpx
from pydantic import ValidationError
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.errors import AppError, IntegrationUnavailable, ProviderError
from app.models import Product
from app.schemas.api import ProductIn

MAX_ROWS = 5000
MAX_BYTES = 20 * 1024 * 1024
REQUIRED = {"external_id", "name", "brand", "category", "price", "image_url", "product_url"}


def import_csv(db: Session, raw: bytes, source: str) -> dict:
    """Adds or updates rows by (source, external_id). Bad rows are reported, never guessed at."""
    try:
        reader = csv.DictReader(io.StringIO(raw.decode("utf-8-sig")))
        rows = [r for _, r in zip(range(MAX_ROWS + 1), reader)]
    except (UnicodeDecodeError, csv.Error):
        raise AppError("This file is not a UTF-8 CSV.", code="bad_csv", status=422) from None
    if len(rows) > MAX_ROWS:
        raise AppError(f"Import up to {MAX_ROWS:,} products at a time.", code="bad_csv", status=422)
    if missing := REQUIRED - set(reader.fieldnames or []):
        raise AppError(f"The CSV is missing these columns: {', '.join(sorted(missing))}.", code="bad_csv", status=422)

    existing = {p.external_id: p for p in db.scalars(select(Product).where(Product.source == source))}
    added = updated = 0
    errors: list[str] = []
    for line, row in enumerate(rows, 2):
        values: dict = {k: v.strip() for k, v in row.items()
                        if k in ProductIn.model_fields and isinstance(v, str) and v.strip()}
        values["sizes"] = [s.strip() for s in values.get("sizes", "").split("|") if s.strip()]
        if "external_id" not in values:
            errors.append(f"Line {line}: external_id is empty")
            continue
        try:
            item = ProductIn(**values)
        except ValidationError as exc:
            first = exc.errors()[0]
            errors.append(f"Line {line}: {first['loc'][0]}: {first['msg']}")
            continue
        product = existing.get(item.external_id)
        if product:
            updated += 1
        else:
            product = existing[item.external_id] = Product(source=source)
            db.add(product)
            added += 1
        apply(product, item)
    db.commit()
    return {"added": added, "updated": updated, "skipped": len(errors), "errors": errors[:20]}


def apply(product: Product, item: ProductIn) -> None:
    data = item.model_dump()
    data["external_id"] = item.external_id or product.external_id or uuid.uuid4().hex
    data["sizes"] = [s.upper() for s in item.sizes]
    for field, value in data.items():
        setattr(product, field, value)
    product.price_checked_at = datetime.now(UTC)


def sync_feed(db: Session) -> dict:
    url = get_settings().product_feed_url
    if not url:
        raise IntegrationUnavailable("Set PRODUCT_FEED_URL on the server to sync an affiliate feed.", service="feed")
    chunks, size = [], 0
    try:
        with httpx.stream("GET", url, timeout=60, follow_redirects=True) as res:
            res.raise_for_status()
            for chunk in res.iter_bytes():
                size += len(chunk)
                if size > MAX_BYTES:
                    raise ProviderError("The product feed is larger than 20 MB.")
                chunks.append(chunk)
    except httpx.HTTPError as exc:
        raise ProviderError("The product feed could not be downloaded.") from exc
    return import_csv(db, b"".join(chunks), "feed")
