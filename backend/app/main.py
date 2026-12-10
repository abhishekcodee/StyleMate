import asyncio
import logging
import traceback
from contextlib import asynccontextmanager

from fastapi import APIRouter, FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException

from app.core.config import get_settings
from app.core.db import SessionLocal
from app.core.errors import AppError
from app.models import ErrorLog
from app.routers import (
    admin, auth, billing, chat, closet, colors, outfits, photos, profile, public, shop, tryon, wardrobe,
)
from app.services.retention import purge_expired

logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")
for noisy in ("httpx", "httpx2", "httpcore"):
    logging.getLogger(noisy).setLevel(logging.WARNING)  # INFO lines include signed URLs
log = logging.getLogger("stylemate")


def _purge() -> None:
    with SessionLocal() as db:
        if count := purge_expired(db):
            log.info("Removed %s expired photos", count)


async def _retention_loop() -> None:
    while True:
        try:
            await asyncio.to_thread(_purge)
        except Exception:  # noqa: BLE001
            log.exception("Retention job failed; it runs again in an hour")
        await asyncio.sleep(3600)


@asynccontextmanager
async def lifespan(_: FastAPI):
    task = asyncio.create_task(_retention_loop())
    yield
    task.cancel()


app = FastAPI(
    title="STYLEMATE AI API", version="1.0.0", lifespan=lifespan,
    docs_url="/api/docs", redoc_url=None, openapi_url="/api/openapi.json",
    description="Browser calls use an HttpOnly session cookie plus `X-Requested-With: stylemate`. "
                "Other clients get a bearer token from `POST /api/auth/token`.",
)


def _error(status: int, code: str, message: str, **extra) -> JSONResponse:
    return JSONResponse({"error": {"code": code, "message": message, **extra}}, status_code=status)


def _record(request: Request, kind: str, message: str, detail: str | None = None) -> None:
    """Keeps the path but never the query string, headers or body."""
    try:
        with SessionLocal() as db:
            db.add(ErrorLog(method=request.method, path=request.url.path[:300], kind=kind[:120],
                            message=message[:2000], detail=detail))
            db.commit()
    except Exception:  # noqa: BLE001
        log.exception("Could not write to the error log")


@app.exception_handler(AppError)
def handle_app_error(request: Request, exc: AppError):
    if exc.status >= 500 and exc.code != "integration_unavailable":
        _record(request, exc.code, exc.message, type(exc.__cause__).__name__ if exc.__cause__ else None)
    return _error(exc.status, exc.code, exc.message, **exc.extra)


@app.exception_handler(RequestValidationError)
def handle_validation(_: Request, exc: RequestValidationError):
    fields = {".".join(str(p) for p in e["loc"][1:]) or "body": e["msg"].removeprefix("Value error, ")
              for e in exc.errors()}
    name, problem = next(iter(fields.items()))
    return _error(422, "validation", f"{name.replace('_', ' ').capitalize()}: {problem}", fields=fields)


@app.exception_handler(HTTPException)
def handle_http(_: Request, exc: HTTPException):
    return _error(exc.status_code, "http_error", str(exc.detail))


@app.exception_handler(Exception)
def handle_unexpected(request: Request, exc: Exception):
    # Frames only: exception text from the database driver can contain personal data.
    frames = "".join(traceback.format_tb(exc.__traceback__)[-6:])
    _record(request, type(exc).__name__, "Unexpected error", frames)
    return _error(500, "server_error", "Something went wrong on our side. Try again in a moment.")


@app.middleware("http")
async def guard(request: Request, call_next):
    """Refuses oversized bodies before they are read, and adds security headers."""
    if request.method in ("POST", "PUT", "PATCH"):
        length = request.headers.get("content-length")
        limit = 21 if request.url.path == "/api/admin/products/import" else get_settings().max_upload_mb + 1
        if length is None and "transfer-encoding" in request.headers:
            return _error(411, "length_required", "Send a Content-Length header.")
        if length and (not length.isdigit() or int(length) > limit * 1024 * 1024):
            return _error(413, "too_large", f"Choose a file under {limit - 1} MB.")
    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("Referrer-Policy", "no-referrer")
    response.headers.setdefault("Cache-Control", "no-store")
    return response


api = APIRouter(prefix="/api")
# closet before wardrobe: /wardrobe/analysis must not be read as /wardrobe/{item_id}
for module in (public, auth, profile, photos, colors, outfits, closet, wardrobe, tryon, chat, shop, billing, admin):
    api.include_router(module.router)
app.include_router(api)
