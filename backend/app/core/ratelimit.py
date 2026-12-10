from fastapi import Request
from limits import parse
from limits.storage import storage_from_string
from limits.strategies import MovingWindowRateLimiter

from app.core.config import get_settings
from app.core.errors import RateLimited

_limiter = MovingWindowRateLimiter(storage_from_string(get_settings().rate_limit_storage))


def client_ip(request: Request) -> str:
    """The address added by our outermost trusted proxy; anything left of it is caller-supplied."""
    hops = get_settings().trusted_proxy_hops
    forwarded = [p.strip() for p in request.headers.get("x-forwarded-for", "").split(",") if p.strip()]
    if hops and len(forwarded) >= hops:
        return forwarded[-hops]
    return request.client.host if request.client else "unknown"


def check_limit(rule: str, *key: str) -> None:
    if not _limiter.hit(parse(rule), *key):
        raise RateLimited("Too many requests. Wait a minute, then try again.")


def limit_ip(rule: str, scope: str):
    def dependency(request: Request) -> None:
        check_limit(rule, scope, client_ip(request))

    return dependency


def reset_limits() -> None:
    _limiter.storage.reset()
