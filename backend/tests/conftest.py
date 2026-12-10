"""Runs against a real PostgreSQL database. Only outside networks (Claude, fal.ai, Razorpay) are faked."""
import io
import os
import tempfile

os.environ.update(
    ENVIRONMENT="test", JWT_SECRET="test-secret-" + "x" * 40, STORAGE_BACKEND=os.environ.get("TEST_STORAGE_BACKEND", "local"),
    LOCAL_STORAGE_DIR=tempfile.mkdtemp(prefix="stylemate-test-"),
    DATABASE_URL=os.environ.get(
        "TEST_DATABASE_URL", "postgresql+psycopg://stylemate:stylemate@localhost:5433/stylemate_test"),
    ANTHROPIC_API_KEY="", ANTHROPIC_USE_PROFILE="false", FAL_KEY="", RAZORPAY_KEY_ID="", RAZORPAY_KEY_SECRET="",
    RAZORPAY_WEBHOOK_SECRET="", SMTP_HOST="", PRODUCT_FEED_URL="", RATE_LIMIT_STORAGE="memory://",
    TRUSTED_PROXY_HOPS="0",
)

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from PIL import Image  # noqa: E402
from sqlalchemy import text  # noqa: E402

from app.core.config import get_settings  # noqa: E402
from app.core.db import SessionLocal, engine  # noqa: E402
from app.core.ratelimit import reset_limits  # noqa: E402
from app.main import app  # noqa: E402
from app.models import AdminUser, Base  # noqa: E402
from app.seed import seed  # noqa: E402

assert engine.url.database.endswith("_test"), "refusing to wipe a database not named *_test"
PASSWORD = "correct-horse-battery"


@pytest.fixture(scope="session", autouse=True)
def schema():
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)


@pytest.fixture(autouse=True)
def clean(schema):
    tables = ", ".join(t.name for t in Base.metadata.sorted_tables)
    with engine.begin() as conn:
        conn.execute(text(f"TRUNCATE {tables} CASCADE"))
    with SessionLocal() as db:
        seed(db)
    reset_limits()


@pytest.fixture
def settings(monkeypatch):
    s = get_settings()
    return lambda **kw: [monkeypatch.setattr(s, k, v) for k, v in kw.items()]


def new_client() -> TestClient:
    return TestClient(app, headers={"X-Requested-With": "stylemate"}, raise_server_exceptions=False)


@pytest.fixture
def anon():
    return new_client()


@pytest.fixture
def member():
    """member("a@example.com", plan="pro", admin=True) -> logged-in client with .user_id"""
    def make(email="asha@example.com", plan=None, admin=False):
        client = new_client()
        res = client.post("/api/auth/register", json={"email": email, "name": "Asha Rao", "password": PASSWORD})
        assert res.status_code == 201, res.text
        client.user_id = res.json()["id"]
        with SessionLocal() as db:
            if admin:
                db.add(AdminUser(user_id=client.user_id))
            if plan:
                from app.services.payments import activate
                import uuid
                activate(db, uuid.UUID(client.user_id), plan, "admin", None)
            db.commit()
        return client
    return make


def jpeg(size=(600, 800), color=(120, 90, 70), **save) -> bytes:
    out = io.BytesIO()
    Image.new("RGB", size, color).save(out, "JPEG", **save)
    return out.getvalue()


def upload(client, data=None):
    res = client.post("/api/photos", files={"file": ("me.jpg", data or jpeg(), "image/jpeg")})
    assert res.status_code == 201, res.text
    return res.json()["id"]


ITEM = {"name": "Navy shirt", "category": "shirts", "garment_type": "shirt", "color_name": "Navy",
        "color_hex": "#1f2a44"}
CHINOS = {"name": "Beige chinos", "category": "trousers", "garment_type": "chinos", "color_name": "Beige",
          "color_hex": "#d8c4a0"}
