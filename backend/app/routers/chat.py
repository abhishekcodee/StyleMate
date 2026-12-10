import uuid

from fastapi import APIRouter
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.deps import AiUser, CurrentUser, Db, owned
from app.models import ChatConversation, ChatMessage, Product
from app.routers.outfits import recommendation_out
from app.schemas.api import ChatIn, ConversationDetail, ConversationOut, MessageOut, Ok, ProductOut
from app.services import stylist
from app.services.context import catalogue_context, member_context
from app.services.outfits import saved_ids, store_ideas
from app.services.quota import metered

router = APIRouter(prefix="/chat", tags=["Assistant"])
HISTORY = 20


def message_out(db: Session, message: ChatMessage, saved: set) -> MessageOut:
    ids = [uuid.UUID(i) for i in message.product_ids]
    products = db.scalars(select(Product).where(Product.id.in_(ids), Product.is_active)).all() if ids else []
    return MessageOut(
        id=message.id, role=message.role, content=message.content, created_at=message.created_at,
        recommendation=recommendation_out(message.recommendation, saved) if message.recommendation else None,
        products=[ProductOut.model_validate(p) for p in products],
    )


@router.get("")
def conversations(user: CurrentUser, db: Db) -> list[ConversationOut]:
    return db.scalars(
        select(ChatConversation).where(ChatConversation.user_id == user.id)
        .order_by(ChatConversation.updated_at.desc()).limit(50)
    ).all()


@router.get("/{conversation_id}")
def conversation(conversation_id: uuid.UUID, user: CurrentUser, db: Db) -> ConversationDetail:
    row = owned(db, ChatConversation, conversation_id, user, "Conversation")
    saved = saved_ids(db, user.id)
    return ConversationDetail(id=row.id, title=row.title, updated_at=row.updated_at,
                              messages=[message_out(db, m, saved) for m in row.messages])


@router.delete("/{conversation_id}")
def delete_conversation(conversation_id: uuid.UUID, user: CurrentUser, db: Db) -> Ok:
    db.delete(owned(db, ChatConversation, conversation_id, user, "Conversation"))
    db.commit()
    return Ok()


@router.post("", status_code=201)
def send(body: ChatIn, user: AiUser, db: Db) -> ConversationDetail:
    """Returns the conversation with only the two new messages. Nothing is stored if the answer fails."""
    stylist.require_ai()
    convo = owned(db, ChatConversation, body.conversation_id, user, "Conversation") if body.conversation_id else None
    history = [{"role": m.role, "content": m.content} for m in (convo.messages if convo else [])][-HISTORY:]
    member = member_context(db, user)
    products = db.scalars(select(Product).where(Product.is_active).order_by(Product.updated_at.desc()).limit(60)).all()
    catalogue, refs = catalogue_context(list(products))

    with metered(db, user, "chat", "anthropic", get_settings().anthropic_model) as meter:
        reply = stylist.chat(member.text, catalogue, history, body.message, meter)
        if convo is None:
            convo = ChatConversation(user_id=user.id, title=body.message[:80])
            db.add(convo)
            db.flush()
        rec = None
        if reply.outfits:
            rec = store_ideas(db, user.id, "From your chat", "chat", {"question": body.message}, reply.outfits,
                              member.wardrobe)
        question = ChatMessage(conversation_id=convo.id, role="user", content=body.message, product_ids=[])
        db.add(question)
        db.flush()
        answer = ChatMessage(
            conversation_id=convo.id, role="assistant", content=reply.message,
            recommendation_id=rec.id if rec else None,
            product_ids=[str(refs[r].id) for r in reply.product_refs if r in refs][:6],
        )
        db.add(answer)
        convo.updated_at = func.now()
        db.commit()
    for row in (convo, question, answer):
        db.refresh(row)
    return ConversationDetail(id=convo.id, title=convo.title, updated_at=convo.updated_at,
                              messages=[message_out(db, question, set()), message_out(db, answer, set())])
