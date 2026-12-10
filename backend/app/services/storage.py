"""Private image storage. Nothing here ever returns a public URL: the API streams bytes to the owner."""
import logging
import secrets
import time
import uuid
from pathlib import Path
from typing import Protocol

import httpx
from sqlalchemy import delete, select

from app.core.config import BACKEND, get_settings
from app.core.db import SessionLocal
from app.core.errors import NotFound, ProviderError
from app.models import StoredImage

log = logging.getLogger(__name__)


class Storage(Protocol):
    def put(self, key: str, data: bytes) -> None: ...
    def get(self, key: str) -> bytes: ...
    def delete(self, key: str) -> None: ...


class LocalStorage:
    def __init__(self, root: str):
        self.root = (BACKEND / root).resolve()

    def _path(self, key: str) -> Path:
        path = (self.root / f"{key}.jpg").resolve()
        if not path.is_relative_to(self.root):
            raise NotFound("Image not found.")
        return path

    def put(self, key: str, data: bytes) -> None:
        path = self._path(key)
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)

    def get(self, key: str) -> bytes:
        try:
            return self._path(key).read_bytes()
        except FileNotFoundError:
            raise NotFound("This image is no longer stored.") from None

    def delete(self, key: str) -> None:
        self._path(key).unlink(missing_ok=True)


class DatabaseStorage:
    """Keeps images next to the rest of the data. Simple and private; suits small sites."""

    def put(self, key: str, data: bytes) -> None:
        with SessionLocal() as db:
            db.add(StoredImage(key=key, data=data))
            db.commit()

    def get(self, key: str) -> bytes:
        with SessionLocal() as db:
            data = db.scalar(select(StoredImage.data).where(StoredImage.key == key))
        if data is None:
            raise NotFound("This image is no longer stored.")
        return data

    def delete(self, key: str) -> None:
        with SessionLocal() as db:
            db.execute(delete(StoredImage).where(StoredImage.key == key))
            db.commit()


class CloudinaryStorage:
    """Uses the `authenticated` delivery type, so assets are unreachable without a signature."""

    def __init__(self):
        import cloudinary

        s = get_settings()
        cloudinary.config(
            cloud_name=s.cloudinary_cloud_name,
            api_key=s.cloudinary_api_key,
            api_secret=s.cloudinary_api_secret,
            secure=True,
        )

    def put(self, key: str, data: bytes) -> None:
        import cloudinary.uploader

        try:
            cloudinary.uploader.upload(
                data, public_id=f"stylemate/{key}", type="authenticated", resource_type="image",
                overwrite=False, format="jpg",
            )
        except Exception as exc:
            raise ProviderError("The image could not be stored. Try again.") from exc

    def get(self, key: str) -> bytes:
        import cloudinary.utils

        # Short-lived, signed API download; used server-side only.
        url = cloudinary.utils.private_download_url(
            f"stylemate/{key}", "jpg", type="authenticated", resource_type="image",
            expires_at=int(time.time()) + 60,
        )
        try:
            res = httpx.get(url, timeout=20, follow_redirects=True)
        except httpx.HTTPError as exc:
            raise ProviderError("The image store did not respond. Try again.") from exc
        if res.status_code == 404:
            raise NotFound("This image is no longer stored.")
        if res.status_code != 200:
            raise ProviderError("The image store returned an error. Try again.")
        return res.content

    def delete(self, key: str) -> None:
        import cloudinary.uploader

        result = cloudinary.uploader.destroy(
            f"stylemate/{key}", type="authenticated", resource_type="image", invalidate=True
        )
        if result.get("result") not in ("ok", "not found"):
            raise ProviderError("The image could not be deleted. Try again.")


_storage: Storage | None = None


def get_storage() -> Storage:
    global _storage
    if _storage is None:
        s = get_settings()
        if s.storage_backend == "cloudinary":
            _storage = CloudinaryStorage()
        elif s.storage_backend == "database":
            _storage = DatabaseStorage()
        else:
            _storage = LocalStorage(s.local_storage_dir)
    return _storage


def new_key(user_id: uuid.UUID, folder: str) -> str:
    return f"{user_id}/{folder}/{secrets.token_hex(16)}"


def delete_many(keys: list[str | None]) -> None:
    """Deletes every key, then reports failure if any remained, so callers keep the database rows."""
    failed = None
    for key in filter(None, keys):
        try:
            get_storage().delete(key)
        except Exception as exc:  # noqa: BLE001 - keep going, raise below
            log.exception("Could not delete stored image")
            failed = exc
    if failed:
        raise ProviderError("Some images could not be deleted yet. Try again.") from failed
