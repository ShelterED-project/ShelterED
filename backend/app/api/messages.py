"""Повідомлення батьків з вчителями та адміністрацією школи (`app/services/messages.py`).

Розмова — один з батьків ↔ вчитель або ↔ спільна скринька адміністрації школи. Учень доступу
не має (403). Чужа розмова чи недоступний адресат — 404, щоб не розкривати їхнього існування.
"""

import datetime as dt
import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, Query, Response, status

from app.api.deps import Limiter, Session, SettingsDep, require_roles
from app.api.stub import example_of
from app.core.rate_limit import enforce, rule
from app.models.school import User
from app.schemas.errors import ErrorResponse
from app.schemas.messages import ContactsOut, ConversationOut, MessageIn, MessageOut, UnreadOut
from app.services import messages as service

router = APIRouter(tags=["messages"])

ACCESS = {
    401: {"model": ErrorResponse, "description": "Не автентифіковано"},
    403: {"model": ErrorResponse, "description": "Недостатньо прав (учень)"},
}
NOT_FOUND = {404: {"model": ErrorResponse, "description": "Розмову чи адресата не знайдено"}}

Correspondent = Annotated[User, Depends(require_roles("parent", "teacher", "admin"))]


@router.get(
    "/conversations",
    response_model=list[ConversationOut],
    responses={200: {"description": "Розмови, нові зверху"}, **ACCESS},
)
async def list_conversations(user: Correspondent, session: Session) -> list[ConversationOut]:
    """Розмови користувача: батьки — свої, вчитель — свої з батьками учнів своїх класів,
    адміністрація — спільна скринька школи. З кількістю непрочитаних повідомлень."""
    return await service.list_conversations(session, user)


@router.get(
    "/conversations/{conversation_id}/messages",
    response_model=list[MessageOut],
    responses={200: {"description": "Повідомлення від нових до старих"}, **ACCESS, **NOT_FOUND},
)
async def list_messages(
    conversation_id: uuid.UUID,
    user: Correspondent,
    session: Session,
    before: Annotated[
        dt.datetime | None, Query(description="Лише повідомлення, старші за цей час")
    ] = None,
    limit: Annotated[int, Query(ge=1, le=100)] = 50,
) -> list[MessageOut]:
    conv = await service.get_conversation(session, user, conversation_id)
    return await service.list_messages(session, user, conv, before, limit)


@router.post(
    "/messages",
    response_model=MessageOut,
    responses={
        200: example_of(MessageOut),
        **ACCESS,
        **NOT_FOUND,
        409: {"model": ErrorResponse, "description": "MESSAGE_ID_CONFLICT: id уже зайнятий"},
        429: {"model": ErrorResponse, "description": "RATE_LIMITED: забагато повідомлень"},
    },
)
async def send_message(
    body: MessageIn,
    user: Correspondent,
    session: Session,
    settings: SettingsDep,
    limiter: Limiter,
) -> MessageOut:
    """Надсилає повідомлення; розмову сервер знаходить або створює сам.

    Батьки вказують `teacher_id` (вчитель класу дитини) або `school_id` (адміністрація школи
    дитини), вчитель і адміністрація — `parent_id`. Ідемпотентно: повтор з тим самим `id`
    повертає збережене повідомлення без витрати ліміту; `id` іншого автора — 409."""
    replay = await service.find_replay(session, user, body)
    if replay is not None:
        return replay
    await enforce(
        limiter,
        [
            rule(
                "messages",
                str(user.id),
                settings.rate_limit_messages,
                settings.rate_limit_messages_window_s,
            )
        ],
    )
    return await service.send(session, user, body)


@router.post(
    "/conversations/{conversation_id}/read",
    status_code=status.HTTP_204_NO_CONTENT,
    responses={**ACCESS, **NOT_FOUND},
)
async def mark_read(conversation_id: uuid.UUID, user: Correspondent, session: Session) -> Response:
    """Позначає розмову прочитаною до цього моменту (для поточного користувача)."""
    conv = await service.get_conversation(session, user, conversation_id)
    await service.mark_read(session, user, conv)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get(
    "/messages/unread",
    response_model=UnreadOut,
    responses={200: example_of(UnreadOut), **ACCESS},
)
async def unread(user: Correspondent, session: Session) -> UnreadOut:
    """Кількість розмов із непрочитаними повідомленнями (дзвіночок)."""
    return UnreadOut(conversations=await service.unread_conversations(session, user))


@router.get(
    "/messages/contacts",
    response_model=ContactsOut,
    responses={200: example_of(ContactsOut), **ACCESS},
)
async def contacts(user: Correspondent, session: Session) -> ContactsOut:
    """Кому можна почати писати: батькам — вчителі класів дітей і адміністрація їхньої школи,
    вчителю — батьки учнів своїх класів, адміністрації — батьки учнів школи."""
    return await service.contacts(session, user)
