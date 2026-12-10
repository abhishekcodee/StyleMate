"""My Wardrobe without AI: inventory, outfit combinations, match scores, gaps and photo colors.

Everything here is computed from the member's own items, so it can never name a piece they do not own. The AI
features use the same scoring and the same item records, so a look always shows real photos and a score that is
calculated the same way, whoever chose the pieces.
"""
import io
import math
import uuid
from collections import Counter, defaultdict
from itertools import combinations, product

from PIL import Image
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Outfit, OutfitItem, OutfitRecommendation, WardrobeItem
from app.services.colors import family, harmony, is_neutral, similarity
from app.services.garments import CATEGORIES, CORE, ORDER, STYLE_OCCASIONS, formality, kind_of, slot_of, style_of
from app.services.outfits import link

GREY = "#b8b4ab"
SCORE_METHOD = (
    "Match score out of 100 = color harmony (up to 45) + style consistency (up to 25) + outfit completeness "
    "(up to 20) + accessory coordination (up to 10). It is calculated by STYLEMATE from the colors and types "
    "saved on each item, the same way for every look."
)


# --- scoring ---
def leather_clash(belt: WardrobeItem, shoe: WardrobeItem | None) -> bool:
    """The classic rule: a belt matches the shoes, so a brown belt with black shoes (or the reverse) clashes."""
    return bool(shoe and belt.color_hex and shoe.color_hex
                and {family(belt.color_hex), family(shoe.color_hex)} == {"Black", "Brown"})


def _mean(values: list[float]) -> float:
    return sum(values) / len(values) if values else 0


def score(items: list[WardrobeItem]) -> dict:
    """A transparent 0-100 score with the points and reason for each part."""
    kinds = {i.id: kind_of(i) for i in items}
    core = [i for i in items if kinds[i.id] in CORE]
    parts = []

    hexes = [i.color_hex for i in core if i.color_hex]
    pairs = [harmony(a, b) for a, b in combinations(hexes, 2)]
    if pairs:
        avg = _mean([p[0] for p in pairs])
        weakest = min(pairs, key=lambda p: p[0])[1]
        parts.append({"label": "Color harmony", "points": round(avg / 100 * 45), "max": 45,
                      "why": f"Average harmony of {avg:.0f}/100 across {len(pairs)} color pairs; at the weakest, "
                             f"{weakest}."})
    else:
        parts.append({"label": "Color harmony", "points": 27, "max": 45,
                      "why": "Too few colors are saved on these items to compare, so this is scored as average."})

    levels = [f for i in core if (f := formality(i)) is not None]
    spread = max(levels) - min(levels) if levels else 0
    parts.append({"label": "Style consistency", "points": {0: 25, 1: 22, 2: 14, 3: 6}.get(spread, 0), "max": 25,
                  "why": "Every piece sits at the same level of dressiness." if spread == 0
                  else "The pieces are close in dressiness." if spread == 1
                  else "One piece is noticeably dressier than another." if spread == 2
                  else "It mixes very formal and very casual pieces."})

    has = Counter(kinds.values())
    top, bottom = has["top"] or has["one_piece"], has["bottom"] or has["one_piece"]
    complete = (10 if top and bottom else 5 if top or bottom else 0) + (6 if has["footwear"] else 0) + (
        4 if has["watch"] or has["belt"] else 0)
    missing = [n for n, ok in (("a top", top), ("a bottom", bottom), ("shoes", has["footwear"]),
                               ("a watch or belt", has["watch"] or has["belt"])) if not ok]
    parts.append({"label": "Outfit completeness", "points": complete, "max": 20,
                  "why": "Top, bottom, shoes and an accessory are all there." if not missing
                  else f"Missing {', '.join(missing)}."})

    shoe = next((i for i in items if kinds[i.id] == "footwear" and i.color_hex), None)
    accessories = [i for i in items if kinds[i.id] in ("watch", "belt")]
    acc_points, notes = 0, []
    for acc in accessories:
        if not acc.color_hex or not shoe:
            acc_points += 3
            continue
        same = family(acc.color_hex) == family(shoe.color_hex)
        is_belt = kinds[acc.id] == "belt"
        # The classic leather rule: a belt matches the shoes, so brown with black reads as a mismatch.
        leathers = is_belt and leather_clash(acc, shoe)
        good = same or (not leathers and harmony(acc.color_hex, shoe.color_hex)[0] >= 75)
        acc_points += 5 if good else 2
        if is_belt:
            notes.append("the belt matches the shoes" if same else "the belt works with the shoes" if good
                         else "a brown belt with black shoes breaks the match-your-leathers rule" if leathers
                         else "the belt and shoes don't quite match")
    parts.append({"label": "Accessory coordination", "points": min(10, acc_points), "max": 10,
                  "why": (f"{', '.join(notes).capitalize()}." if notes else "The accessories sit well with the shoes.")
                  if accessories else "No watch or belt in this look."})

    return {"total": sum(p["points"] for p in parts), "max": 100, "parts": parts, "method": SCORE_METHOD}


