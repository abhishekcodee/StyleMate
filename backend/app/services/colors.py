"""Color theory used without AI: the reference guide and the quick wardrobe matcher. Always labelled as such."""
import colorsys
from itertools import product

from app.models import WardrobeItem


def _p(*pairs: str) -> list[dict]:
    return [{"name": n.strip(), "hex": h} for n, h in (p.rsplit(" ", 1) for p in pairs)]


GUIDE = [
    {
        "season": "spring", "undertone": "warm", "title": "Spring", "summary": "Warm, clear and light.",
        "best": _p("Coral #f2785c", "Marigold #eaa221", "Leaf green #6fa046", "Turquoise #2fa7a0", "Peach #f6b48f", "Warm sky #6fb1d6"),
        "neutrals": _p("Ivory #f5ecd7", "Camel #c19a6b", "Warm grey #a79c8e", "Light navy #34507a"),
        "accents": _p("Poppy #e2492f", "Sunflower #f3c02c", "Aqua #56c2bd"),
        "combinations": [
            {"name": "Morning market", "colors": _p("Ivory #f5ecd7", "Camel #c19a6b", "Coral #f2785c")},
            {"name": "Clear water", "colors": _p("Light navy #34507a", "Turquoise #2fa7a0", "Ivory #f5ecd7")},
        ],
        "careful": _p("Black #111111", "Burgundy #5e1a2b"),
    },
    {
        "season": "autumn", "undertone": "warm", "title": "Autumn", "summary": "Warm, rich and earthy.",
        "best": _p("Rust #a8482a", "Olive #6b6a34", "Mustard #c8932b", "Teal #1f5f63", "Terracotta #bf6444", "Forest #2f4a34"),
        "neutrals": _p("Chocolate #4a2f22", "Khaki #a8966d", "Cream #f0e4cb", "Tan #b08355"),
        "accents": _p("Burnt orange #c55a1e", "Brick #8e3627", "Antique gold #b28a3a"),
        "combinations": [
            {"name": "Spice road", "colors": _p("Cream #f0e4cb", "Rust #a8482a", "Chocolate #4a2f22")},
            {"name": "Monsoon field", "colors": _p("Olive #6b6a34", "Tan #b08355", "Teal #1f5f63")},
        ],
        "careful": _p("Icy pink #f3d3df", "Cool grey #9aa1a9"),
    },
    {
        "season": "summer", "undertone": "cool", "title": "Summer", "summary": "Cool, soft and muted.",
        "best": _p("Dusty blue #6f8fae", "Rose #c27c8e", "Lavender #a294c4", "Sage #8fa595", "Raspberry #a23e5c", "Slate #566b80"),
        "neutrals": _p("Soft white #f1f0ec", "Dove grey #b5b7ba", "Soft navy #39465f", "Taupe #8d8079"),
        "accents": _p("Plum #6d4162", "Periwinkle #7c8cc9", "Watermelon #d05a6e"),
        "combinations": [
            {"name": "Overcast", "colors": _p("Dove grey #b5b7ba", "Dusty blue #6f8fae", "Soft navy #39465f")},
            {"name": "Garden dusk", "colors": _p("Soft white #f1f0ec", "Lavender #a294c4", "Taupe #8d8079")},
        ],
        "careful": _p("Bright orange #f07a1c", "Mustard #c8932b"),
    },
    {
        "season": "winter", "undertone": "cool", "title": "Winter", "summary": "Cool, deep and high contrast.",
        "best": _p("Emerald #0c6b4f", "Royal blue #2547a8", "True red #b7152b", "Fuchsia #b4246f", "Ink blue #14213f", "Violet #4e2f86"),
        "neutrals": _p("Black #111111", "Pure white #fbfbfb", "Charcoal #33363b", "Cool grey #9aa1a9"),
        "accents": _p("Icy pink #f3d3df", "Lemon ice #f4eea5", "Cobalt #1b4fd0"),
        "combinations": [
            {"name": "Gallery opening", "colors": _p("Black #111111", "Pure white #fbfbfb", "True red #b7152b")},
            {"name": "Night sky", "colors": _p("Ink blue #14213f", "Charcoal #33363b", "Icy pink #f3d3df")},
        ],
        "careful": _p("Tan #b08355", "Olive #6b6a34"),
    },
    {
        "season": "neutral", "undertone": "neutral", "title": "Neutral", "summary": "Balanced: softened versions of both sides.",
        "best": _p("Jade #3f8a74", "Dusty rose #c08a86", "Soft teal #3d7a80", "Mulberry #7d3a55", "Denim #4a6a91", "Soft coral #dd8371"),
        "neutrals": _p("Stone #c9c0b1", "Off white #f4f1ea", "Navy #24344f", "Mushroom #95877b"),
        "accents": _p("Brick rose #a64b4b", "Soft gold #c9a961", "Iris #6a66ad"),
        "combinations": [
            {"name": "Quiet weekday", "colors": _p("Stone #c9c0b1", "Navy #24344f", "Off white #f4f1ea")},
            {"name": "Tea house", "colors": _p("Jade #3f8a74", "Off white #f4f1ea", "Mushroom #95877b")},
        ],
        "careful": _p("Neon yellow #e4f222", "Neon pink #ff3fa4"),
    },
]

