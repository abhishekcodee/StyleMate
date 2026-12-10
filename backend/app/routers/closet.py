"""My Wardrobe: whole-wardrobe analysis, outfit combinations from owned clothes, and reference-photo matching.

Each feature has a rules engine that works on every plan and an AI version on plans that include wardrobe AI.
Whichever chooses the pieces, a look is stored as real wardrobe items (with links in outfit_items), so it shows
the member's own photos, never contains an invented or deleted item, and is scored the same way.
"""
import json
import re
import uuid
from typing import Annotated

from fastapi import APIRouter, File, Form, Query, UploadFile
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.core.config import get_settings
from app.core.deps import CurrentUser, Db, ai_user, owned
from app.core.errors import AppError
from app.core.ratelimit import check_limit
from app.models import Outfit, OutfitItem, OutfitRecommendation, User, WardrobeAnalysis, WardrobeItem
from app.routers.outfits import outfit_out, recommendation_out
from app.schemas.ai import ClosetLook
from app.schemas.api import AnotherIn, ClosetIn, OutfitOut, RecommendationOut, WardrobeAnalysisIn, WardrobeAnalysisOut
from app.services import closet, stylist
from app.services.context import MemberContext, member_context, wardrobe_of
from app.services.garments import kind_of
from app.services.images import read_upload
from app.services.outfits import saved_ids
from app.services.quota import activity, metered

router = APIRouter(prefix="/wardrobe", tags=["My Wardrobe"])
CLOSET = ("closet_ai", "closet_rules")
PHOTO = ("photo_ai", "photo_rules")


def _need_items(items: list[WardrobeItem]) -> None:
    kinds = {kind_of(i) for i in items}
    if not ({"top", "one_piece"} & kinds) or not ({"bottom", "one_piece"} & kinds):
        raise AppError("Add at least one top and one bottom (for example a shirt and jeans) to make outfits.",
                       code="wardrobe_too_small", status=422)


def _start_ai(user: User, db: Session) -> None:
    ai_user(user, db)  # pause switch and rate limit, as on every paid AI endpoint
    stylist.require_ai()


def _names(text: str, member: MemberContext) -> str:
    """Replaces any W-number the model wrote in prose with the item's real name."""
    return re.sub(r"\bW\d+\b", lambda m: member.wardrobe[m.group()].name if m.group() in member.wardrobe
                  else "a piece", text)


def _resolve(refs: list[str], member: MemberContext) -> list[WardrobeItem]:
    """Only references to items that exist right now survive; anything else is dropped, never shown as owned."""
    return list(dict.fromkeys(member.wardrobe[r.strip()] for r in refs if r.strip() in member.wardrobe))


def _ai_look(look: ClosetLook, member: MemberContext) -> dict | None:
    items = _resolve(look.item_refs, member)
    kinds = {kind_of(i) for i in items}
    if len(items) < 2 or not ({"top", "one_piece"} & kinds):
        return None
    say = lambda t: _names(t, member)  # noqa: E731
    return {
        "items": items, "title": say(look.title), "style_category": look.style_category,
        "occasion": say(look.occasion), "why_it_works": say(look.why_it_works), "color_story": say(look.color_story),
        "why_stylish": say(look.why_stylish), "alternatives": [say(a) for a in look.alternatives],
        "missing": [m.model_dump() for m in look.missing],
    }


def _avoid_text(keys: set[frozenset], member: MemberContext) -> str:
    ref_of = {item.id: ref for ref, item in member.wardrobe.items()}
    combos = [" + ".join(ref_of[i] for i in key if i in ref_of) for key in list(keys)[:20]]
    combos = [c for c in combos if c]
    return ("Already suggested, so do not repeat these exact combinations: " + "; ".join(combos)) if combos else ""


def _ai_looks(looks: list[ClosetLook], member: MemberContext, avoid: set[frozenset]) -> list[dict]:
    found, seen = [], set()
    for look in looks:
        if (mapped := _ai_look(look, member)) is None:
            continue
        key = closet.core_key(mapped["items"])
        if key in seen:
            continue
        seen.add(key)
        found.append({**mapped, "repeat": key in avoid})
    fresh = [f for f in found if not f["repeat"]]
    return fresh or found


# --- Analyse my entire wardrobe ---
def _analysis_out(db: Session, row: WardrobeAnalysis, user: User) -> WardrobeAnalysisOut:
    count, changed = db.execute(
        select(func.count(), func.max(WardrobeItem.updated_at)).where(WardrobeItem.user_id == user.id)
    ).one()
    out = WardrobeAnalysisOut.model_validate(row)
    out.stale = count != row.item_count or bool(changed and changed > row.created_at)
    return out


@router.get("/analysis")
def latest_analysis(user: CurrentUser, db: Db) -> WardrobeAnalysisOut | None:
    row = db.scalar(select(WardrobeAnalysis).where(WardrobeAnalysis.user_id == user.id)
                    .order_by(WardrobeAnalysis.created_at.desc()).limit(1))
    return _analysis_out(db, row, user) if row else None