# --- looks ---
def piece(item: WardrobeItem) -> dict:
    return {"slot": slot_of(item), "kind": kind_of(item), "garment_type": item.garment_type, "name": item.name,
            "category": item.category, "color": {"name": item.color_name or "", "hex": item.color_hex or GREY},
            "detail": ", ".join(filter(None, (item.pattern, item.brand))), "wardrobe_item_id": str(item.id)}


def ordered(items: list[WardrobeItem]) -> list[WardrobeItem]:
    return sorted(dict.fromkeys(items), key=lambda i: ORDER.index(kind_of(i)))


def core_key(items: list[WardrobeItem]) -> frozenset:
    """What makes two looks "the same": the same top, bottom, one-piece and shoes."""
    return frozenset(i.id for i in items if kind_of(i) in ("top", "one_piece", "bottom", "footwear"))


def _pick(options: list[WardrobeItem], base: list[WardrobeItem], use: Counter, penalty: int,
          only_if_better: bool = False):
    """The option that scores best with the look, nudged towards pieces not used yet."""
    if not options:
        return None
    rated = [(score([*base, o])["total"] - penalty * use[o.id], o) for o in options]
    best_points, best = max(rated, key=lambda r: r[0])
    if only_if_better and best_points < score(base)["total"]:
        return None
    return best


def _build(top: WardrobeItem, bottom: WardrobeItem | None, by: dict, use: Counter) -> list[WardrobeItem]:
    look = [top] + ([bottom] if bottom else [])
    if shoe := _pick(by["footwear"], look, use, 3):
        look.append(shoe)
    belts = [b for b in by["belt"] if not leather_clash(b, shoe)]  # better no belt than a clashing one
    if bottom and bottom.garment_type not in ("joggers", "shorts", "skirt", "traditional_bottom") and (
            belt := _pick(belts, look, use, 2)):
        look.append(belt)
    if watch := _pick(by["watch"], look, use, 4):
        look.append(watch)
    if outer := _pick(by["outerwear"], look, use, 3, only_if_better=True):
        look.append(outer)
    if by["sunglasses"] and style_of(look) in ("Casual", "Relaxed"):
        look.append(min(by["sunglasses"], key=lambda g: use[g.id]))
    return ordered(look)


def _bases(items: list[WardrobeItem]) -> tuple[dict, list]:
    by = defaultdict(list)
    for i in items:
        by[kind_of(i)].append(i)
    bases = [(t, b) for t, b in product(by["top"], by["bottom"])] + [(o, None) for o in by["one_piece"]]
    # Pre-rank the pairs by their own score so very large wardrobes stay fast.
    bases.sort(key=lambda tb: -score([x for x in tb if x])["total"])
    return by, bases[:160]


def candidates(items: list[WardrobeItem]) -> list[dict]:
    """The best complete look for every top and bottom pair, best first. Used to count strong combinations."""
    by, bases = _bases(items)
    looks = [_build(t, b, by, Counter()) for t, b in bases]
    found = [{"items": look, "score": score(look), "style": style_of(look)} for look in looks]
    return sorted(found, key=lambda c: -c["score"]["total"])