TOPS = {"shirts", "tshirts"}
BOTTOMS = {"jeans", "trousers"}


def _hls(hex_color: str) -> tuple[float, float, float]:
    r, g, b = (int(hex_color[i:i + 2], 16) / 255 for i in (1, 3, 5))
    return colorsys.rgb_to_hls(r, g, b)


def is_neutral(hex_color: str) -> bool:
    h, l, s = _hls(hex_color)
    navy = 0.55 < h < 0.7 and l < 0.3
    brown = 0.04 < h < 0.14 and s < 0.6
    return s < 0.16 or l < 0.12 or l > 0.92 or navy or brown


def harmony(a: str, b: str) -> tuple[int, str]:
    """Scores two colors 0-100 and says why, from hue distance and lightness contrast."""
    (ha, la, _), (hb, lb, _) = _hls(a), _hls(b)
    contrast = abs(la - lb)
    gap = min(abs(ha - hb), 1 - abs(ha - hb)) * 360
    if is_neutral(a) or is_neutral(b):
        base, why = 78, "a neutral lets the other color lead"
    elif gap < 35:
        base, why = 68, "the colors sit close together, so the look reads as one tone"
    elif 150 < gap <= 180:
        base, why = 64, "opposite colors give deliberate contrast"
    else:
        base, why = 42, "the colors compete a little, so keep everything else plain"
    if contrast > 0.25:
        return min(100, base + 18), f"{why}, and the light and dark pieces separate clearly"
    return base, why


def quick_match(items: list[WardrobeItem], count: int = 3) -> list[dict]:
    """Pairs owned tops, bottoms and shoes by color theory. No model involved."""
    colored = [i for i in items if i.color_hex]
    tops = [i for i in colored if i.category in TOPS]
    bottoms = [i for i in colored if i.category in BOTTOMS]
    shoes = [i for i in colored if i.category == "shoes"]
    extras = [next((i for i in colored if i.category == c), None) for c in ("jackets", "watches")]
    extras += [i for i in colored if i.garment_type == "belt"][:1]

    ranked = sorted(
        ((*harmony(t.color_hex, b.color_hex), t, b) for t, b in product(tops, bottoms)), key=lambda x: -x[0]
    )
    looks, used = [], {}
    for score, why, top, bottom in ranked:
        if used.get(top.id, 0) >= 1 and len(tops) >= count:
            continue
        used[top.id] = used.get(top.id, 0) + 1
        shoe = max(shoes, key=lambda s: harmony(s.color_hex, bottom.color_hex)[0], default=None)
        looks.append({
            "items": [i for i in (top, bottom, shoe, *extras) if i], "score": score,
            "why": f"{top.name} with {bottom.name}: {why}.",
        })
        if len(looks) == count:
            break
    return looks
