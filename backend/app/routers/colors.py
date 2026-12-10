import uuid

from fastapi import APIRouter
from sqlalchemy import func, select

from app.core.deps import CurrentUser, Db, owned
from app.core.errors import AppError
from app.models import ColorPalette, StyleAnalysis
from app.schemas.api import Ok, PaletteIn, PaletteOut
from app.services.colors import GUIDE
from app.services.quota import activity

router = APIRouter(prefix="/colors", tags=["Color"])


@router.get("/guide")
def guide():
    """Classic seasonal palettes for exploring by hand. A reference, not a personal result."""
    return GUIDE


@router.get("/palettes")
def palettes(user: CurrentUser, db: Db) -> list[PaletteOut]:
    return db.scalars(
        select(ColorPalette).where(ColorPalette.user_id == user.id).order_by(ColorPalette.created_at.desc())
    ).all()


@router.post("/palettes", status_code=201)
def save_palette(body: PaletteIn, user: CurrentUser, db: Db) -> PaletteOut:
    if db.scalar(select(func.count()).select_from(ColorPalette).where(ColorPalette.user_id == user.id)) >= 100:
        raise AppError("You can keep up to 100 palettes. Delete one first.", status=409)
    if body.analysis_id:
        owned(db, StyleAnalysis, body.analysis_id, user, "Analysis")
    row = ColorPalette(user_id=user.id, **body.model_dump())
    db.add(row)
    activity(db, user.id, "palette_saved")
    db.commit()
    db.refresh(row)
    return row


@router.delete("/palettes/{palette_id}")
def delete_palette(palette_id: uuid.UUID, user: CurrentUser, db: Db) -> Ok:
    db.delete(owned(db, ColorPalette, palette_id, user, "Palette"))
    db.commit()
    return Ok()
