"""Повідомлення батьків з вчителями та адміністрацією: права, ідемпотентність, непрочитане,
валідація, ліміт, контакти."""

import asyncio
import uuid

import pytest
from conftest import auth_header
from sqlalchemy import delete, func, select

from app.models.messages import Conversation, Message
from app.models.school import ClassMembership

pytestmark = pytest.mark.anyio


async def send(client, user, **body):
    body.setdefault("id", str(uuid.uuid4()))
    body.setdefault("body", "Добрий день!")
    for key in ("parent_id", "teacher_id", "school_id"):
        if key in body:
            body[key] = str(body[key])
    return await client.post("/messages", json=body, headers=auth_header(user))


async def unread(client, user) -> int:
    r = await client.get("/messages/unread", headers=auth_header(user))
    assert r.status_code == 200, r.text
    return r.json()["conversations"]


async def conversations(client, user) -> list[dict]:
    r = await client.get("/conversations", headers=auth_header(user))
    assert r.status_code == 200, r.text
    return r.json()


async def count(db, model) -> int:
    return await db.scalar(select(func.count()).select_from(model))


# ---------- права ----------


async def test_parent_writes_teacher_of_child_class(client, world) -> None:
    r = await send(client, world.parent_a, teacher_id=world.teacher_a.id, body="  Питання  ")
    assert r.status_code == 200, r.text
    data = r.json()
    assert data["body"] == "Питання"
    assert data["is_mine"] is True
    assert data["author_role"] == "parent"

    [conv] = await conversations(client, world.teacher_a)
    assert conv["id"] == data["conversation_id"]
    assert conv["counterpart"] == {
        "kind": "parent",
        "id": str(world.parent_a.id),
        "name": "Марія",
    }
    assert conv["children"] == [{"name": "Іван Петренко", "class_name": "7-А"}]
    assert conv["unread_count"] == 1


@pytest.mark.parametrize(
    "recipient",
    [
        lambda w: {"teacher_id": w.teacher_b.id},  # вчитель іншого класу
        lambda w: {"teacher_id": w.admin.id},  # не вчитель
        lambda w: {"school_id": w.other_school.id},  # школа, де немає дітей
    ],
)
async def test_parent_cannot_write_outside_children(client, world, recipient) -> None:
    r = await send(client, world.parent_a, **recipient(world))
    assert r.status_code == 404, r.text


async def test_parent_without_children_cannot_write(client, world) -> None:
    r = await send(client, world.parent_free, school_id=world.school.id)
    assert r.status_code == 404, r.text


async def test_teacher_writes_only_parents_of_own_students(client, world) -> None:
    assert (await send(client, world.teacher_a, parent_id=world.parent_a.id)).status_code == 200
    assert (await send(client, world.teacher_b, parent_id=world.parent_a.id)).status_code == 404
    assert (await send(client, world.teacher_a, parent_id=world.parent_free.id)).status_code == 404


async def test_admin_writes_parents_of_own_school(client, world) -> None:
    r = await send(client, world.admin, parent_id=world.parent_a.id)
    assert r.status_code == 200, r.text
    assert (await send(client, world.other_admin, parent_id=world.parent_a.id)).status_code == 404

    [conv] = await conversations(client, world.parent_a)
    assert conv["kind"] == "admin"
    assert conv["counterpart"]["kind"] == "school"
    assert conv["counterpart"]["id"] == str(world.school.id)
    assert conv["last_message"]["author_role"] == "admin"


async def test_student_has_no_access(client, world) -> None:
    headers = auth_header(world.student_a)
    assert (await client.get("/conversations", headers=headers)).status_code == 403
    assert (await client.get("/messages/unread", headers=headers)).status_code == 403
    r = await send(client, world.student_a, teacher_id=world.teacher_a.id)
    assert r.status_code == 403


async def test_foreign_conversation_is_not_found(client, world, factory) -> None:
    conv_id = (await send(client, world.parent_a, teacher_id=world.teacher_a.id)).json()[
        "conversation_id"
    ]
    other_parent = await factory.parent_of(world.student_a)
    for user in (other_parent, world.teacher_b, world.admin):
        headers = auth_header(user)
        r = await client.get(f"/conversations/{conv_id}/messages", headers=headers)
        assert r.status_code == 404, (user.role, r.text)
        r = await client.post(f"/conversations/{conv_id}/read", headers=headers)
        assert r.status_code == 404
    # Мама й тато мають кожен свою розмову: другий з батьків її не бачить.
    assert await conversations(client, other_parent) == []


