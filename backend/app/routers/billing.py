import json
from datetime import UTC, datetime

from fastapi import APIRouter, Request
from fastapi.concurrency import run_in_threadpool
from sqlalchemy import select

from app.core.config import get_settings
from app.core.deps import CurrentUser, Db
from app.core.errors import AppError, NotFound
from app.core.ratelimit import check_limit
from app.models import Payment, Plan
from app.schemas.api import CheckoutIn, Ok, VerifyIn
from app.services import payments
from app.services.notify import notify
from app.services.quota import current_plan, current_subscription, usage_summary

router = APIRouter(prefix="/billing", tags=["Subscription"])


@router.get("")
def overview(user: CurrentUser, db: Db):
    plan, sub = current_plan(db, user.id), current_subscription(db, user.id)
    rows = db.scalars(
        select(Payment).where(Payment.user_id == user.id, Payment.status == "paid").order_by(Payment.created_at.desc())
    )
    return {
        "plan": plan.code, "ends_at": sub.ends_at if sub else None, "source": sub.source if sub else None,
        "usage": usage_summary(db, user.id, plan), "payments_configured": get_settings().payments_configured,
        "payments": [{"id": p.id, "plan": p.plan_code, "amount_inr": p.amount_paise / 100,
                      "payment_id": p.provider_payment_id, "paid_at": p.verified_at} for p in rows],
    }


@router.post("/checkout", status_code=201)
def checkout(body: CheckoutIn, user: CurrentUser, db: Db):
    check_limit("10/hour", "checkout", str(user.id))
    plan = db.get_one(Plan, body.plan)
    if plan.price_inr < 1:
        raise AppError("This plan has no price set. Contact support.", status=409)
    amount = plan.price_inr * 100
    order_id = payments.create_order(amount, f"{plan.code}-{datetime.now(UTC):%y%m%d%H%M%S}-{str(user.id)[:8]}")
    db.add(Payment(user_id=user.id, plan_code=plan.code, provider_order_id=order_id, amount_paise=amount,
                   status="created"))
    db.commit()
    return {"key_id": get_settings().razorpay_key_id, "order_id": order_id, "amount": amount, "currency": "INR",
            "plan_name": plan.name}


@router.post("/verify")
def verify(body: VerifyIn, user: CurrentUser, db: Db):
    """Called when the checkout window closes. `active` is true only once Razorpay confirms the capture."""
    payment = db.scalar(
        select(Payment).where(Payment.provider_order_id == body.order_id, Payment.user_id == user.id)
    )
    if not payment:
        raise NotFound("Order not found.")
    if not payments.checkout_signature_ok(body.order_id, body.payment_id, body.signature):
        raise AppError("This payment could not be verified, so your plan has not changed.", code="bad_signature")
    return {"active": payments.confirm(db, payments.fetch_payment(body.payment_id))}


@router.post("/webhook", include_in_schema=False)
async def webhook(request: Request, db: Db) -> Ok:
    body = await request.body()
    if not payments.webhook_signature_ok(body, request.headers.get("x-razorpay-signature", "")):
        raise AppError("Invalid signature.", code="bad_signature")
    event = json.loads(body)
    if event.get("event") == "payment.captured":
        await run_in_threadpool(payments.confirm, db, event["payload"]["payment"]["entity"])
    return Ok()


@router.post("/cancel")
def cancel(user: CurrentUser, db: Db) -> Ok:
    """Returns to Free now. Plans never renew by themselves, so this is only for leaving early."""
    sub = current_subscription(db, user.id)
    if sub:
        sub.status, sub.ends_at = "cancelled", datetime.now(UTC)
        notify(db, user.id, "You are now on Free", "Your wardrobe, looks and colors are all still here.", "/app/plan")
        db.commit()
    return Ok()