@router.post("/analysis", status_code=201)
def analyse_wardrobe(body: WardrobeAnalysisIn, user: CurrentUser, db: Db) -> WardrobeAnalysisOut:
    check_limit("30/hour", "closet-analysis", str(user.id))
    items = wardrobe_of(db, user.id)
    if not items:
        raise AppError("Your wardrobe is empty. Add some clothes, then analyse it.", code="wardrobe_too_small",
                       status=422)
    counted = closet.inventory(items)
    insights, model = None, None
    if body.use_ai:
        _start_ai(user, db)
        member = member_context(db, user)
        model = get_settings().anthropic_model
        facts = {k: counted[k] for k in ("by_category", "colors", "styles", "combinations")}
        with metered(db, user, "wardrobe_ai", "anthropic", model) as meter:
            result = stylist.wardrobe_insights(member.text, json.dumps(facts, ensure_ascii=False), meter)
            model = meter["usage"].get("model", model)

        def notes(rows):
            return [{"wardrobe_item_id": str(member.wardrobe[r.ref].id), "name": member.wardrobe[r.ref].name,
                     "why": _names(r.why, member)} for r in rows if r.ref in member.wardrobe]

        insights = {
            "style_identity": _names(result.style_identity, member), "color_story": _names(result.color_story, member),
            "strengths": [_names(t, member) for t in result.strengths], "versatile": notes(result.versatile),
            "underused": notes(result.underused), "matching_tips": [_names(t, member) for t in result.matching_tips],
            "gaps": [g.model_dump() for g in result.gaps],
        }
    row = WardrobeAnalysis(user_id=user.id, source="ai" if insights else "rules", item_count=len(items),
                           inventory=counted, insights=insights, model=model)
    db.add(row)
    activity(db, user.id, "wardrobe_analysed")
    db.commit()
    db.refresh(row)
    return _analysis_out(db, row, user)


# --- Outfit combinations ---
@router.get("/outfits")
def list_looks(user: CurrentUser, db: Db, kind: Annotated[str, Query(pattern="^(closet|photo)$")] = "closet",
               ) -> list[RecommendationOut]:
    rows = db.scalars(
        select(OutfitRecommendation)
        .where(OutfitRecommendation.user_id == user.id,
               OutfitRecommendation.source.in_(CLOSET if kind == "closet" else PHOTO))
        .options(selectinload(OutfitRecommendation.outfits))
        .order_by(OutfitRecommendation.created_at.desc()).limit(20)
    ).all()
    saved = saved_ids(db, user.id)
    return [recommendation_out(r, saved) for r in rows]


@router.post("/outfits", status_code=201)
def generate_looks(body: ClosetIn, user: CurrentUser, db: Db) -> RecommendationOut:
    """New combinations from everything the member owns now. Recently suggested ones are skipped while possible."""
    check_limit("60/hour", "closet", str(user.id))
    items = wardrobe_of(db, user.id)
    _need_items(items)
    avoid = closet.previous_keys(db, user.id, CLOSET + PHOTO)
    occasion = body.occasion or "Everyday"
    request = {"occasion": occasion, "style": body.style, "count": body.count}
    if body.use_ai:
        _start_ai(user, db)
        member = member_context(db, user)
        brief = "\n".join(filter(None, (body.occasion and f"Occasion: {body.occasion}",
                                        body.style and f"Style: {body.style}")))
        model = get_settings().anthropic_model
        with metered(db, user, "wardrobe_ai", "anthropic", model) as meter:
            result = stylist.closet_looks(member.text, brief, body.count, _avoid_text(avoid, member), meter)
            looks = _ai_looks(result.looks, member, avoid)
            if not looks:  # the model only referred to items that don't exist; never show those
                raise AppError("The AI stylist couldn't build a look from your wardrobe. Try again, or use color "
                               "matching.", code="ai_no_looks", status=422)
            request |= {"engine": "ai", "model": meter["usage"].get("model", model),
                        "missing": [m.model_dump() for m in result.missing_essentials]}
            rec = closet.store_looks(db, user.id, occasion, "closet_ai", request, looks)
            db.commit()
    else:
        looks = closet.combine(items, body.count, avoid=avoid, target_style=body.style)
        request |= {"engine": "rules", "missing": closet.gaps(items),
                    "exhausted": all(look["repeat"] for look in looks)}
        rec = closet.store_looks(db, user.id, occasion, "closet_rules", request, looks)
        activity(db, user.id, "wardrobe_combos")
        db.commit()
    db.refresh(rec)
    return recommendation_out(rec, set())