async def test_admin_does_not_see_teacher_conversations(client, world) -> None:
    await send(client, world.parent_a, teacher_id=world.teacher_a.id)
    assert await conversations(client, world.admin) == []
    assert await unread(client, world.admin) == 0


async def test_teacher_loses_access_when_child_leaves_class(client, world, db_session) -> None:
    conv_id = (await send(client, world.parent_a, teacher_id=world.teacher_a.id)).json()[
        "conversation_id"
    ]
    await db_session.execute(
        delete(ClassMembership).where(ClassMembership.user_id == world.student_a.id)
    )
    await db_session.flush()

    headers = auth_header(world.teacher_a)
    assert await conversations(client, world.teacher_a) == []
    r = await client.get(f"/conversations/{conv_id}/messages", headers=headers)
    assert r.status_code == 404
    # Історія лишається в батьків.
    assert len(await conversations(client, world.parent_a)) == 1


# ---------- ідемпотентність ----------


async def test_resend_same_id_returns_same_message(client, world, db_session) -> None:
    message_id = str(uuid.uuid4())
    r1 = await send(client, world.parent_a, teacher_id=world.teacher_a.id, id=message_id)
    r2 = await send(client, world.parent_a, teacher_id=world.teacher_a.id, id=message_id)
    assert r1.status_code == r2.status_code == 200
    assert r1.json() == r2.json()
    assert await count(db_session, Message) == 1
    assert await count(db_session, Conversation) == 1


async def test_same_id_from_another_author_conflicts(client, world) -> None:
    message_id = str(uuid.uuid4())
    await send(client, world.parent_a, teacher_id=world.teacher_a.id, id=message_id)
    r = await send(client, world.teacher_a, parent_id=world.parent_a.id, id=message_id)
    assert r.status_code == 409
    assert r.json()["error"]["code"] == "MESSAGE_ID_CONFLICT"


async def test_both_sides_share_one_conversation(client, world) -> None:
    a = await send(client, world.parent_a, teacher_id=world.teacher_a.id)
    b = await send(client, world.teacher_a, parent_id=world.parent_a.id)
    assert a.json()["conversation_id"] == b.json()["conversation_id"]


async def test_parallel_first_messages_create_one_conversation(committed) -> None:
    f = committed.factory
    school = await f.school()
    klass = await f.klass(school)
    teacher = await f.teacher(school, klass)
    parent = await f.parent_of(await f.student(klass))
    await committed.session.commit()

    r1, r2 = await asyncio.gather(
        send(committed.client, parent, teacher_id=teacher.id),
        send(committed.client, teacher, parent_id=parent.id),
    )
    assert r1.status_code == r2.status_code == 200, (r1.text, r2.text)
    assert r1.json()["conversation_id"] == r2.json()["conversation_id"]
    async with committed.maker() as db:
        assert await count(db, Conversation) == 1
        assert await count(db, Message) == 2


# ---------- непрочитане ----------


async def test_unread_counts_only_foreign_messages_until_read(client, world) -> None:
    conv_id = (await send(client, world.parent_a, teacher_id=world.teacher_a.id)).json()[
        "conversation_id"
    ]
    assert await unread(client, world.parent_a) == 0
    assert await unread(client, world.teacher_a) == 1

    r = await client.post(f"/conversations/{conv_id}/read", headers=auth_header(world.teacher_a))
    assert r.status_code == 204
    assert await unread(client, world.teacher_a) == 0

    await send(client, world.teacher_a, parent_id=world.parent_a.id, body="Відповідь")
    assert await unread(client, world.teacher_a) == 0
    assert await unread(client, world.parent_a) == 1
    [conv] = await conversations(client, world.parent_a)
    assert conv["unread_count"] == 1
    assert conv["last_message"]["body"] == "Відповідь"


async def test_unread_is_per_conversation(client, world, factory) -> None:
    """#55: прочитана розмова не скидає непрочитане в іншій, і дві прочитані не дають 500."""
    second_parent = await factory.parent_of(world.student_a)
    ids = [
        (await send(client, parent, teacher_id=world.teacher_a.id)).json()["conversation_id"]
        for parent in (world.parent_a, second_parent)
    ]
    assert await unread(client, world.teacher_a) == 2

    headers = auth_header(world.teacher_a)
    await client.post(f"/conversations/{ids[0]}/read", headers=headers)
    assert await unread(client, world.teacher_a) == 1
    counts = {c["id"]: c["unread_count"] for c in await conversations(client, world.teacher_a)}
    assert counts == {ids[0]: 0, ids[1]: 1}

    await client.post(f"/conversations/{ids[1]}/read", headers=headers)
    assert await unread(client, world.teacher_a) == 0
    assert all(c["unread_count"] == 0 for c in await conversations(client, world.teacher_a))


