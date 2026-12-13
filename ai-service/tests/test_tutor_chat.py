"""Тести /ai/v1/chat: кнопки-підказки і задача на тему розмови. Запуск з ai-service: pytest -q

LLM не викликається: complete підмінено й записує, що саме пішло в модель.
"""

import json
import os
import sys
from pathlib import Path

os.environ.update(AI_KEY="test", LLM_BASE_URL="http://llm.invalid", MODELS="m", INTERNAL_KEY="k")
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

import app.actions.check as check  # noqa: E402
import app.actions.explain as explain  # noqa: E402
import app.actions.practice as practice  # noqa: E402
import app.graph as graph  # noqa: E402
import app.llm as llm  # noqa: E402
from app import chips  # noqa: E402
from app.config import settings  # noqa: E402
from app.main import app  # noqa: E402

H = {"X-Internal-Key": "k"}

# Вільний чат без уроку (як на скріні): пояснили силу Архімеда, учень тисне «До практики».
ARCHIMEDES = [
    {"role": "user", "text": "Що таке сила Архімеда?"},
    {
        "role": "assistant",
        "text": "Сила Архімеда діє на тіла в рідині або газі, напрямлена вгору і дорівнює "
        "вазі витісненої рідини. Чому дерев'яний брусок плаває, а металева кулька тоне?",
    },
]

TASK = {
    "task_id": "g-abc123",
    "question": "Брусок об'ємом 0,002 м³ повністю занурили у воду. Яка сила Архімеда?",
    "answer_type": "number",
    "answer": "20",
    "difficulty": 2,
    "hints": ["Яка формула сили Архімеда?", "F = ρ·g·V", "Підстав ρ = 1000, g = 10"],
    "common_mistakes": [],
}


@pytest.fixture
def client():
    return TestClient(app, raise_server_exceptions=False)


@pytest.fixture
def llm_calls(monkeypatch):
    """Підміняє LLM: повертає задачу про силу Архімеда і записує всі виклики."""
    calls = []

    def fake_complete(system, user, *, history=None, **kwargs):
        items = [h.model_dump() if hasattr(h, "model_dump") else h for h in history or []]
        calls.append({"system": system, "user": user, "history": items})
        if "JSON" in system:
            return json.dumps({k: TASK[k] for k in ("question", "answer_type", "answer", "hints")})
        return "Пояснення."

    monkeypatch.setattr(settings, "MOCK_LLM", False)
    # complete імпортовано в модулі дій напряму, тож підміняємо й там
    for module in (llm, practice, explain, check):
        monkeypatch.setattr(module, "complete", fake_complete)
    # ML-роутер (torch) у тестах не потрібен: якщо його викличуть — тест упаде
    async def no_router(**kwargs):
        raise AssertionError("ML router must not be called for suggestion chips")

    monkeypatch.setattr(graph, "route_intent", no_router)
    return calls


def chat(client, **body):
    body.setdefault("grade", 7)
    r = client.post("/ai/v1/chat", json=body, headers=H)
    assert r.status_code == 200, r.text
    return r.json()


def test_practice_chip_in_free_chat_uses_conversation_topic(client, llm_calls):
    out = chat(client, message=chips.TO_PRACTICE, history=ARCHIMEDES)

    assert out["intent"] == "practice"
    assert out["task"]["question"] == TASK["question"]
    call = llm_calls[-1]
    # модель бачить розмову про Архімеда і явну вимогу триматися її теми
    assert "Архімеда" in call["user"]
    # розмова йде текстом в одному повідомленні, а не окремими репліками чату (модель тоді
    # продовжує писати текстом замість JSON)
    assert call["history"] == []
    assert "з попередньої розмови" in call["system"]
    assert "загальний" not in call["system"]
    # текст кнопки не передається як побажання до задачі
    assert "До практики" not in call["user"]


def test_new_task_reply_does_not_repeat_question(client, llm_calls):
    out = chat(client, message=chips.TO_PRACTICE, history=ARCHIMEDES)
    # умову показує картка задачі на фронтенді (task.question)
    assert TASK["question"] not in out["reply"]
    assert out["reply"].startswith("Тримай задачу")


def test_practice_with_lesson_topic_keeps_topic(client, llm_calls):
    out = chat(
        client,
        action="practice",
        subject="Фізика",
        topic="Сила Архімеда",
        topic_id="phys-7-arch",
        history=ARCHIMEDES,
    )
    call = llm_calls[-1]
    assert "«Фізика»" in call["system"] and "«Сила Архімеда»" in call["system"]
    assert call["history"] == []  # тема з уроку, історія для генерації не потрібна
    assert "«Сила Архімеда»" in out["reply"]


def test_hint_chip_gives_hint_for_open_task(client, llm_calls):
    out = chat(client, message=chips.HINT, history=ARCHIMEDES, task=TASK, hints_used=0)
    assert out["intent"] == "practice"
    assert out["reply"] == "Підказка 1: Яка формула сили Архімеда?"
    assert out["hints_used"] == 1


def test_solution_chip_shows_solution(client, llm_calls):
    out = chat(client, message=chips.SOLUTION, history=ARCHIMEDES, task=TASK, hints_used=0)
    assert out["reply"].startswith("Розв'язок:")
    assert out["hints_used"] == 3


def test_answer_chip_is_not_checked_as_answer(client, llm_calls):
    out = chat(client, message=chips.ANSWER, history=ARCHIMEDES, task=TASK, hints_used=1)
    assert out["check_result"] is None
    assert out["task"]["task_id"] == TASK["task_id"]
    assert out["hints_used"] == 1
    assert llm_calls == []  # без звернення до моделі