def combine(items: list[WardrobeItem], count: int = 4, avoid: set[frozenset] | None = None,
            target_style: str | None = None, ref_colors: list[str] | None = None) -> list[dict]:
    """Builds different complete looks from owned items only: the best scoring first, then spread across styles
    and across as many different pieces as the wardrobe allows."""
    avoid = avoid or set()
    by, bases = _bases(items)
    if not bases:
        return []
    chosen, seen, use, styles = [], set(), Counter(), Counter()
    for allow_repeat in (False, True):
        while len(chosen) < count:
            best = None
            for top, bottom in bases:
                look = _build(top, bottom, by, use)
                key = core_key(look)
                if key in seen or (key in avoid and not allow_repeat):
                    continue
                s = score(look)
                style = style_of(look)
                rank = s["total"] - 6 * use[top.id] - 4 * (use[bottom.id] if bottom else 0) - 3 * styles[style]
                if target_style:
                    rank += 10 if style.lower() == target_style.lower() else 0
                if ref_colors:
                    rank += max((similarity(i.color_hex, c) for i in look if i.color_hex for c in ref_colors),
                                default=0) / 5
                if best is None or rank > best[0]:
                    best = (rank, look, s, style, key)
            if best is None:
                break
            _, look, s, style, key = best
            seen.add(key)
            use.update(i.id for i in look)
            styles[style] += 1
            chosen.append({"items": look, "score": s, "style": style, "repeat": key in avoid})
        if len(chosen) == count:
            break
    pool = candidates(items)
    for c in chosen:
        c.update(describe_look(c, pool))
    return chosen


CONSISTENCY = {
    0: "Every piece sits at the same level of dressiness, so nothing looks out of place.",
    1: "The pieces sit at nearly the same level of dressiness, so the look feels intentional.",
    2: "Mixing a dressier piece with relaxed ones keeps it polished but easy.",
}


def describe_look(look: dict, pool: list[dict]) -> dict:
    """Plain-language reasons, made from the same facts as the score, for a look the rules chose."""
    items, style = look["items"], look["style"]
    kinds = {i.id: kind_of(i) for i in items}
    main = [i for i in items if kinds[i.id] in ("top", "one_piece", "bottom")]
    core = [i for i in items if kinds[i.id] in CORE]
    colored = [i for i in core if i.color_hex]
    color_note = "Colors are not saved on every piece, so check them together in daylight."
    if len(colored) >= 2:
        a, b = colored[0], colored[1]
        color_note = f"{a.color_name or family(a.color_hex)} with {b.color_name or family(b.color_hex)}: " \
                     f"{harmony(a.color_hex, b.color_hex)[1]}."
        if all(is_neutral(i.color_hex) for i in colored):
            color_note += " An all-neutral palette always looks calm and deliberate."
    levels = [f for i in core if (f := formality(i)) is not None]
    spread = max(levels) - min(levels) if levels else 0
    finish = [i.name for i in items if kinds[i.id] in ("footwear", "watch", "belt", "sunglasses", "outerwear")]
    stylish = [CONSISTENCY.get(spread, "It mixes formal and casual pieces on purpose; keep the fit sharp.")]
    if finish:
        stylish.append(f"It is finished head to toe with {', '.join(finish)}.")
    belt_note = look["score"]["parts"][3]["why"]
    if "belt" in belt_note and ("matches" in belt_note or "works" in belt_note):
        stylish.append(belt_note)

    alternatives = []
    for other in pool:
        if len(alternatives) == 3:
            break
        diff = [i for i in other["items"] if i not in items and kind_of(i) in CORE]
        if other["items"][0] == items[0] and len(diff) == 1:
            if swapped := next((i for i in items if kind_of(i) == kind_of(diff[0])), None):
                alternatives.append(f"Swap the {swapped.name} for your {diff[0].name} "
                                    f"(scores {other['score']['total']}).")
    names = [i.color_name or i.name for i in main[:2]]
    return {
        "title": f"{style}: {' and '.join(names)}"[:60],
        "style_category": style,
        "occasion": STYLE_OCCASIONS.get(style, ""),
        "why_it_works": f"The {' and the '.join(i.name for i in main)} make a {style.lower()} base"
                        + (f", and the {', '.join(i.name for i in items if i not in main)} complete it." if
                           len(items) > len(main) else ".") + f" It scores {look['score']['total']} of 100.",
        "color_story": color_note,
        "why_stylish": " ".join(stylish),
        "alternatives": alternatives,
        "missing": [],
    }


