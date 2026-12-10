"""What role a wardrobe item plays in an outfit, and how dressy it is. Pure lookups, no AI."""
from app.models import WardrobeItem

# The 15 wardrobe categories, in the order they are shown.
CATEGORIES = {
    "shirts": "Shirts", "tshirts": "T-Shirts", "jeans": "Jeans", "trousers": "Trousers", "formal_pants": "Formal Pants",
    "jackets": "Jackets", "hoodies": "Hoodies", "kurtas": "Kurtas", "shoes": "Shoes", "sneakers": "Sneakers",
    "watches": "Watches", "belts": "Belts", "sunglasses": "Sunglasses", "accessories": "Accessories",
    "other": "Other Clothing",
}

KIND_OF_TYPE = {
    **dict.fromkeys(("shirt", "tshirt", "polo", "kurta", "sweatshirt", "hoodie", "sweater", "blouse"), "top"),
    **dict.fromkeys(("dress", "saree"), "one_piece"),
    **dict.fromkeys(("jacket", "blazer", "waistcoat"), "outerwear"),
    **dict.fromkeys(("jeans", "trousers", "chinos", "joggers", "shorts", "skirt", "traditional_bottom"), "bottom"),
    **dict.fromkeys(("sneakers", "formal_shoes", "loafers", "boots", "sandals", "heels"), "footwear"),
    "watch": "watch", "belt": "belt", "sunglasses": "sunglasses",
}
KIND_OF_CATEGORY = {
    **dict.fromkeys(("shirts", "tshirts", "kurtas", "hoodies"), "top"),
    **dict.fromkeys(("jeans", "trousers", "formal_pants"), "bottom"),
    "jackets": "outerwear", "shoes": "footwear", "sneakers": "footwear", "watches": "watch", "belts": "belt",
    "sunglasses": "sunglasses",
}
# Where each kind sits in the existing outfit "slot" vocabulary.
SLOT_OF_KIND = {"top": "top", "one_piece": "one_piece", "outerwear": "outerwear", "bottom": "bottom",
                "footwear": "footwear"}
CORE = ("top", "one_piece", "outerwear", "bottom", "footwear")
ORDER = ("top", "one_piece", "outerwear", "bottom", "footwear", "watch", "belt", "sunglasses", "accessory")

# 0 is loungewear, 4 is suit-level formal.
FORMALITY = {
    "hoodie": 0, "sweatshirt": 1, "tshirt": 1, "polo": 2, "sweater": 2, "shirt": 3, "blouse": 3, "kurta": 3,
    "dress": 3, "saree": 4, "jacket": 2, "blazer": 4, "waistcoat": 4,
    "joggers": 0, "shorts": 0, "jeans": 1, "chinos": 2, "skirt": 2, "traditional_bottom": 3, "trousers": 4,
    "sandals": 0, "sneakers": 1, "boots": 2, "loafers": 3, "heels": 3, "formal_shoes": 4,
}
FORMALITY_OF_CATEGORY = {"formal_pants": 4, "trousers": 3, "hoodies": 0, "kurtas": 3}

STYLE_OCCASIONS = {
    "Formal": "Office, interviews, formal dinners and ceremonies",
    "Smart casual": "Office Fridays, dates, dinners and get-togethers",
    "Ethnic": "Festivals, family functions, pujas and day weddings",
    "Casual": "College, weekends, outings with friends",
    "Relaxed": "Travel, errands and lazy days",
}


def kind_of(item: WardrobeItem) -> str:
    """top | one_piece | outerwear | bottom | footwear | watch | belt | sunglasses | accessory"""
    if item.garment_type in KIND_OF_TYPE:
        return KIND_OF_TYPE[item.garment_type]
    return KIND_OF_CATEGORY.get(item.category, "accessory")


def slot_of(item: WardrobeItem) -> str:
    return SLOT_OF_KIND.get(kind_of(item), "accessory")


def formality(item: WardrobeItem) -> int | None:
    if kind_of(item) not in CORE:
        return None
    if item.category == "formal_pants":
        return 4
    return FORMALITY.get(item.garment_type, FORMALITY_OF_CATEGORY.get(item.category, 2))


def style_of(items: list[WardrobeItem]) -> str:
    levels = [f for i in items if (f := formality(i)) is not None]
    if any(i.garment_type in ("kurta", "saree", "traditional_bottom") for i in items):
        return "Ethnic"
    mean = sum(levels) / len(levels) if levels else 2
    return "Formal" if mean >= 3.3 else "Smart casual" if mean >= 2.3 else "Casual" if mean >= 1.2 else "Relaxed"
