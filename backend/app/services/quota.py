"""Plan limits and usage metering."""
import time
import uuid
from contextlib import contextmanager
from datetime import UTC, datetime, timedelta

from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.core.errors import QuotaExceeded
from app.models import Plan, Subscription, UsageLog, User

LABELS = {
    "analysis": "color analyses",
    "outfits": "outfit requests",
    "chat": "assistant messages",
    "wardrobe_ai": "wardrobe suggestions",
    "tryon": "virtual try-ons",
    "visual": "outfit visuals",
    "report": "style reports",
}


def month_start() -> datetime:
    return datetime.now(UTC).replace(day=1, hour=0, minute=0, second=0, microsecond=0)


def current_subscription(db: Session, user_id: uuid.UUID) -> Subscription | None:
    sub = db.scalar(select(Subscription).where(Subscription.user_id == user_id, Subscription.status == "active"))
    if sub and sub.ends_at and sub.ends_at <= datetime.now(UTC):
        sub.status = "expired"
        db.commit()
        return None
    return sub


def current_plan(db: Session, user_id: uuid.UUID) -> Plan:
    sub = current_subscription(db, user_id)
    return sub.plan if sub else db.get_one(Plan, "free")


def _count(db: Session, user_id: uuid.UUID, kind: str) -> int:
    # A pending row older than 30 minutes belongs to a request that died; stop counting it.
    stale = datetime.now(UTC) - timedelta(minutes=30)
    return db.scalar(
        select(func.count()).select_from(UsageLog).where(
            UsageLog.user_id == user_id, UsageLog.kind == kind, UsageLog.created_at >= month_start(),
            (UsageLog.status == "success") | ((UsageLog.status == "pending") & (UsageLog.created_at > stale)),
        )
    ) or 0


def usage_summary(db: Session, user_id: uuid.UUID, plan: Plan) -> dict:
    return {
        kind: {"label": label, "used": _count(db, user_id, kind), "limit": plan.limits.get(kind, 0)}
        for kind, label in LABELS.items()
    }


def reserve(db: Session, user: User, kind: str, provider: str, model: str) -> tuple[UsageLog, Plan]:
    """Claims one unit up front. The row lock stops parallel requests from sharing the last unit."""
    plan = current_plan(db, user.id)
    db.execute(select(User.id).where(User.id == user.id).with_for_update())
    limit = plan.limits.get(kind, 0)
    if _count(db, user.id, kind) >= limit:
        db.rollback()
        label = LABELS[kind]
        message = (
            f"The {plan.name} plan does not include {label}."
            if limit == 0
            else f"You have used all {limit} {label} in your {plan.name} plan this month."
        )
        raise QuotaExceeded(message, kind=kind, plan=plan.code)
    row = UsageLog(user_id=user.id, kind=kind, status="pending", provider=provider, model=model)
    db.add(row)
    db.commit()  # also returns the connection to the pool while the provider works
    return row, plan


def settle(db: Session, usage_id: uuid.UUID | None, status: str, **fields) -> None:
    if usage_id:
        db.execute(update(UsageLog).where(UsageLog.id == usage_id).values(status=status, **fields))
        db.commit()


@contextmanager
def metered(db: Session, user: User, kind: str, provider: str, model: str):
    """Reserve, run, settle. An exception marks the unit failed, which gives it back."""
    row, plan = reserve(db, user, kind, provider, model)
    usage_id = row.id
    started = time.monotonic()
    meter = {"plan": plan, "usage": {}}
    try:
        yield meter
    except BaseException:
        db.rollback()
        settle(db, usage_id, "failed", latency_ms=int((time.monotonic() - started) * 1000), **meter["usage"])
        raise
    settle(db, usage_id, "success", latency_ms=int((time.monotonic() - started) * 1000), **meter["usage"])


def activity(db: Session, user_id: uuid.UUID, kind: str) -> None:
    """Unmetered actions, shown in Recent activity."""
    db.add(UsageLog(user_id=user_id, kind=kind, status="success"))
