"""My Wardrobe: persistence, deletion, analysis, outfit combinations and photo matching."""
from tests.conftest import PASSWORD, jpeg, new_client
from tests.test_providers import SW, claude  # noqa: F401 - fixture

WARDROBE = [
    ("Black Shirt", "shirts", "shirt", "Black", "#151515"),
    ("White Shirt", "shirts", "shirt", "White", "#f7f7f3"),
    ("Navy Blue Shirt", "shirts", "shirt", "Navy", "#1f2d4d"),
    ("Beige Trousers", "trousers", "chinos", "Beige", "#d8c4a0"),
    ("Black Jeans", "jeans", "jeans", "Black", "#1b1b1c"),
    ("Blue Jeans", "jeans", "jeans", "Blue", "#3f6fb0"),
    ("White Sneakers", "sneakers", "sneakers", "White", "#f8f8f5"),
    ("Black Formal Shoes", "shoes", "formal_shoes", "Black", "#111111"),
    ("Brown Belt", "belts", "belt", "Brown", "#6b4228"),
    ("Black Watch", "watches", "watch", "Black", "#1b1b1c"),
    ("Silver Watch", "watches", "watch", "Grey", "#b9bcc0"),
]


def fill(c, rows=WARDROBE) -> dict[str, str]:
    ids = {}
    for name, cat, gtype, cname, hx in rows:
        res = c.post("/api/wardrobe", json={"name": name, "category": cat, "garment_type": gtype,
                                            "color_name": cname, "color_hex": hx})
        assert res.status_code == 201, res.text
        ids[name] = res.json()["id"]
    return ids


def owned_ids(outfit) -> list[str]:
    return [p["wardrobe_item_id"] for p in outfit["details"]["pieces"]]


def test_all_15_categories_and_extra_colors(member):
    c = member(plan="pro")
    cats = ["shirts", "tshirts", "jeans", "trousers", "formal_pants", "jackets", "hoodies", "kurtas", "shoes",
            "sneakers", "watches", "belts", "sunglasses", "accessories", "other"]
    for cat in cats:
        res = c.post("/api/wardrobe", json={"name": f"Item {cat}", "category": cat, "garment_type": "other"})
        assert res.status_code == 201, res.text
    assert c.post("/api/wardrobe", json={"name": "x", "category": "socks", "garment_type": "other"}).status_code == 422
    striped = c.post("/api/wardrobe", json={
        "name": "Striped tee", "category": "tshirts", "garment_type": "tshirt", "color_name": "White",
        "color_hex": "#f8f8f5", "other_colors": [{"name": "Red", "hex": "#b3202c"}]}).json()
    assert striped["families"] == ["Red", "White"] and striped["color_family"] == "White" and striped["other_colors"][0]["name"] == "Red"
    assert [i["name"] for i in c.get("/api/wardrobe?color=red").json()] == ["Striped tee"]
    assert len(c.get("/api/wardrobe").json()) == 16


def test_wardrobe_persists_across_logout_and_devices(member):
    c = member()
    ids = fill(c, WARDROBE[:3])
    img = c.put(f"/api/wardrobe/{ids['Black Shirt']}/image", files={"file": ("s.jpg", jpeg(), "image/jpeg")})
    assert img.json()["has_image"]
    assert c.post("/api/auth/logout").status_code == 200
    assert c.get("/api/wardrobe").status_code == 401

    phone = new_client()  # a different device logs in to the same account
    assert phone.post("/api/auth/login", json={"email": "asha@example.com", "password": PASSWORD}).status_code == 200
    items = phone.get("/api/wardrobe?sort=oldest").json()
    assert [i["name"] for i in items] == ["Black Shirt", "White Shirt", "Navy Blue Shirt"]  # none replaced
    assert phone.get(f"/api/wardrobe/{ids['Black Shirt']}/image").content[:2] == b"\xff\xd8"
    assert phone.get("/api/wardrobe?sort=name").json()[0]["name"] == "Black Shirt"
    assert phone.get("/api/wardrobe").json()[0]["name"] == "Navy Blue Shirt"  # newest first by default


def test_delete_removes_only_that_item_and_marks_looks(member):
    c = member()
    ids = fill(c)
    rec = c.post("/api/wardrobe/outfits", json={"count": 6}).json()
    used = next(o for o in rec["outfits"] if ids["White Sneakers"] in owned_ids(o))
    c.put(f"/api/outfits/{used['id']}/save", json={})

    assert c.delete(f"/api/wardrobe/{ids['White Sneakers']}").status_code == 200
    left = {i["name"] for i in c.get("/api/wardrobe").json()}
    assert left == {r[0] for r in WARDROBE} - {"White Sneakers"}
    saved = c.get("/api/outfits/saved").json()[0]["outfit"]  # the saved look stays, honestly labelled
    gone = [p for p in saved["details"]["pieces"] if p.get("removed")]
    assert len(gone) == 1 and gone[0]["wardrobe_item_id"] is None
    for _ in range(3):  # and no new look ever uses it again
        fresh = c.post("/api/wardrobe/outfits", json={"count": 6}).json()
        assert all(ids["White Sneakers"] not in owned_ids(o) for o in fresh["outfits"])


