import base64
import io

from fastapi import UploadFile
from PIL import Image, ImageOps, UnidentifiedImageError

from app.core.config import get_settings
from app.core.errors import AppError

Image.MAX_IMAGE_PIXELS = 60_000_000
ALLOWED = ("JPEG", "PNG", "WEBP")


def read_upload(file: UploadFile, min_side: int = 200) -> tuple[bytes, int, int]:
    limit = get_settings().max_upload_mb * 1024 * 1024
    raw = file.file.read(limit + 1)
    if len(raw) > limit:
        raise AppError(f"Choose an image under {limit // 1024 // 1024} MB.", code="image_too_large", status=413)
    return normalise(raw, min_side)


def normalise(raw: bytes, min_side: int = 1) -> tuple[bytes, int, int]:
    """Decodes by content (not file name) and re-encodes, which drops EXIF, GPS and any payload."""
    try:
        with Image.open(io.BytesIO(raw), formats=ALLOWED) as opened:
            img = ImageOps.exif_transpose(opened)
            if img.mode != "RGB":
                rgba = img.convert("RGBA")
                img = Image.new("RGB", rgba.size, "white")
                img.paste(rgba, mask=rgba.getchannel("A"))
            if min(img.size) < min_side:
                raise AppError(
                    f"This image is too small. Use one at least {min_side} pixels on each side.",
                    code="image_too_small", status=422,
                )
            img.thumbnail((1600, 1600))
            out = io.BytesIO()
            img.save(out, "JPEG", quality=90, exif=b"")
            return out.getvalue(), img.width, img.height
    except (UnidentifiedImageError, OSError, SyntaxError, ValueError, Image.DecompressionBombError):
        raise AppError("Use a JPG, PNG or WebP image.", code="invalid_image", status=422) from None


def b64(data: bytes) -> str:
    return base64.standard_b64encode(data).decode()
