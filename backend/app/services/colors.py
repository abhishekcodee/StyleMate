"""Color theory used without AI: the reference guide and the quick wardrobe matcher. Always labelled as such."""
import colorsys
from itertools import product

from app.models import WardrobeItem
from app.services.garments import kind_of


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

# The same named fabric colors the wardrobe form offers; used to group any hex into a family for filtering.
FAMILIES = {
    "Black": "#1b1b1c", "White": "#f8f8f5", "Grey": "#8d8f92", "Navy": "#1f2d4d", "Blue": "#3f6fb0",
    "Teal": "#1f6a6c", "Green": "#2f6b48", "Olive": "#6b6a34", "Beige": "#d8c4a0", "Brown": "#6b4228",
    "Mustard": "#c8932b", "Orange": "#d2662a", "Red": "#b3202c", "Maroon": "#641e2c", "Pink": "#dd8ea3",
    "Purple": "#5e3f83",
}


def _hls(hex_color: str) -> tuple[float, float, float]:
    r, g, b = (int(hex_color[i:i + 2], 16) / 255 for i in (1, 3, 5))
    return colorsys.rgb_to_hls(r, g, b)


def _rgb(hex_color: str) -> tuple[int, int, int]:
    return tuple(int(hex_color[i:i + 2], 16) for i in (1, 3, 5))  # type: ignore[return-value]


def distance(a: str, b: str) -> float:
    """Perceptually weighted RGB distance ("redmean"), 0 to about 765."""
    (r1, g1, b1), (r2, g2, b2) = _rgb(a), _rgb(b)
    rm = (r1 + r2) / 2
    return ((2 + rm / 256) * (r1 - r2) ** 2 + 4 * (g1 - g2) ** 2 + (2 + (255 - rm) / 256) * (b1 - b2) ** 2) ** 0.5


def similarity(a: str, b: str) -> int:
    """100 for the same color, falling to 0 for very different ones."""
    return max(0, round(100 - distance(a, b) / 3))


def family(hex_color: str | None) -> str | None:
    """The nearest named fabric color, e.g. '#2a3b5f' -> 'Navy'."""
    if not hex_color:
        return None
    _, l, s = _hls(hex_color)
    if s < 0.12 or l < 0.08 or l > 0.94:  # greys are decided by lightness alone
        return "Black" if l < 0.2 else "White" if l > 0.85 else "Grey"
    return min(FAMILIES, key=lambda name: distance(hex_color, FAMILIES[name]))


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
    tops = [i for i in colored if kind_of(i) == "top"]
    bottoms = [i for i in colored if kind_of(i) == "bottom"]
    shoes = [i for i in colored if kind_of(i) == "footwear"]
    extras = [next((i for i in colored if kind_of(i) == k), None) for k in ("outerwear", "watch")]
    extras += [i for i in colored if kind_of(i) == "belt"][:1]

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
