"""Повідомлення батьків з вчителями та адміністрацією школи (docs/superpowers/specs/
2026-12-01-parent-messaging-design.md)."""

import datetime as dt
import uuid
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.models.messages import MESSAGE_MAX_CHARS

CONVERSATION_ID = "0192f0a0-0000-7000-8000-000000000c01"
MESSAGE_ID = "0192f0a0-0000-7000-8000-000000000d01"
TEACHER_ID = "0192f0a0-0000-7000-8000-0000000000aa"
PARENT_ID = "0192f0a0-0000-7000-8000-0000000000bb"
SCHOOL_ID = "0192f0a0-0000-7000-8000-000000000010"

ConversationKind = Literal["teacher", "admin"]
AuthorRole = Literal["parent", "teacher", "admin"]

_CHILD = {"name": "Марія Бондаренко", "class_name": "5-А"}
_MESSAGE = {
    "id": MESSAGE_ID,
    "conversation_id": CONVERSATION_ID,
    "author_id": TEACHER_ID,
    "author_name": "Ірина Коваленко",
    "author_role": "teacher",
    "is_mine": False,
    "body": "Добрий день! Марія сьогодні добре працювала на уроці в укритті.",
    "created_at": "2026-12-08T10:15:02Z",
}


class MessageIn(BaseModel):
    """Нове повідомлення. Адресат — рівно одне поле: батьки пишуть вчителю (`teacher_id`) або
    адміністрації школи (`school_id`), вчитель і адміністрація — батькам (`parent_id`)."""

    model_config = ConfigDict(
        json_schema_extra={
            "examples": [
                {
                    "id": MESSAGE_ID,
                    "body": "Добрий день! Маю питання щодо уроку.",
                    "teacher_id": TEACHER_ID,
                }
            ]
        }
    )

    id: uuid.UUID = Field(description="UUID повідомлення від клієнта; повтор не створює дубля")
    body: str = Field(min_length=1, max_length=MESSAGE_MAX_CHARS)
    parent_id: uuid.UUID | None = None
    teacher_id: uuid.UUID | None = None
    school_id: uuid.UUID | None = None

    @field_validator("body", mode="before")
    @classmethod
    def strip_body(cls, value: object) -> object:
        return value.strip() if isinstance(value, str) else value

    @model_validator(mode="after")
    def one_recipient(self) -> "MessageIn":
        given = [f for f in (self.parent_id, self.teacher_id, self.school_id) if f is not None]
        if len(given) != 1:
            raise ValueError("Exactly one of parent_id, teacher_id, school_id is required")
        return self


class MessageOut(BaseModel):
    model_config = ConfigDict(json_schema_extra={"examples": [_MESSAGE]})

    id: uuid.UUID
    conversation_id: uuid.UUID
    author_id: uuid.UUID
    author_name: str
    author_role: AuthorRole
    is_mine: bool
    body: str
    created_at: dt.datetime


class ChildRef(BaseModel):
    name: str
    class_name: str | None


class Counterpart(BaseModel):
    """Співрозмовник: для батьків — вчитель або школа (адміністрація), для персоналу — батьки."""

    kind: Literal["teacher", "school", "parent"]
    id: uuid.UUID
    name: str


class ConversationOut(BaseModel):
    model_config = ConfigDict(
        json_schema_extra={
            "examples": [
                {
                    "id": CONVERSATION_ID,
                    "kind": "teacher",
                    "counterpart": {"kind": "teacher", "id": TEACHER_ID, "name": "Ірина Коваленко"},
                    "children": [_CHILD],
                    "last_message": _MESSAGE,
                    "last_message_at": "2026-12-08T10:15:02Z",
                    "unread_count": 1,
                }
            ]
        }
    )

    id: uuid.UUID
    kind: ConversationKind
    counterpart: Counterpart
    children: list[ChildRef] = Field(description="Діти батьків, повʼязані з цією розмовою")
    last_message: MessageOut | None
    last_message_at: dt.datetime
    unread_count: int


class UnreadOut(BaseModel):
    model_config = ConfigDict(json_schema_extra={"examples": [{"conversations": 2}]})

    conversations: int = Field(description="Скільки розмов мають непрочитані повідомлення")


class TeacherContact(BaseModel):
    teacher_id: uuid.UUID
    name: str
    children: list[ChildRef]


class SchoolContact(BaseModel):
    school_id: uuid.UUID
    name: str


class ParentContact(BaseModel):
    parent_id: uuid.UUID
    name: str
    children: list[ChildRef]


class ContactsOut(BaseModel):
    """Кому можна почати писати. Батькам — `teachers` і `schools`, персоналу — `parents`."""

    model_config = ConfigDict(
        json_schema_extra={
            "examples": [
                {
                    "teachers": [
                        {"teacher_id": TEACHER_ID, "name": "Ірина Коваленко", "children": [_CHILD]}
                    ],
                    "schools": [{"school_id": SCHOOL_ID, "name": "Ліцей № 1"}],
                    "parents": [],
                }
            ]
        }
    )

    teachers: list[TeacherContact] = []
    schools: list[SchoolContact] = []
    parents: list[ParentContact] = []