async def test_admin_inbox_unread_is_per_admin(client, world, factory) -> None:
    second_admin = await factory.adult("admin", world.school, "Друга")
    r = await send(client, world.parent_a, school_id=world.school.id)
    conv_id = r.json()["conversation_id"]
    assert await unread(client, world.admin) == 1
    assert await unread(client, second_admin) == 1

    await client.post(f"/conversations/{conv_id}/read", headers=auth_header(world.admin))
    assert await unread(client, world.admin) == 0
    assert await unread(client, second_admin) == 1

    # Відповідь одного адміністратора бачать усі: вона в тій самій розмові.
    await send(client, second_admin, parent_id=world.parent_a.id)
    [conv] = await conversations(client, world.admin)
    assert conv["last_message"]["author_name"] == "Друга"


# ---------- читання ----------


async def test_messages_page_newest_first(client, world) -> None:
    for n in range(3):
        r = await send(client, world.parent_a, teacher_id=world.teacher_a.id, body=f"#{n}")
    conv_id = r.json()["conversation_id"]
    headers = auth_header(world.teacher_a)
    page = (await client.get(f"/conversations/{conv_id}/messages?limit=2", headers=headers)).json()
    assert [m["body"] for m in page] == ["#2", "#1"]
    assert all(m["is_mine"] is False for m in page)
    older = await client.get(
        f"/conversations/{conv_id}/messages",
        params={"before": page[-1]["created_at"]},
        headers=headers,
    )
    assert [m["body"] for m in older.json()] == ["#0"]


# ---------- валідація й ліміт ----------


@pytest.mark.parametrize(
    "body",
    [
        {"body": ""},
        {"body": "   "},
        {"body": "я" * 2001},
    ],
)
async def test_invalid_body(client, world, body) -> None:
    r = await send(client, world.parent_a, teacher_id=world.teacher_a.id, **body)
    assert r.status_code == 422, r.text


async def test_recipient_must_be_exactly_one(client, world) -> None:
    assert (await send(client, world.parent_a)).status_code == 422
    r = await send(client, world.parent_a, teacher_id=world.teacher_a.id, school_id=world.school.id)
    assert r.status_code == 422


async def test_recipient_must_fit_role(client, world) -> None:
    r = await send(client, world.parent_a, parent_id=world.parent_a.id)
    assert r.status_code == 422
    r = await send(client, world.teacher_a, teacher_id=world.teacher_a.id)
    assert r.status_code == 422


async def test_rate_limit(client, world) -> None:
    for _ in range(20):
        r = await send(client, world.parent_a, teacher_id=world.teacher_a.id)
        assert r.status_code == 200
    r = await send(client, world.parent_a, teacher_id=world.teacher_a.id)
    assert r.status_code == 429
    assert r.json()["error"]["code"] == "RATE_LIMITED"


# ---------- контакти ----------


async def test_parent_contacts(client, world) -> None:
    r = await client.get("/messages/contacts", headers=auth_header(world.parent_a))
    assert r.status_code == 200
    data = r.json()
    assert [t["teacher_id"] for t in data["teachers"]] == [str(world.teacher_a.id)]
    assert data["teachers"][0]["children"] == [{"name": "Іван Петренко", "class_name": "7-А"}]
    assert data["schools"] == [{"school_id": str(world.school.id), "name": "Школа 1"}]
    assert data["parents"] == []


async def test_staff_contacts(client, world, factory) -> None:
    parent_b = await factory.parent_of(world.student_b)

    teacher = (await client.get("/messages/contacts", headers=auth_header(world.teacher_a))).json()
    assert [p["parent_id"] for p in teacher["parents"]] == [str(world.parent_a.id)]

    admin = (await client.get("/messages/contacts", headers=auth_header(world.admin))).json()
    assert {p["parent_id"] for p in admin["parents"]} == {str(world.parent_a.id), str(parent_b.id)}

    other = (await client.get("/messages/contacts", headers=auth_header(world.other_admin))).json()
    assert other["parents"] == []