def store_looks(db: Session, user_id: uuid.UUID, occasion: str, source: str, request: dict,
                looks: list[dict], rec: OutfitRecommendation | None = None) -> OutfitRecommendation:
    """Saves looks made of owned items, each with its pieces, score and links to the items it uses."""
    if rec is None:
        rec = OutfitRecommendation(user_id=user_id, occasion=occasion[:80], source=source, request=request,
                                   model=request.get("model"))
        db.add(rec)
    start = len(rec.outfits)
    for n, look in enumerate(looks):
        items = ordered(look["items"])
        swatches = list({i.color_hex: {"name": i.color_name or family(i.color_hex) or "", "hex": i.color_hex}
                         for i in items if i.color_hex}.values())
        outfit = Outfit(
            user_id=user_id, position=start + n, title=look["title"][:160], style_category=look["style_category"][:80],
            details={
                "why_it_works": look["why_it_works"], "occasion_fit": look["occasion"], "occasion": look["occasion"],
                "color_story": look["color_story"], "why_stylish": look["why_stylish"],
                "recommended_colors": swatches, "pieces": [piece(i) for i in items],
                "alternatives": look["alternatives"], "missing": look["missing"], "score": score(items),
                "repeat": look.get("repeat", False), "fragrance": None, "budget_note": None,
            },
        )
        link(outfit, [i.id for i in items])
        rec.outfits.append(outfit)
    db.flush()
    return rec


def previous_keys(db: Session, user_id: uuid.UUID, sources: tuple[str, ...], limit: int = 120) -> set[frozenset]:
    """Core item sets already suggested recently, so new requests bring new combinations."""
    recent = (select(Outfit.id).join(OutfitRecommendation)
              .where(Outfit.user_id == user_id, OutfitRecommendation.source.in_(sources))
              .order_by(Outfit.created_at.desc()).limit(limit).subquery())
    rows = db.execute(select(OutfitItem.outfit_id, WardrobeItem)
                      .join(WardrobeItem, WardrobeItem.id == OutfitItem.wardrobe_item_id)
                      .where(OutfitItem.outfit_id.in_(select(recent.c.id))))
    looks = defaultdict(list)
    for outfit_id, item in rows:
        looks[outfit_id].append(item)
    return {core_key(v) for v in looks.values()}


