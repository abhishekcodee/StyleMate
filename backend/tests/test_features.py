import io
from datetime import UTC, datetime, timedelta

from PIL import Image
from sqlalchemy import func, select, update

from app.core.db import SessionLocal
from app.models import StoredImage, UploadedPhoto
from app.services import storage
from app.services.retention import purge_expired
from tests.conftest import CHINOS, ITEM, jpeg, upload


def test_upload_strips_metadata_and_checks_content(member):
    c = member()
    exif = Image.Exif()
    exif[0x010F] = "SecretCamera"
    photo = upload(c, jpeg(exif=exif))
    stored = c.get(f"/api/photos/{photo}/image")
    assert b"SecretCamera" not in stored.content and "no-store" in stored.headers["cache-control"]
    assert not Image.open(io.BytesIO(stored.content)).getexif()
    for bad in (b"<svg onload=alert(1)>", b"", b"%PDF-1.7 not an image"):
        res = c.post("/api/photos", files={"file": ("x.jpg", bad, "image/jpeg")})
        assert res.json()["error"]["code"] == "invalid_image"
    small = c.post("/api/photos", files={"file": ("x.jpg", jpeg((50, 50)), "image/jpeg")})
    assert small.json()["error"]["code"] == "image_too_small"
    big = c.post("/api/photos", files={"file": ("x.jpg", b"0" * (12 * 1024 * 1024), "image/jpeg")})
    assert big.status_code == 413


def test_retention_removes_expired_photos(member):
    c = member()
    old, kept = upload(c), upload(c)
    with SessionLocal() as db:
        db.execute(update(UploadedPhoto).where(UploadedPhoto.id == old)
                   .values(expires_at=datetime.now(UTC) - timedelta(days=1)))
        db.commit()
        assert purge_expired(db) == 1
    assert [p["id"] for p in c.get("/api/photos").json()] == [kept]


def test_wardrobe_crud_search_and_limit(member, settings):
    c = member()
    item = c.post("/api/wardrobe", json=ITEM).json()
    c.post("/api/wardrobe", json=CHINOS)
    assert [i["name"] for i in c.get("/api/wardrobe?q=nav").json()] == ["Navy shirt"]
    assert c.get("/api/wardrobe?q=%25").json() == []  # wildcard is literal
    assert len(c.get("/api/wardrobe?category=trousers").json()) == 1
    edited = c.put(f"/api/wardrobe/{item['id']}", json={**ITEM, "name": "Navy Oxford"}).json()
    assert edited["name"] == "Navy Oxford"
    assert c.post("/api/wardrobe", json={**ITEM, "color_hex": "navy"}).status_code == 422
    for _ in range(23):
        assert c.post("/api/wardrobe", json=ITEM).status_code == 201
    assert c.post("/api/wardrobe", json=ITEM).json()["error"]["code"] == "quota_exceeded"
    assert c.delete(f"/api/wardrobe/{item['id']}").status_code == 200


def test_color_match_is_labelled_as_rules_and_can_be_saved(member):
    c = member()
    assert c.post("/api/outfits/match-wardrobe", json={}).status_code == 422
    c.post("/api/wardrobe", json=ITEM)
    c.post("/api/wardrobe", json=CHINOS)
    rec = c.post("/api/outfits/match-wardrobe", json={"occasion": "Office Wear"}).json()
    assert rec["source"] == "wardrobe_rules"
    outfit = rec["outfits"][0]
    assert {p["name"] for p in outfit["details"]["pieces"]} == {"Navy shirt", "Beige chinos"}
    assert c.put(f"/api/outfits/{outfit['id']}/save", json={"note": "Monday"}).status_code == 200
    saved = c.get("/api/outfits/saved").json()
    assert saved[0]["note"] == "Monday" and saved[0]["outfit"]["saved"]
    assert c.delete(f"/api/outfits/recommendations/{rec['id']}").status_code == 409
    c.delete(f"/api/outfits/{outfit['id']}/save")
    assert c.delete(f"/api/outfits/recommendations/{rec['id']}").status_code == 200


def test_palettes(member):
    c = member()
    assert len(c.get("/api/colors/guide").json()) == 5
    body = {"name": "Mine", "colors": [{"name": "Rust", "hex": "#A8482A"}], "source": "guide"}
    palette = c.post("/api/colors/palettes", json=body).json()
    assert palette["colors"] == [{"name": "Rust", "hex": "#a8482a"}]
    assert c.delete(f"/api/colors/palettes/{palette['id']}").status_code == 200


