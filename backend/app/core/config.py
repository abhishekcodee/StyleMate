from functools import lru_cache
from pathlib import Path

from pydantic import field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND = Path(__file__).resolve().parents[2]  # settings and local files do not depend on the start folder


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=BACKEND / ".env", extra="ignore")

    environment: str = "development"
    database_url: str = "postgresql+psycopg://stylemate:stylemate@localhost:5433/stylemate"
    jwt_secret: str = ""
    session_days: int = 7
    frontend_url: str = "http://localhost:3000"
    trusted_proxy_hops: int = 0
    rate_limit_storage: str = "memory://"
    max_upload_mb: int = 10

    anthropic_api_key: str = ""
    anthropic_use_profile: bool = False
    anthropic_model: str = "claude-opus-5-5"

    fal_key: str = ""
    fal_tryon_model: str = "fal-ai/fashn/tryon/v1.6"
    fal_image_model: str = "fal-ai/flux/dev"

    storage_backend: str = "local"
    local_storage_dir: str = "./var/private"
    cloudinary_cloud_name: str = ""
    cloudinary_api_key: str = ""
    cloudinary_api_secret: str = ""

    razorpay_key_id: str = ""
    razorpay_key_secret: str = ""
    razorpay_webhook_secret: str = ""

    smtp_host: str = ""
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: str = ""
    email_from: str = ""

    product_feed_url: str = ""

    @field_validator("database_url")
    @classmethod
    def use_psycopg3(cls, v: str) -> str:
        # Hosts such as Render hand out postgres:// or postgresql:// URLs.
        for prefix in ("postgres://", "postgresql://"):
            if v.startswith(prefix):
                return "postgresql+psycopg://" + v[len(prefix):]
        return v

    @model_validator(mode="after")
    def check_secrets(self):
        if len(self.jwt_secret) < 32:
            raise ValueError("JWT_SECRET must be set to a random string of at least 32 characters")
        if self.is_production and self.storage_backend == "local":
            raise ValueError("STORAGE_BACKEND=local is for development; use cloudinary in production")
        if self.storage_backend == "cloudinary" and not self.cloudinary_api_secret:
            raise ValueError("STORAGE_BACKEND=cloudinary needs the CLOUDINARY_* variables")
        return self

    @property
    def is_production(self) -> bool:
        return self.environment == "production"

    @property
    def ai_configured(self) -> bool:
        return bool(self.anthropic_api_key) or self.anthropic_use_profile

    @property
    def fal_configured(self) -> bool:
        return bool(self.fal_key)

    @property
    def payments_configured(self) -> bool:
        return bool(self.razorpay_key_id and self.razorpay_key_secret)

    @property
    def email_configured(self) -> bool:
        return bool(self.smtp_host and self.email_from)


@lru_cache
def get_settings() -> Settings:
    return Settings()