# --- gaps and inventory ---
def gaps(items: list[WardrobeItem]) -> list[dict]:
    """Purchases that would unlock the most new looks. Suggestions only, never treated as owned."""
    kinds = Counter(kind_of(i) for i in items)
    types = Counter(i.garment_type for i in items)
    fams = Counter(family(i.color_hex) for i in items if kind_of(i) in ("top", "bottom"))
    out = []

    def add(cond: bool, name: str, why: str) -> None:
        if cond:
            out.append({"name": name, "why": why})

    add(not kinds["top"] and not kinds["one_piece"], "A white shirt and a navy shirt",
        "Tops are the base of every outfit, and these two pair with nearly any trousers.")
    add(not kinds["bottom"] and not kinds["one_piece"], "Dark blue jeans or beige chinos",
        "With one versatile bottom, every top you own becomes a full outfit.")
    add(not kinds["footwear"], "Clean white sneakers", "The most versatile shoe for casual and smart-casual looks.")
    add(kinds["footwear"] and not (types["formal_shoes"] or types["loafers"]) and (types["shirt"] or types["trousers"]),
        "Black or brown formal shoes or loafers", "Your shirts and trousers need dressier shoes for office and events.")
    add(kinds["top"] and not (types["trousers"] or types["chinos"]), "Charcoal or beige trousers",
        "Trousers turn your shirts into office and dinner outfits.")
    add(kinds["bottom"] and not kinds["belt"], "A brown leather belt",
        "It finishes tucked-in looks and goes with brown and tan shoes.")
    belts = {family(i.color_hex) for i in items if kind_of(i) == "belt"}
    dark_shoes = any(family(i.color_hex) == "Black" and i.garment_type in ("formal_shoes", "loafers", "boots")
                     for i in items)
    add(dark_shoes and belts and "Black" not in belts, "A black leather belt",
        "Your black shoes need a matching belt; brown with black breaks the classic leather rule.")
    add(len(items) >= 3 and not kinds["watch"], "A simple watch with a leather or steel strap",
        "A watch adds polish to every look, casual or formal.")
    add(kinds["top"] and not (fams["White"] or fams["Grey"] or fams["Black"]), "A plain white or grey T-shirt",
        "A neutral top lets your colored bottoms and jackets lead.")
    add(kinds["bottom"] >= 1 and all(family(i.color_hex) in ("Black", "Navy", "Grey", "Blue")
                                     for i in items if kind_of(i) == "bottom" and i.color_hex)
        and not fams["Beige"], "Light beige or stone chinos", "Light bottoms brighten dark tops and add summer looks.")
    return out[:6]


def item_style(item: WardrobeItem) -> str:
    """The style bucket of one piece on its own (a whole look uses style_of)."""
    if item.garment_type in ("kurta", "saree", "traditional_bottom"):
        return "Ethnic"
    level = formality(item)
    return "Formal" if level == 4 else "Smart casual" if level in (2, 3) else "Casual"


def _brief(item: WardrobeItem) -> dict:
    return {"id": str(item.id), "name": item.name, "color_name": item.color_name, "color_hex": item.color_hex,
            "category": item.category, "garment_type": item.garment_type, "has_image": bool(item.image_key)}


def inventory(items: list[WardrobeItem]) -> dict:
    """Counts, colors, styles and matching possibilities of the whole wardrobe, straight from the records."""
    kinds = defaultdict(list)
    for i in items:
        kinds[kind_of(i)].append(i)
    by_category = [{"category": c, "label": label, "count": n}
                   for c, label in CATEGORIES.items() if (n := sum(i.category == c for i in items))]
    fam = Counter(f for i in items if (f := family(i.color_hex)))
    hexes = {family(i.color_hex): i.color_hex for i in items if i.color_hex}
    styles = Counter(item_style(i) for i in items if kind_of(i) in CORE)

    bases = len(kinds["top"]) * len(kinds["bottom"]) + len(kinds["one_piece"])
    possible = bases * max(1, len(kinds["footwear"]))
    strong = candidates(items)[:40] if bases else []
    good = [s for s in strong if s["score"]["total"] >= 75]
    usage = Counter(i.id for s in good for i in s["items"])
    by_id = {i.id: i for i in items}
    neutral = sum(1 for i in items if i.color_hex and is_neutral(i.color_hex))
    colored = sum(1 for i in items if i.color_hex)

    summary = []
    if items:
        summary.append(f"You own {len(items)} pieces: {len(kinds['top'])} tops, {len(kinds['bottom'])} bottoms, "
                       f"{len(kinds['footwear'])} pairs of shoes and "
                       f"{sum(len(kinds[k]) for k in ('watch', 'belt', 'sunglasses', 'accessory'))} accessories.")
    if possible:
        summary.append(f"They make {possible} complete top, bottom and shoe combinations; {len(good)} of the best "
                       f"{len(strong)} score 75 or more.")
    if colored:
        summary.append(f"{round(neutral / colored * 100)}% of your colors are neutrals"
                       + (f", led by {', '.join(f for f, _ in fam.most_common(3))}." if fam else "."))

    return {
        "total": len(items),
        "summary": summary,
        "groups": {k: [_brief(i) for i in kinds[k]] for k in ORDER if kinds[k]},
        "by_category": by_category,
        "colors": [{"family": f, "count": n, "hex": hexes.get(f)} for f, n in fam.most_common()],
        "neutral_share": round(neutral / colored * 100) if colored else None,
        "styles": [{"style": s, "count": n, "occasions": STYLE_OCCASIONS.get(s, "")} for s, n in styles.most_common()],
        "combinations": {"possible": possible, "strong": len(good), "checked": len(strong)},
        "versatile": [{**_brief(by_id[i]), "looks": n} for i, n in usage.most_common(5)],
        "unpaired": [_brief(i) for i in items if kind_of(i) in CORE and i.id not in usage][:8],
        "gaps": gaps(items),
        "no_color": sum(1 for i in items if not i.color_hex),
        "no_photo": sum(1 for i in items if not i.image_key),
    }


