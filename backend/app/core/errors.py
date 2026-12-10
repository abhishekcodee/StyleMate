"""Errors the API reports on purpose. Each has a stable code the frontend can branch on."""


class AppError(Exception):
    status = 400
    code = "bad_request"

    def __init__(self, message: str, *, code: str | None = None, status: int | None = None, **extra):
        super().__init__(message)
        self.message = message
        self.code = code or self.code
        self.status = status or self.status
        self.extra = extra


class NotFound(AppError):
    status, code = 404, "not_found"


class Unauthorized(AppError):
    status, code = 401, "unauthorized"


class Forbidden(AppError):
    status, code = 403, "forbidden"


class Conflict(AppError):
    status, code = 409, "conflict"


class QuotaExceeded(AppError):
    status, code = 402, "quota_exceeded"


class RateLimited(AppError):
    status, code = 429, "rate_limited"


class IntegrationUnavailable(AppError):
    """A third-party service has no credentials on this server."""

    status, code = 503, "integration_unavailable"


class ProviderError(AppError):
    """A configured third-party service failed."""

    status, code = 502, "provider_error"
