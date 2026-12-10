"""Razorpay. A plan starts only after Razorpay itself confirms a captured payment for the right amount."""
import hashlib
import hmac
import logging
import uuid
from datetime import UTC, datetime, timedelta

import httpx
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.errors import IntegrationUnavailable, ProviderError
from app.models import Payment, Subscription
from app.services.notify import notify

log = logging.getLogger(__name__)
API = "https://api.razorpay.com/v1"
PERIOD = timedelta(days=30)


def _call(method: str, path: str, **kw) -> dict:
    s = get_settings()
    if not s.payments_configured:
        raise IntegrationUnavailable(
            "Payments are not connected on this server yet, so paid plans can't be bought here.", service="razorpay"
        )
    try:
        res = httpx.request(method, API + path, auth=(s.razorpay_key_id, s.razorpay_key_secret), timeout=30, **kw)
    except httpx.HTTPError as exc:
        raise ProviderError("The payment service could not be reached. Try again.") from exc
    if res.status_code >= 400:
        log.error("Razorpay %s %s returned %s: %s", method, path, res.status_code, res.text[:300])
        raise ProviderError("The payment service returned an error. You have not been charged by us; try again.")
    return res.json()


def create_order(amount_paise: int, receipt: str) -> str:
    return _call("POST", "/orders", json={"amount": amount_paise, "currency": "INR", "receipt": receipt})["id"]


def fetch_payment(payment_id: str) -> dict:
    return _call("GET", f"/payments/{payment_id}")


def _sign(message: bytes, secret: str) -> str:
    return hmac.new(secret.encode(), message, hashlib.sha256).hexdigest()


def checkout_signature_ok(order_id: str, payment_id: str, signature: str) -> bool:
    expected = _sign(f"{order_id}|{payment_id}".encode(), get_settings().razorpay_key_secret)
    return hmac.compare_digest(expected.encode(), signature.encode())


def webhook_signature_ok(body: bytes, signature: str) -> bool:
    secret = get_settings().razorpay_webhook_secret
    return bool(secret) and hmac.compare_digest(_sign(body, secret).encode(), signature.encode())


def confirm(db: Session, remote: dict) -> bool:
    """Applies a payment object from Razorpay. Safe to call twice: browser callback and webhook both land here."""
    payment = db.scalar(
        select(Payment).where(Payment.provider_order_id == remote.get("order_id")).with_for_update()
    )
    if payment is None:
        return False
    if payment.status == "paid":
        db.rollback()
        return True
    if (
        remote.get("status") != "captured"
        or remote.get("amount") != payment.amount_paise
        or remote.get("currency") != payment.currency
    ):
        db.rollback()
        return False
    payment.status = "paid"
    payment.provider_payment_id = remote["id"]
    payment.verified_at = datetime.now(UTC)
    if payment.user_id:
        payment.subscription_id = activate(db, payment.user_id, payment.plan_code, "payment", PERIOD).id
    db.commit()
    return True


def activate(
    db: Session, user_id: uuid.UUID, plan_code: str, source: str, period: timedelta | None
) -> Subscription:
    """Starts a plan now. Buying the same plan again adds its period to the time left."""
    now = datetime.now(UTC)
    current = db.scalar(
        select(Subscription).where(Subscription.user_id == user_id, Subscription.status == "active").with_for_update()
    )
    start = now
    if current and current.plan_code == plan_code and current.ends_at and current.ends_at > now:
        start = current.ends_at
    db.execute(
        update(Subscription).where(Subscription.user_id == user_id, Subscription.status == "active")
        .values(status="replaced")
    )
    sub = Subscription(
        user_id=user_id, plan_code=plan_code, status="active", source=source, starts_at=now,
        ends_at=start + period if period else None,
    )
    db.add(sub)
    db.flush()
    until = f" until {sub.ends_at:%d %B %Y}" if sub.ends_at else ""
    notify(db, user_id, "Your plan has changed", f"You are now on {plan_code.title()}{until}.", "/app/plan")
    return sub