def test_deeper_chip_continues_conversation(client, llm_calls):
    out = chat(client, message=chips.DEEPER, history=ARCHIMEDES)
    assert out["intent"] == "explain"
    call = llm_calls[-1]
    assert "глибше" in call["user"] and "Копати" not in call["user"]
    assert any("Архімеда" in h["text"] for h in call["history"])


@pytest.mark.parametrize(
    "text, action",
    [
        ("✍️ До практики", "new_task"),
        ("до практики", "new_task"),
        ("🔄 Пройти ще раз", "new_task"),
        ("📖 Показати розв’язок", "solution"),
        ("✅ Відповісти", "answer"),
        ("⛏️ Копати глибше", "explain"),
        ("42", None),
        ("Що таке дріб?", None),
    ],
)
def test_chip_action(text, action):
    assert chips.chip_action(text) == action


# Відкрита стара задача (м'яч і похідна), а учень у вільному чаті питає про інше: раніше
# ML-роутер віддавав це в practice, і учень отримував «Розв'язок:» до старої задачі.
BALL = {
    "task_id": "g-ball01",
    "question": "Який знак має похідна швидкості м'яча, коли він летить вгору і вниз?",
    "answer_type": "text",
    "answer": "вгору: від'ємна, вниз: додатна",
    "difficulty": 2,
    "hints": ["h1", "h2", "h3"],
    "common_mistakes": [],
}


def test_new_question_with_open_task_is_explained_not_solved(client, llm_calls):
    out = chat(client, message="Як знайти периметр?", task=BALL, hints_used=3)
    assert out["intent"] == "explain"
    assert not out["reply"].startswith("Розв'язок")
    assert "периметр" in llm_calls[-1]["user"]


def test_request_for_new_task_replaces_open_task(client, llm_calls):
    out = chat(client, message="Дай задачу на периметр прямокутника", task=BALL, hints_used=2)
    assert out["intent"] == "practice"
    assert out["task"]["task_id"] != BALL["task_id"]  # нова задача, а не підказка до старої
    assert out["hints_used"] == 0
    assert "периметр" in llm_calls[-1]["user"]


def test_hint_request_in_words_gives_hint(client, llm_calls):
    out = chat(client, message="Можна підказку?", task=BALL, hints_used=0)
    assert out["reply"] == "Підказка 1: h1"


@pytest.mark.parametrize(
    "text, has_task, action",
    [
        ("Як знайти периметр?", True, "explain"),
        ("Що таке фотосинтез", False, "explain"),
        ("Дай задачу на дроби", True, "new_task"),
        ("Хочу ще одну задачу", False, "new_task"),
        ("Не розумію цю задачу, поясни ще раз", True, None),
        ("Можна підказку?", True, "hint"),
        ("Покажи розв'язок", True, "solution"),
        ("Чи правильно 20?", True, None),  # число в питанні — вирішує роутер
        ("42", True, "check"),
        ("12 см", True, "check"),
        ("Відповідь: 3/4", True, "check"),
        ("42", False, None),
        ("✍️ До практики", True, None),  # кнопки розбирає chip_action
    ],
)
def test_free_text_action(text, has_task, action):
    assert chips.free_text_action(text, has_task) == action


def test_practice_chip_with_old_solved_task_gives_new_task(client, llm_calls):
    """Скрін: стара задача про м'яч (розв'язок уже показано), пояснили периметр, учень тисне
    «До практики» — раніше приходив «Розв'язок:» до задачі про м'яч."""
    history = [
        {"role": "user", "text": "Як знайти периметр?"},
        {"role": "assistant", "text": "Щоб знайти периметр, додай довжини всіх сторін фігури."},
    ]
    out = chat(client, message=chips.TO_PRACTICE, history=history, task=BALL, hints_used=3)
    assert out["intent"] == "practice"
    assert not out["reply"].startswith("Розв'язок")
    assert out["task"]["task_id"] != BALL["task_id"]
    assert out["hints_used"] == 0
    assert "периметр" in llm_calls[-1]["user"]


def test_hint_chip_still_works_for_open_task(client, llm_calls):
    out = chat(client, message=chips.HINT, task=BALL, hints_used=1)
    assert out["reply"] == "Підказка 2: h2"


# Скрін: периметр трикутника 3, 4, 5 → учень пише «12», а LLM відповідала «не врахував гіпотенузу»
TRIANGLE = {
    "task_id": "g-tri345",
    "question": "Знайдіть периметр прямокутного трикутника з катетами 3 см і 4 см та гіпотенузою 5 см.",
    "answer_type": "number",
    "answer": "12",
    "difficulty": 1,
    "hints": ["h1", "h2", "h3"],
    "common_mistakes": [],
}


def test_correct_number_answer_is_accepted_without_llm(client, llm_calls):
    out = chat(client, message="12", task=TRIANGLE, hints_used=0)
    assert out["intent"] == "check"
    assert out["check_result"]["correct"] is True
    assert out["check_result"]["method"] == "code"
    assert llm_calls == []  # вердикт поставив код, модель не могла «передумати»


def test_wrong_number_answer_gets_llm_feedback_with_fixed_verdict(client, llm_calls):
    out = chat(client, message="7", task=TRIANGLE, hints_used=0)
    assert out["check_result"]["correct"] is False
    assert out["check_result"]["method"] == "code"
    call = llm_calls[-1]
    assert "НЕПРАВИЛЬНА" in call["system"] and "Відповідь учня: 7" in call["user"]
