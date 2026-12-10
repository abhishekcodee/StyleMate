"""Reference data. Safe to run on every deploy: existing rows, and so admin edits, are left alone."""
import re

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import FashionCategory, Plan, SiteContent

LIMIT_KEYS = ("analysis", "outfits", "chat", "wardrobe_ai", "tryon", "visual", "report", "wardrobe_items",
              "outfit_options", "advanced_color", "shopping", "effort")
PLANS = {
    "free": {
        "name": "Free", "tagline": "Find your colors", "price_inr": 0, "position": 0,
        "features": ["Personal style profile", "2 color analyses a month", "5 outfit requests a month, 2 looks each",
                     "Wardrobe for 25 items, with color matching"],
        "limits": (2, 5, 0, 0, 0, 0, 0, 25, 2, False, False, "low"),
    },
    "pro": {
        "name": "Pro", "tagline": "Get dressed faster, every day", "price_inr": 299, "position": 1,
        "features": ["Advanced color analysis, 10 a month", "60 outfit requests a month, 3 looks each",
                     "STYLEMATE Assistant, 200 messages a month", "AI wardrobe tagging and pairing",
                     "Shopping assistant", "Wardrobe for 300 items"],
        "limits": (10, 60, 200, 100, 0, 0, 0, 300, 3, True, True, "medium"),
    },
    "premium": {
        "name": "Premium", "tagline": "See it on you before you buy", "price_inr": 799, "position": 2,
        "features": ["Everything in Pro", "20 virtual try-ons a month", "30 outfit pictures a month",
                     "200 outfit requests a month, 4 looks each", "4 personal style reports a month",
                     "Deeper AI reasoning on every request"],
        "limits": (30, 200, 600, 300, 20, 30, 4, 1000, 4, True, True, "high"),
    },
}
CATEGORIES = {
    "occasion": ["Office Wear", "College Wear", "Casual Wear", "Party Wear", "Wedding Wear", "Interview Wear",
                 "Date Night", "Gym Wear", "Travel Wear", "Traditional Wear", "Festive Wear"],
    "product": ["Shirts", "T-shirts", "Kurtas", "Dresses", "Jeans", "Trousers", "Jackets", "Shoes", "Watches", "Belts",
                "Bags", "Jewellery", "Accessories"],
    "style": ["Classic", "Minimal", "Smart casual", "Streetwear", "Traditional", "Indo-western", "Sporty", "Bohemian",
              "Vintage", "Bold"],
}
FAQS = {
    "How accurate is the color analysis?":
        "It is a well-informed suggestion, not a measurement. Lighting, camera settings and makeup all shift how color "
        "appears in a photo. Use daylight and a plain background, and trust the mirror when you try a color on.",
    "Who can see my photos?":
        "Only you. Photos are private, never get a public link, and administrators have no way to open them in the app. "
        "When you ask for an analysis or try-on, the photo is sent to the AI provider that does that work.",
    "Do you train AI on my photos?":
        "No. A separate setting records whether you would ever agree to that. It is off unless you turn it on, and "
        "nothing uses it today.",
    "Can I delete everything?":
        "Yes. Delete any photo at any time, choose how long photos are kept, or delete your whole account in Settings.",
    "Is the virtual try-on real?":
        "It is made by a dedicated try-on model that redraws the garment on your photo. It is good for judging look and "
        "color. It cannot tell you your size or exactly how fabric will fit.",
    "Do paid plans renew by themselves?":
        "No. Each payment covers 30 days. When it ends you return to Free and keep everything you saved.",
}
LANDING = {
    "headline": "Your Personal AI Fashion Stylist",
    "subtitle": "Add a photo and a few preferences. STYLEMATE suggests the colors, outfits, shoes and accessories that "
                "work for you, your wardrobe and your budget.",
    "faqs": [{"question": q, "answer": a} for q, a in FAQS.items()],
}


def seed(db: Session) -> None:
    for code, plan in PLANS.items():
        if not db.get(Plan, code):
            db.add(Plan(code=code, **{**plan, "limits": dict(zip(LIMIT_KEYS, plan["limits"], strict=True))}))
    for kind, labels in CATEGORIES.items():
        if db.scalar(select(FashionCategory.id).where(FashionCategory.kind == kind).limit(1)):
            continue
        for n, label in enumerate(labels):
            slug = re.sub(r"[^a-z0-9]+", "-", label.lower()).strip("-")
            db.add(FashionCategory(kind=kind, slug=slug, label=label, position=n))
    if not db.get(SiteContent, "landing"):
        db.add(SiteContent(key="landing", value=LANDING))
    db.commit()