# --- reference photos ---
def photo_colors(data: bytes, n: int = 3) -> list[dict]:
    """The main colors of a photo, leaving out the background color found along its edges."""
    with Image.open(io.BytesIO(data)) as img:
        small = img.convert("RGB")
    small.thumbnail((96, 96))
    q = small.quantize(colors=6, method=Image.Quantize.MEDIANCUT)
    pal = q.getpalette()
    counts = sorted(q.getcolors(), reverse=True)
    w, h = q.size
    edge = Counter(q.getpixel((x, y)) for x in range(w) for y in (0, h - 1))
    edge.update(q.getpixel((x, y)) for x in (0, w - 1) for y in range(h))
    background = edge.most_common(1)[0][0]
    total = sum(c for c, _ in counts)
    found = []
    for count, idx in counts:
        if idx == background and len(counts) > 1:
            continue
        r, g, b = pal[idx * 3: idx * 3 + 3]
        hx = f"#{r:02x}{g:02x}{b:02x}"
        if count / total >= 0.05 and all(similarity(hx, f["hex"]) < 85 for f in found):
            found.append({"name": family(hx) or "", "hex": hx, "share": round(count / total * 100)})
    return found[:n]


PICK_GROUPS = [("top", "Shirts and tops that match"), ("bottom", "Pants that go best with it"),
               ("outerwear", "Jackets and layers"), ("footwear", "Shoes to complete the outfit"),
               ("accessories", "Watch and accessories to finish the look")]


def group_of(kind: str) -> str:
    return "accessories" if kind in ("watch", "belt", "sunglasses", "accessory") else kind


def photo_picks(items: list[WardrobeItem], ref_colors: list[str]) -> tuple[list[dict], list[dict]]:
    """Owned items close to the photo's colors, and the owned items that pair best with them, by slot."""
    colored = [i for i in items if i.color_hex]
    similar = sorted(((max(similarity(i.color_hex, c) for c in ref_colors), i) for i in colored),
                     key=lambda x: -x[0])
    similar_notes = [{"wardrobe_item_id": str(i.id), "why": f"Its {i.color_name or family(i.color_hex)} is close to "
                      f"the {family(ref_colors[0])} in your photo ({s}% color match).", "score": s}
                     for s, i in similar if s >= 70][:6]
    picks = defaultdict(list)
    for i in colored:
        best = max((harmony(i.color_hex, c) + (c,) for c in ref_colors), key=lambda h: h[0])
        picks[group_of(kind_of(i))].append((best[0], i, best[1], best[2]))
    groups = [{"key": "similar", "label": "Closest to your photo", "items": similar_notes}]
    for key, label in PICK_GROUPS:
        ranked = sorted(picks[key], key=lambda x: -x[0])[:3]
        groups.append({"key": key, "label": label, "items": [
            {"wardrobe_item_id": str(i.id), "score": s,
             "why": f"With the {family(c)} in your photo, {why}."} for s, i, why, c in ranked]})
    return groups, similar_notes
