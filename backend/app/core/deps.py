from datetime import UTC, datetime, timedelta
from typing import Annotated

from fastapi import Depends, Request
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.errors import Forbidden, IntegrationUnavailable, NotFound, Unauthorized
from app.core.ratelimit import check_limit
from app.core.security import COOKIE_NAME, decode_token
from app.models import AuthSession, SiteContent, User

Db = Annotated[Session, Depends(get_db)]
SAFE_METHODS = {"GET", "HEAD", "OPTIONS"}


def current_session(request: Request, db: Db) -> AuthSession:
    scheme, _, bearer = request.headers.get("authorization", "").partition(" ")
    token = bearer if scheme.lower() == "bearer" else None
    if not token:
        token = request.cookies.get(COOKIE_NAME)
        # Another site cannot add a custom header without a CORS preflight, which we never approve.
        if token and request.method not in SAFE_METHODS and request.headers.get("x-requested-with") != "stylemate":
            raise Forbidden("This request did not come from the STYLEMATE app.", code="csrf")
    ids = decode_token(token) if token else None
    if not ids:
        raise Unauthorized("Log in to continue.")
    session = db.get(AuthSession, ids[1])
    if not session or session.user_id != ids[0] or session.expires_at <= datetime.now(UTC):
        raise Unauthorized("Your session has ended. Log in again.")
    return session


CurrentSession = Annotated[AuthSession, Depends(current_session)]


def current_user(session: CurrentSession, db: Db) -> User:
    user = db.get(User, session.user_id)
    if not user or not user.is_active:
        raise Unauthorized("This account is not active.")
    now = datetime.now(UTC)
    if not user.last_seen_at or now - user.last_seen_at > timedelta(minutes=5):
        user.last_seen_at = now
        db.commit()
    return user


CurrentUser = Annotated[User, Depends(current_user)]


def current_admin(user: CurrentUser) -> User:
    if not user.admin:
        raise NotFound("Not found.")  # do not advertise that the admin API exists
    return user


CurrentAdmin = Annotated[User, Depends(current_admin)]


def system_settings(db: Session) -> dict:
    row = db.get(SiteContent, "system")
    return {"registrations_open": True, "ai_enabled": True, "notice": "", **(row.value if row else {})}


def ai_user(user: CurrentUser, db: Db) -> User:
    """Guards every endpoint that spends money with a provider."""
    if not system_settings(db)["ai_enabled"]:
        raise IntegrationUnavailable("AI features are paused by the administrator. Try again later.", service="paused")
    check_limit("12/minute", "ai", str(user.id))
    return user


AiUser = Annotated[User, Depends(ai_user)]


def owned(db: Session, model, item_id, user: User, label: str):
    row = db.get(model, item_id)
    if row is None or row.user_id != user.id:
        raise NotFound(f"{label} not found.")
    return row
