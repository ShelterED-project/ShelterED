# app/actions/check.py
import asyncio
import random
from functools import partial
from typing import Any, Dict

from app.checkers import check_closed
from app.llm import LLMError, complete, complete_json
from app.ocr import call_rukopys_ocr
from app.schemas import CheckResult, ChatRequest, ChatResponse, IntentEnum

RUBRIC = """Ти — Mamay — мудрий, підтримуючий та справедливий український вчитель.
Проаналізуй розв'язання учня {grade} класу (предмет «{subject}», тема «{topic}»), яке було розпізнане з його зошита.

Твоє завдання:
1. Перевірити правильність усіх обчислень, виразів або логічних висновків у тексті.
2. Якщо є помилка, м'яко вкажи, у якому саме виразі чи кроці учень припустився хиби (НЕ називай одразу готову відповідь, а підштовхни до правильного розв'язку).
3. Якщо все правильно — похвали учня!

Поверни ВАЛІДНИЙ JSON (без маркерів типу ```json) у такому форматі:
{{
  "score": число від 0.0 до 1.0 (1.0 — усе вірно, 0.0 — суттєві помилки), 
  "error_type": "короткий код помилки (наприклад, calculation_error, logic_error) або null",
  "comment": "1–2 розгорнутих, доброзичливих речення українською від Mamay: що зроблено добре і де варто перевірити себе."
}}"""

def _expected(task: Dict[str, Any] | None) -> str:
    task = task or {}
    return str(task.get("answer") or task.get("expected_answer") or "").strip()


def _mock_result(req: ChatRequest, student_answer: str) -> Dict[str, Any]:
    """MOCK_LLM: детерміновано порівнює відповідь з еталоном (для тестів і заглушок)."""
    expected = _expected(req.task)
    norm = lambda v: v.lower().replace(" ", "").replace(",", ".")
    ok = bool(expected) and norm(expected) in norm(student_answer)
    return {
        "score": 1.0 if ok else 0.0,
        "error_type": None if ok else "wrong_answer",
        "comment": "[MOCK] Правильно!" if ok else "[MOCK] Є помилка, перевір обчислення.",
    }


def _finalize(data: Dict[str, Any]) -> None:
    score = float(data.get("score", 0.0))
    data["score"] = max(0.0, min(1.0, score))
    data.setdefault("error_type", None)
    data["comment"] = str(data.get("comment") or "").strip() or "Mamay перевірив роботу. Продовжуй у тому ж дусі!"

async def run(req: ChatRequest) -> ChatResponse:
    # 1. Розпізнаємо текст із фотографії зошита через Rukopys OCR
    student_answer = ""
    if req.image_base64:
        student_answer = await call_rukopys_ocr(req.image_base64)
    elif req.message:
        student_answer = req.message

    if not student_answer.strip():
        return ChatResponse(
            reply="Не вдалося розпізнати текст на фото. Спробуй зробити чіткіший знімок зошита!",
            intent=IntentEnum.check,
            topic_id=req.topic_id,
            task=req.task,
            hints_used=req.hints_used,
            check_result=CheckResult(correct=False, score=0.0, error_type="no_answer", method="llm")
        )

    # 2. Закриту відповідь (число, дріб, варіант) перевіряє код: LLM на коротке «12» інколи
    #    вигадує помилку, хоча відповідь правильна.
    if not req.image_base64:
        verdict = check_closed(req.task, student_answer)
        if verdict is not None:
            return await asyncio.to_thread(_code_verdict, req, student_answer, verdict)

    # 3. Формуємо системний та користувацький промпт; еталон даємо моделі, але не учню
    system_prompt = RUBRIC.format(
        grade=req.grade or "не вказано", 
        subject=req.subject or "Загальний предмет", 
        topic=req.topic or "Обчислення та завдання з зошита"
    )

    question = str((req.task or {}).get("question") or "").strip()
    expected = _expected(req.task)
    user_prompt = (
        (f"Умова завдання:\n{question}\n\n" if question else "")
        + (f"Правильна відповідь (лише для перевірки, учню її не називай): {expected}\n\n" if expected else "")
        + f"Розпізнаний рукописний текст із зошита учня:\n"
        f"\"\"\"\n{student_answer}\n\"\"\"\n\n"
        f"Проаналізуй цей текст та оціни правильність виконуваних завдань."
    )

    # 4. Модель — MODEL_EXPLAIN (у .env можна вказати MamayLM-Gemma-3-27B-IT-v2.0).
    #    complete_json: таймаут, один повтор, LLMError → 503, MOCK_LLM.
    data = await asyncio.to_thread(partial(
        complete_json,
        system_prompt,
        user_prompt,
        kind="explain",
        temperature=0.0,
        max_tokens=300,
        mock=_mock_result(req, student_answer),
        finalize=_finalize,
    ))

    _finalize(data)
    score = data["score"]
    
    return ChatResponse(
        reply=data["comment"],
        intent=IntentEnum.check,
        topic_id=getattr(req, "topic_id", None),
        task=req.task,
        hints_used=req.hints_used,
        check_result=CheckResult(
            correct=score >= 0.7,
            score=score,
            error_type=data.get("error_type"),
            method="llm",
        ),
    )

PRAISE = [
    "Правильно! 🎉 Молодець, так тримати!",
    "Усе вірно! 👏 Чудова робота.",
    "Так, це правильна відповідь! 💪",
]

WRONG_FEEDBACK = """Ти — Mamay, доброзичливий український вчитель для учня {grade} класу.
Відповідь учня на задачу НЕПРАВИЛЬНА — це вже перевірено, не сумнівайся в цьому.
Правильна відповідь: {expected}. НЕ називай її і не розв'язуй задачу повністю.
У 1–2 реченнях м'яко підкажи, де учень міг помилитися, і заохоть спробувати ще раз."""


def _code_verdict(req: ChatRequest, student_answer: str, correct: bool) -> ChatResponse:
    if correct:
        reply = random.choice(PRAISE)
    else:
        question = str((req.task or {}).get("question") or "").strip()
        try:
            reply = complete(
                WRONG_FEEDBACK.format(grade=req.grade or "", expected=_expected(req.task)),
                f"Задача: {question}\nВідповідь учня: {student_answer}",
                kind="fast",
                temperature=0.3,
                max_tokens=200,
                mock="[MOCK] Є помилка, перевір обчислення.",
            )
        except LLMError:
            # Вердикт уже є, тож без LLM не падаємо з 503
            reply = "Поки що неправильно 🙂 Перевір обчислення ще раз або попроси підказку."
    return ChatResponse(
        reply=reply,
        intent=IntentEnum.check,
        topic_id=req.topic_id,
        task=req.task,
        hints_used=req.hints_used,
        check_result=CheckResult(
            correct=correct,
            score=1.0 if correct else 0.0,
            error_type=None if correct else "wrong_answer",
            method="code",
        ),
    )
