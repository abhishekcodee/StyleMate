from datetime import UTC, datetime, timedelta
from typing import Annotated

from fastapi import APIRouter, BackgroundTasks, Depends, Response
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.deps import CurrentSession, CurrentUser, Db, system_settings
from app.core.errors import AppError, Conflict, Forbidden, IntegrationUnavailable, Unauthorized
from app.core.ratelimit import check_limit, limit_ip
from app.core.security import COOKIE_NAME, create_token, hash_password, hash_token, new_reset_token, verify_password
from app.models import AuthSession, PasswordResetToken, User, UserPreferences, UserProfile
from app.routers.profile import me_payload
from app.schemas.api import ChangePasswordIn, LoginIn, LowerEmail, Ok, RegisterIn, ResetIn
from app.services.notify import notify, send_reset_email

router = APIRouter(prefix="/auth", tags=["Authentication"])


def _start_session(db: Session, user: User) -> str:
    session = AuthSession(
        user_id=user.id, expires_at=datetime.now(UTC) + timedelta(days=get_settings().session_days)
    )
    db.add(session)
    db.commit()
    return create_token(user.id, session.id)


def _set_cookie(response: Response, token: str) -> None:
    s = get_settings()
    response.set_cookie(
        COOKIE_NAME, token, max_age=s.session_days * 86400, httponly=True, secure=s.is_production,
        samesite="lax", path="/",
    )


def _authenticate(db: Session, email: str, password: str) -> User:
    check_limit("10/15minutes", "login", email)
    user = db.scalar(select(User).where(User.email == email))
    if not verify_password(password, user.password_hash if user else None):
        raise Unauthorized("That email and password don't match.", code="bad_credentials")
    if not user.is_active:
        raise Forbidden("This account has been deactivated. Contact support.")
    return user


@router.post("/register", status_code=201, dependencies=[Depends(limit_ip("20/hour", "register"))])
def register(body: RegisterIn, response: Response, db: Db):
    if not system_settings(db)["registrations_open"]:
        raise Forbidden("New accounts are closed at the moment.", code="registrations_closed")
    user = User(email=body.email, name=body.name, password_hash=hash_password(body.password),
                profile=UserProfile(measurements={}),
                preferences=UserPreferences(styles=[], favorite_colors=[], occasions=[]))
    db.add(user)
    try:
        db.flush()
    except IntegrityError:
        raise Conflict("An account with this email already exists. Log in instead.", code="email_taken") from None
    notify(db, user.id, "Welcome to STYLEMATE AI", "Add a photo in daylight to find your colors.", "/app/photo")
    _set_cookie(response, _start_session(db, user))
    return me_payload(db, user)


@router.post("/login", dependencies=[Depends(limit_ip("60/15minutes", "login-ip"))])
def login(body: LoginIn, response: Response, db: Db):
    user = _authenticate(db, body.email, body.password)
    _set_cookie(response, _start_session(db, user))
    return me_payload(db, user)


@router.post("/token", dependencies=[Depends(limit_ip("60/15minutes", "login-ip"))])
def token(form: Annotated[OAuth2PasswordRequestForm, Depends()], db: Db):
    """Bearer token for API clients. The website uses an HttpOnly cookie instead."""
    user = _authenticate(db, form.username.lower(), form.password)
    return {"access_token": _start_session(db, user), "token_type": "bearer"}


@router.post("/logout")
def logout(session: CurrentSession, response: Response, db: Db) -> Ok:
    db.delete(session)
    db.commit()
    response.delete_cookie(COOKIE_NAME, path="/")
    return Ok()


@router.post("/forgot-password", dependencies=[Depends(limit_ip("10/hour", "forgot"))])
def forgot_password(body: LowerEmail, tasks: BackgroundTasks, db: Db) -> Ok:
    s = get_settings()
    if s.is_production and not s.email_configured:
        raise IntegrationUnavailable("Password reset emails are not set up on this server yet.", service="email")
    check_limit("3/hour", "forgot-email", body.email)
    user = db.scalar(select(User).where(User.email == body.email, User.is_active))
    if user:
        raw, hashed = new_reset_token()
        db.add(PasswordResetToken(
            user_id=user.id, token_hash=hashed, expires_at=datetime.now(UTC) + timedelta(minutes=30)
        ))
        db.commit()
        # The token sits in the fragment, so it never reaches server or proxy logs.
        tasks.add_task(send_reset_email, user.email, f"{s.frontend_url}/reset-password#token={raw}")
    return Ok()  # same answer whether or not the account exists


@router.post("/reset-password", dependencies=[Depends(limit_ip("20/hour", "reset"))])
def reset_password(body: ResetIn, db: Db) -> Ok:
    now = datetime.now(UTC)
    row = db.scalar(
        select(PasswordResetToken).where(PasswordResetToken.token_hash == hash_token(body.token)).with_for_update()
    )
    if not row or row.used_at or row.expires_at <= now:
        raise AppError("This reset link has expired or was already used. Request a new one.", code="bad_token")
    _change_password(db, db.get_one(User, row.user_id), body.password)
    row.used_at = now
    db.commit()
    return Ok()


@router.post("/change-password")
def change_password(body: ChangePasswordIn, user: CurrentUser, session: CurrentSession, db: Db) -> Ok:
    check_limit("10/hour", "change-password", str(user.id))
    if not verify_password(body.current_password, user.password_hash):
        raise AppError("Your current password is not right.", code="bad_password")
    _change_password(db, user, body.new_password, keep=session)
    db.commit()
    return Ok()


def _change_password(db: Session, user: User, password: str, keep: AuthSession | None = None) -> None:
    """Also signs out every other device."""
    user.password_hash = hash_password(password)
    stmt = delete(AuthSession).where(AuthSession.user_id == user.id)
    db.execute(stmt.where(AuthSession.id != keep.id) if keep else stmt)
    notify(db, user.id, "Your password was changed", "Other devices have been signed out.", "/app/settings")