def test_analysis_counts_the_real_wardrobe(member):
    c = member()
    assert c.post("/api/wardrobe/analysis", json={}).json()["error"]["code"] == "wardrobe_too_small"
    assert c.get("/api/wardrobe/analysis").json() is None
    fill(c)
    a = c.post("/api/wardrobe/analysis", json={}).json()
    inv = a["inventory"]
    assert a["source"] == "rules" and a["item_count"] == 11 and not a["stale"]
    assert {g: len(v) for g, v in inv["groups"].items()} == {"top": 3, "bottom": 3, "footwear": 2, "watch": 2,
                                                            "belt": 1}
    assert inv["combinations"]["possible"] == 3 * 3 * 2
    assert {x["family"] for x in inv["colors"]} >= {"Black", "White", "Navy", "Beige", "Blue", "Brown"}
    gap_names = [g["name"] for g in inv["gaps"]]
    assert "A black leather belt" in gap_names  # only a brown belt, but black formal shoes
    assert not any("watch" in g.lower() or "sneakers" in g.lower() for g in gap_names)  # owned, so never suggested
    c.post("/api/wardrobe", json={"name": "Grey Hoodie", "category": "hoodies", "garment_type": "hoodie",
                                  "color_hex": "#8d8f92"})
    assert c.get("/api/wardrobe/analysis").json()["stale"]


def test_combinations_use_only_owned_items_and_explain_the_score(member):
    c = member()
    assert c.post("/api/wardrobe/outfits", json={}).json()["error"]["code"] == "wardrobe_too_small"
    ids = fill(c)
    rec = c.post("/api/wardrobe/outfits", json={"count": 4}).json()
    assert rec["source"] == "closet_rules" and len(rec["outfits"]) == 4
    keys = set()
    for o in rec["outfits"]:
        d = o["details"]
        assert set(owned_ids(o)) <= set(ids.values())
        slots = {p["slot"] for p in d["pieces"]}
        assert {"top", "bottom", "footwear"} <= slots
        assert sum(p["points"] for p in d["score"]["parts"]) == d["score"]["total"] <= 100
        assert "color harmony" in d["score"]["method"] and d["why_it_works"] and d["color_story"] and d["occasion"]
        keys.add(frozenset(p["wardrobe_item_id"] for p in d["pieces"] if p["slot"] != "accessory"))
    assert len(keys) == 4  # four different combinations
    used = {i for o in rec["outfits"] for i in owned_ids(o)}
    assert {ids["Black Shirt"], ids["White Shirt"], ids["Navy Blue Shirt"]} <= used  # spread across the wardrobe
    assert len({o["style_category"] for o in rec["outfits"]}) >= 2
    for o in rec["outfits"]:  # never a brown belt with black shoes
        names = {p["name"] for p in o["details"]["pieces"]}
        assert not {"Brown Belt", "Black Formal Shoes"} <= names

    again = c.post("/api/wardrobe/outfits", json={"count": 4}).json()
    new_keys = {frozenset(p["wardrobe_item_id"] for p in o["details"]["pieces"] if p["slot"] != "accessory")
                for o in again["outfits"]}
    assert not keys & new_keys  # regenerating brings new combinations while there are any

    first = rec["outfits"][0]
    more = c.post(f"/api/wardrobe/outfits/{first['id']}/another", json={}).json()
    assert more["id"] != first["id"] and set(owned_ids(more)) <= set(ids.values())
    listed = c.get("/api/wardrobe/outfits").json()
    assert len(listed) == 2 and len(listed[1]["outfits"]) == 5

    assert c.put(f"/api/outfits/{first['id']}/save", json={}).status_code == 200
    assert c.get("/api/outfits/saved").json()[0]["outfit"]["id"] == first["id"]
    assert c.delete(f"/api/outfits/{first['id']}/save").status_code == 200
    assert c.get("/api/outfits/saved").json() == []


