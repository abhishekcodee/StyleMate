import re

import pytest
from sqlalchemy import select

from app.core.db import SessionLocal
from app.core.errors import NotFound
from app.models import UploadedPhoto
from app.services.storage import get_storage
from tests.conftest import ITEM, PASSWORD, jpeg, new_client, upload


def test_register_login_logout_revokes_token(member, anon):
    c = member()
    token = c.cookies["stylemate_session"]
    assert c.get("/api/me").json()["plan"]["code"] == "free"
    assert c.post("/api/auth/logout").status_code == 200
    stale = anon.get("/api/me", headers={"Authorization": f"Bearer {token}"})
    assert stale.status_code == 401
    assert anon.post("/api/auth/login", json={"email": "ASHA@example.com", "password": PASSWORD}).status_code == 200
    assert "password" not in anon.get("/api/me").text


def test_session_cookie_is_http_only(anon):
    res = anon.post("/api/auth/register", json={"email": "a@example.com", "name": "A", "password": PASSWORD})
    assert "HttpOnly" in res.headers["set-cookie"] and "SameSite=lax" in res.headers["set-cookie"]


def test_bad_credentials_look_identical(member, anon):
    member()
    a = anon.post("/api/auth/login", json={"email": "asha@example.com", "password": "wrong-password"})
    b = anon.post("/api/auth/login", json={"email": "nobody@example.com", "password": "wrong-password"})
    assert a.status_code == b.status_code == 401 and a.json() == b.json()


def test_login_is_rate_limited_per_account(member, anon):
    member()
    codes = [anon.post("/api/auth/login", json={"email": "asha@example.com", "password": "nope"}).status_code
             for _ in range(11)]
    assert codes[-1] == 429


def test_cookie_writes_need_the_app_header(member):
    c = member()
    del c.headers["X-Requested-With"]
    assert c.patch("/api/me", json={"name": "Mallory"}).status_code == 403


def test_password_reset(member, anon, caplog):
    c = member()
    assert anon.post("/api/auth/forgot-password", json={"email": "asha@example.com"}).json() == {"ok": True}
    assert anon.post("/api/auth/forgot-password", json={"email": "nobody@example.com"}).json() == {"ok": True}
    links = re.findall(r"#token=([\w-]+)", caplog.text)
    assert len(links) == 1
    body = {"token": links[0], "password": "a-brand-new-password"}
    assert anon.post("/api/auth/reset-password", json=body).status_code == 200
    assert anon.post("/api/auth/reset-password", json=body).json()["error"]["code"] == "bad_token"
    assert c.get("/api/me").status_code == 401  # every device signed out
    login = {"email": "asha@example.com", "password": "a-brand-new-password"}
    assert anon.post("/api/auth/login", json=login).status_code == 200


def test_profile_partial_update_and_clear(member):
    c = member()
    me = c.patch("/api/me", json={"height_cm": 172, "styles": ["Minimal"], "measurements": {"waist": 80},
                                  "onboarded": True}).json()
    assert me["onboarded"] and me["profile"]["height_cm"] == 172 and me["completion"] == 25
    me = c.patch("/api/me", json={"height_cm": None, "styles": None}).json()
    assert me["profile"]["height_cm"] is None and me["profile"]["styles"] == []
    assert me["profile"]["measurements"] == {"waist": 80}
    assert c.patch("/api/me", json={"height_cm": 900}).status_code == 422


def test_members_cannot_reach_each_other(member):
    a, b = member("a@example.com"), member("b@example.com")
    photo = upload(a)
    item = a.post("/api/wardrobe", json=ITEM).json()["id"]
    a.put(f"/api/wardrobe/{item}/image", files={"file": ("s.jpg", jpeg(), "image/jpeg")})
    for method, path in [("GET", f"/photos/{photo}/image"), ("DELETE", f"/photos/{photo}"),
                         ("GET", f"/wardrobe/{item}/image"), ("DELETE", f"/wardrobe/{item}")]:
        assert b.request(method, "/api" + path).status_code == 404
        assert new_client().request(method, "/api" + path).status_code == 401
    assert b.get("/api/photos").json() == [] and b.get("/api/wardrobe").json() == []
    assert a.get(f"/api/photos/{photo}/image").status_code == 200


def test_delete_account_removes_files_and_rows(member, anon):
    c = member()
    upload(c)
    with SessionLocal() as db:
        key = db.scalar(select(UploadedPhoto.storage_key))
    assert get_storage().get(key)
    assert c.request("DELETE", "/api/me", json={"password": "wrong"}).status_code == 400
    assert get_storage().get(key)
    assert c.request("DELETE", "/api/me", json={"password": PASSWORD}).status_code == 200
    with pytest.raises(NotFound):
        get_storage().get(key)
    assert anon.post("/api/auth/login", json={"email": "asha@example.com", "password": PASSWORD}).status_code == 401


def test_export_contains_member_data(member):
    c = member()
    c.post("/api/wardrobe", json=ITEM)
    upload(c)
    data = c.get("/api/me/export").json()
    assert data["wardrobe"][0]["name"] == "Navy shirt" and len(data["photos"]) == 1