@router.post("/outfits/{outfit_id}/another", status_code=201)
def another_look(outfit_id: uuid.UUID, body: AnotherIn, user: CurrentUser, db: Db) -> OutfitOut:
    """Adds one more, different combination in the same style to the same set."""
    check_limit("120/hour", "closet", str(user.id))
    outfit = owned(db, Outfit, outfit_id, user, "Outfit")
    rec = outfit.recommendation
    if rec.source not in CLOSET + PHOTO:
        raise AppError("Only looks made from your wardrobe can be varied here.", status=422)
    items = wardrobe_of(db, user.id)
    _need_items(items)
    by_id = {i.id: i for i in items}
    rows = db.execute(select(OutfitItem.outfit_id, OutfitItem.wardrobe_item_id)
                      .where(OutfitItem.outfit_id.in_([o.id for o in rec.outfits]))).all()
    in_set: dict[uuid.UUID, list[WardrobeItem]] = {}
    for oid, iid in rows:
        in_set.setdefault(oid, []).append(by_id[iid])
    avoid = {closet.core_key(v) for v in in_set.values()} | closet.previous_keys(db, user.id, CLOSET + PHOTO)
    ref_colors = [c["hex"] for c in rec.request.get("reference", {}).get("colors", []) if c.get("hex")]

    if body.use_ai:
        _start_ai(user, db)
        member = member_context(db, user)
        brief = (f"Occasion: {outfit.details.get('occasion') or rec.occasion}\nStyle: {outfit.style_category}\n"
                 f"It should be an alternative to: {', '.join(p['name'] for p in outfit.details['pieces'])}")
        model = get_settings().anthropic_model
        with metered(db, user, "wardrobe_ai", "anthropic", model) as meter:
            result = stylist.closet_looks(member.text, brief, 1, _avoid_text(avoid, member), meter)
            looks = _ai_looks(result.looks, member, avoid)[:1]
            if not looks:
                raise AppError("The AI stylist couldn't find another look. Try color matching.", code="ai_no_looks",
                               status=422)
            closet.store_looks(db, user.id, rec.occasion, rec.source, rec.request, looks, rec=rec)
            db.commit()
    else:
        looks = closet.combine(items, 1, avoid=avoid, target_style=outfit.style_category, ref_colors=ref_colors)
        if not looks:
            raise AppError("There is no other combination yet. Add more clothes for new looks.",
                           code="no_more_combinations", status=422)
        closet.store_looks(db, user.id, rec.occasion, rec.source, rec.request, looks, rec=rec)
        db.commit()
    db.refresh(rec)
    return outfit_out(rec.outfits[-1], saved_ids(db, user.id))


# --- Upload a photo & find my best outfit ---
@router.post("/match-photo", status_code=201)
def match_photo(
    file: Annotated[UploadFile, File()], user: CurrentUser, db: Db,
    use_ai: Annotated[bool, Form()] = False, occasion: Annotated[str, Form(max_length=80)] = "",
) -> RecommendationOut:
    """Compares a reference photo with the wardrobe. The photo itself is not stored; only what was read from it."""
    check_limit("60/hour", "closet-photo", str(user.id))
    items = wardrobe_of(db, user.id)
    if not items:
        raise AppError("Add some clothes to your wardrobe first, then match a photo against them.",
                       code="wardrobe_too_small", status=422)
    data, _, _ = read_upload(file, min_side=100)
    label = occasion.strip() or "Photo match"

    if use_ai:
        _start_ai(user, db)
        member = member_context(db, user)
        model = get_settings().anthropic_model
        with metered(db, user, "wardrobe_ai", "anthropic", model) as meter:
            result = stylist.match_photo(data, member.text, occasion and f"Occasion: {occasion}", meter)
            ref = result.reference.model_dump()
            groups = [{"key": "similar", "label": "Closest to your photo", "items": [
                {"wardrobe_item_id": str(member.wardrobe[r.ref].id), "why": _names(r.why, member)}
                for r in result.similar if r.ref in member.wardrobe]}]
            for key, title in closet.PICK_GROUPS:
                groups.append({"key": key, "label": title, "items": [
                    {"wardrobe_item_id": str(member.wardrobe[p.ref].id), "why": _names(p.why, member)}
                    for p in result.picks if closet.group_of(p.slot) == key and p.ref in member.wardrobe][:3]})
            looks = _ai_looks(result.looks, member, set())
            if not looks:  # fall back to the best owned combinations in the photo's colors
                looks = closet.combine(items, 2, ref_colors=[c["hex"] for c in ref["colors"]])
            request = {"engine": "ai", "model": meter["usage"].get("model", model), "reference": ref,
                       "groups": groups, "missing": [m.model_dump() for m in result.missing]}
            rec = closet.store_looks(db, user.id, label, "photo_ai", request, looks)
            db.commit()
    else:
        colors = closet.photo_colors(data)
        hexes = [c["hex"] for c in colors]
        groups, _ = closet.photo_picks(items, hexes)
        looks = closet.combine(items, 3, ref_colors=hexes) if {kind_of(i) for i in items} & {"top", "one_piece"} \
            else []
        reference = {"kind": "colors", "summary": "Main colors: " + ", ".join(
            f"{c['name']} ({c['share']}%)" for c in colors), "style": "", "colors": colors, "pieces": []}
        request = {"engine": "rules", "reference": reference, "groups": groups, "missing": closet.gaps(items)}
        rec = closet.store_looks(db, user.id, label, "photo_rules", request, looks)
        activity(db, user.id, "photo_matched")
        db.commit()
    db.refresh(rec)
    return recommendation_out(rec, set())