def test_unconfigured_services_say_so_and_never_invent(member):
    c = member(plan="premium")
    photo = upload(c)
    calls = [
        c.post(f"/api/photos/{photo}/analyse", json={"consent": True}),
        c.post("/api/outfits/generate", json={"occasion": "Office Wear"}),
        c.post("/api/chat", json={"message": "What suits me?"}), c.post("/api/reports"),
        c.post("/api/tryons", data={"photo_id": photo, "category": "shirt", "consent": "true",
                                    "description": "white shirt"}),
        c.post("/api/billing/checkout", json={"plan": "pro"}),
    ]
    assert {(r.status_code, r.json()["error"]["code"]) for r in calls} == {(503, "integration_unavailable")}
    assert c.get("/api/analyses").json() == c.get("/api/outfits").json() == c.get("/api/tryons").json() == []
    assert all(u["used"] == 0 for u in c.get("/api/me").json()["usage"].values())


def test_shop_is_gated_and_shows_only_real_rows(member):
    assert member("free@example.com").get("/api/products").status_code == 402
    admin = member("admin@example.com", plan="pro", admin=True)
    assert admin.get("/api/products").json() == {"items": [], "catalogue_empty": True}
    csv = ("external_id,name,brand,category,price,sizes,color_name,image_url,product_url\n"
           "1,Linen shirt,Acme,shirts,899,s|M,White,https://img.example.com/1.jpg,https://shop.example.com/1\n"
           "2,Bad link,Acme,shirts,899,M,White,https://img.example.com/1.jpg,javascript:alert(1)\n"
           "3,No price,Acme,shirts,,M,White,https://img.example.com/1.jpg,https://shop.example.com/3\n")
    res = admin.post("/api/admin/products/import", files={"file": ("feed.csv", csv.encode(), "text/csv")}).json()
    assert (res["added"], res["skipped"]) == (1, 2)
    again = admin.post("/api/admin/products/import", files={"file": ("feed.csv", csv.encode(), "text/csv")}).json()
    assert (again["added"], again["updated"]) == (0, 1)
    items = admin.get("/api/products?max_price=1000&size=s&brand=acme").json()["items"]
    assert [i["name"] for i in items] == ["Linen shirt"]
    assert admin.get("/api/products?min_price=1000").json() == {"items": [], "catalogue_empty": False}


def test_admin_is_hidden_from_members(member, anon):
    from app.main import app
    c = member()
    paths = [(p, m) for p, ops in app.openapi()["paths"].items() if p.startswith("/api/admin") for m in ops]
    assert len(paths) > 20
    for path, method in paths:
        url = path.replace("{user_id}", c.user_id)
        assert c.request(method, url).status_code == 404, (method, path)
        assert anon.request(method, url).status_code == 401, (method, path)


def test_admin_manages_users_plans_and_content(member, anon):
    admin, c = member("admin@example.com", admin=True), member("user@example.com")
    assert admin.get("/api/admin/overview").json()["users"] == 2
    for path in ("usage", "payments", "errors", "system", "categories", "testimonials", "products"):
        assert admin.get(f"/api/admin/{path}").status_code == 200, path
    admin.patch(f"/api/admin/users/{c.user_id}", json={"plan": "premium", "plan_days": 30})
    assert c.get("/api/me").json()["plan"]["code"] == "premium"
    assert admin.patch(f"/api/admin/users/{admin.user_id}", json={"is_admin": False}).status_code == 409
    c.put("/api/me/testimonial", json={"display_name": "Asha", "quote": "It sorted out my office wardrobe."})
    assert anon.get("/api/site").json()["testimonials"] == []
    review = admin.get("/api/admin/testimonials").json()[0]
    admin.post(f"/api/admin/testimonials/{review['id']}/approve")
    assert len(anon.get("/api/site").json()["testimonials"]) == 1
    admin.put("/api/admin/system", json={"registrations_open": False, "ai_enabled": True, "notice": "Hi"})
    blocked = anon.post("/api/auth/register", json={"email": "x@example.com", "name": "X", "password": "1234567890"})
    assert blocked.status_code == 403 and anon.get("/api/site").json()["notice"] == "Hi"
    admin.patch(f"/api/admin/users/{c.user_id}", json={"is_active": False})
    assert c.get("/api/me").status_code == 401


def test_images_can_live_in_the_database(member, monkeypatch):
    monkeypatch.setattr(storage, "_storage", storage.DatabaseStorage())
    owner, other = member(), member("ravi@example.com")
    photo = upload(owner)
    with SessionLocal() as db:
        assert db.scalar(select(func.count()).select_from(StoredImage)) == 1
    assert owner.get(f"/api/photos/{photo}/image").content[:2] == b"\xff\xd8"
    assert other.get(f"/api/photos/{photo}/image").status_code == 404
    assert owner.delete(f"/api/photos/{photo}").status_code == 200
    with SessionLocal() as db:
        assert db.scalar(select(func.count()).select_from(StoredImage)) == 0