def test_photo_match_by_color(member):
    c = member()
    ids = fill(c)
    red = jpeg(color=(30, 45, 80))  # a navy reference photo
    res = c.post("/api/wardrobe/match-photo", files={"file": ("ref.jpg", red, "image/jpeg")})
    assert res.status_code == 201, res.text
    rec = res.json()
    assert rec["source"] == "photo_rules"
    ref = rec["request"]["reference"]
    assert ref["colors"][0]["name"] == "Navy"
    groups = {g["key"]: g for g in rec["request"]["groups"]}
    assert ids["Navy Blue Shirt"] in [i["wardrobe_item_id"] for i in groups["similar"]["items"]]
    assert groups["bottom"]["items"] and groups["footwear"]["items"] and groups["accessories"]["items"]
    assert all(set(owned_ids(o)) <= set(ids.values()) for o in rec["outfits"])
    assert c.get("/api/wardrobe/outfits?kind=photo").json()[0]["id"] == rec["id"]


def test_members_cannot_see_each_others_wardrobe_looks(member):
    a, b = member(), member("ben@example.com")
    fill(a)
    rec = a.post("/api/wardrobe/outfits", json={}).json()
    a.post("/api/wardrobe/analysis", json={})
    assert b.get("/api/wardrobe/outfits").json() == [] and b.get("/api/wardrobe/analysis").json() is None
    assert b.post(f"/api/wardrobe/outfits/{rec['outfits'][0]['id']}/another", json={}).status_code == 404


def look(refs, title="Smart W3 look"):
    return {"title": title, "style_category": "Smart casual", "occasion": "Office", "item_refs": refs,
            "why_it_works": "W3 and W4 balance.", "color_story": "Navy and beige.", "why_stylish": "Clean.",
            "alternatives": ["Swap W4 for W6."], "missing": []}


def test_ai_looks_never_include_invented_items(member, claude):  # noqa: F811
    free = member("free@example.com")
    fill(free)
    assert free.post("/api/wardrobe/outfits", json={"use_ai": True}).status_code == 402  # Free has no wardrobe AI

    c = member(plan="pro")
    ids = fill(c)
    claude.reply({"looks": [look(["W3", "W4", "W7", "W9", "W11", "W99"]), look(["W99", "W98"]), look(["W1"])],
                  "missing_essentials": [{"name": "Black trousers", "why": "For formal looks."}]})
    rec = c.post("/api/wardrobe/outfits", json={"use_ai": True, "occasion": "Office Wear"}).json()
    assert rec["source"] == "closet_ai" and len(rec["outfits"]) == 1  # invented and incomplete looks dropped
    o = rec["outfits"][0]
    assert owned_ids(o) == [ids["Navy Blue Shirt"], ids["Beige Trousers"], ids["White Sneakers"],
                            ids["Silver Watch"], ids["Brown Belt"]]
    assert o["title"] == "Smart Navy Blue Shirt look" and "Blue Jeans" in o["details"]["alternatives"][0]
    assert rec["request"]["missing"][0]["name"] == "Black trousers"
    sent = claude.requests[0]["body"]["messages"][0]["content"]
    assert "Navy Blue Shirt" in sent and "Never invent" in sent

    claude.reply({"style_identity": "Clean smart casual built on W3.", "color_story": "Neutral.", "strengths": [],
                  "versatile": [{"ref": "W4", "why": "Goes with all shirts."}, {"ref": "W50", "why": "x"}],
                  "underused": [], "matching_tips": [], "gaps": [{"name": "Loafers", "why": "Smarter."}]})
    a = c.post("/api/wardrobe/analysis", json={"use_ai": True}).json()
    assert a["source"] == "ai" and "Navy Blue Shirt" in a["insights"]["style_identity"]
    assert [v["wardrobe_item_id"] for v in a["insights"]["versatile"]] == [ids["Beige Trousers"]]

    claude.reply({"reference": {"is_fashion": True, "kind": "single_item", "summary": "A navy shirt.",
                                "style": "Smart casual", "colors": [SW], "pieces": [
                                    {"slot": "top", "garment_type": "shirt", "color": SW, "detail": "Oxford"}]},
                  "similar": [{"ref": "W3", "why": "Same navy."}],
                  "picks": [{"slot": "bottom", "ref": "W4", "why": "Beige lifts navy."},
                            {"slot": "watch", "ref": "W11", "why": "Silver is crisp."},
                            {"slot": "footwear", "ref": "W77", "why": "Invented."}],
                  "looks": [look(["W3", "W4", "W7"])], "missing": []})
    res = c.post("/api/wardrobe/match-photo", data={"use_ai": "true"},
                 files={"file": ("ref.jpg", jpeg(), "image/jpeg")}).json()
    groups = {g["key"]: [i["wardrobe_item_id"] for i in g["items"]] for g in res["request"]["groups"]}
    assert groups["similar"] == [ids["Navy Blue Shirt"]] and groups["bottom"] == [ids["Beige Trousers"]]
    assert groups["accessories"] == [ids["Silver Watch"]] and groups["footwear"] == []
    assert res["source"] == "photo_ai" and claude.requests[-1]["body"]["messages"][0]["content"][0]["type"] == "image"
