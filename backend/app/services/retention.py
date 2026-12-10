import logging
import uuid
from datetime import UTC, datetime, timedelta

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.models import (
    AuthSession, ErrorLog, Outfit, PasswordResetToken, UploadedPhoto, User, VirtualTryOn, WardrobeItem,
)
from app.services.storage import delete_many

log = logging.getLogger(__name__)


def delete_photo(db: Session, photo: UploadedPhoto) -> None:
    """Removes the photograph and every try-on picture that shows the person in it."""
    tryons = list(db.scalars(select(VirtualTryOn).where(VirtualTryOn.photo_id == photo.id)))
    delete_many([photo.storage_key, *(k for t in tryons for k in (t.result_key, t.garment_key))])
    for t in tryons:
        db.delete(t)
    db.delete(photo)
    db.commit()


def delete_account(db: Session, user: User) -> None:
    uid: uuid.UUID = user.id
    keys: list[str | None] = []
    for column, owner in (
        (UploadedPhoto.storage_key, UploadedPhoto.user_id), (VirtualTryOn.result_key, VirtualTryOn.user_id),
        (VirtualTryOn.garment_key, VirtualTryOn.user_id), (WardrobeItem.image_key, WardrobeItem.user_id),
        (Outfit.visual_key, Outfit.user_id),
    ):
        keys += db.scalars(select(column).where(owner == uid))
    delete_many(keys)
    db.execute(delete(User).where(User.id == uid))  # the database cascades the rest
    db.commit()


def purge_expired(db: Session) -> int:
    now = datetime.now(UTC)
    count = 0
    for photo in db.scalars(select(UploadedPhoto).where(UploadedPhoto.expires_at <= now)).all():
        try:
            delete_photo(db, photo)
            count += 1
        except Exception:  # noqa: BLE001 - one failure must not block the rest
            db.rollback()
            log.exception("Expired photo could not be removed; it will be retried")
    db.execute(delete(AuthSession).where(AuthSession.expires_at <= now))
    db.execute(delete(PasswordResetToken).where(PasswordResetToken.expires_at <= now))
    db.execute(delete(ErrorLog).where(ErrorLog.created_at <= now - timedelta(days=90)))
    db.commit()
    return count
