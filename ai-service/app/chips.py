"""Кнопки-підказки (suggestions), які сервіс сам повертає під відповіддю.

Фронтенд надсилає текст натиснутої кнопки як звичайне повідомлення без `action`. Ці тексти
відомі заздалегідь, тож дію для них визначаємо напряму, без ML-роутера: він міг помилитися
(напр. «✅ Відповісти» сприйняти як відповідь на задачу), а торч на таке не потрібен.
"""

import re

DEEPER = "⛏️ Копати глибше"
TO_PRACTICE = "✍️ До практики"
HINT = "💡 Дай підказку"
ANSWER = "✅ Відповісти"
SOLUTION = "📖 Показати розв'язок"
AGAIN = "🔄 Пройти ще раз"
NEXT_TOPIC = "🚀 Наступна тема"

AFTER_EXPLAIN = [DEEPER, TO_PRACTICE]
AFTER_PRACTICE = [HINT, ANSWER, SOLUTION]
AFTER_CHECK = [AGAIN, NEXT_TOPIC]

# Ключ — текст кнопки без емодзі, у нижньому регістрі (апостроф будь-який).
_ACTIONS = {
    "копати глибше": "explain",
    # «До практики» стоїть під поясненням, «Пройти ще раз» — після перевірки: обидві завжди
    # дають НОВУ задачу. Інакше за відкритої старої задачі (з попередньої теми) учень отримував
    # підказку чи розв'язок до неї замість задачі на щойно пояснену тему.
    "до практики": "new_task",
    "дай підказку": "practice",
    "показати розв'язок": "solution",
    "відповісти": "answer",
    "пройти ще раз": "new_task",
}

_NOT_LETTERS = re.compile(r"[^\w\s']", re.UNICODE)


def _key(message: str) -> str:
    text = (message or "").replace("’", "'").replace("ʼ", "'")
    return " ".join(_NOT_LETTERS.sub(" ", text).lower().split())


def chip_action(message: str | None) -> str | None:
    """Дія для тексту кнопки: explain / practice / new_task / solution / answer; None — не кнопка."""
    return _ACTIONS.get(_key(message or ""))


def is_chip(message: str | None) -> bool:
    return chip_action(message) is not None or _key(message or "") == "наступна тема"


# --- Вільний текст, де ML-роутер помиляється -------------------------------------------
# Роутер бачить лише одне повідомлення і, напр., «Як знайти периметр?» віддає в practice. Тоді
# за відкритої задачі учень отримував підказку чи розв'язок до СТАРОЇ задачі. Явні випадки
# розбираємо правилами; решту, як і раніше, вирішує роутер.

_TASK_WORDS = re.compile(r"задач|завдан|вправ|приклад")
_WANT_NEW = re.compile(
    r"\b(дай|дайте|створи|придумай|згенеруй|хочу|можна)\b"
    r"|\bще (одн\w*|задач|завдан|вправ|приклад)|\b(інш|нов)\w* (задач|завдан|вправ|приклад)"
)
_HINT_WORDS = re.compile(r"підказ")
_BARE_ANSWER = re.compile(
    r"^(?:відповідь\s*[:\-–]?\s*)?(?:[a-zа-яіїєґ]\s*=\s*)?[-−]?\d+(?:[.,]\d+)?(?:\s*/\s*\d+)?"
    r"\s*[a-zа-яіїєґ°%²³./]{0,8}\.?$",
    re.I,
)
_SOLUTION_WORDS = re.compile(r"розв'яз(ок|ку|ання)|покажи відповідь|яка відповідь|правильна відповідь")
_QUESTION_START = re.compile(
    r"^(як|що|чому|навіщо|нащо|де|коли|хто|скільки|який|яка|яке|які|чим|чи|поясни|поясніть|"
    r"розкажи|розкажіть|що таке)\b"
)


def free_text_action(message: str | None, has_task: bool) -> str | None:
    """check / hint / solution / new_task / explain для вільного тексту; None — роутер."""
    key = _key(message or "")
    if not key or chip_action(message) is not None:
        return None
    # «12», «12 см», «x = 5», «3/4», «Відповідь: 12» за відкритої задачі — це відповідь
    if has_task and _BARE_ANSWER.match((message or "").strip()):
        return "check"
    asks_task = bool(_TASK_WORDS.search(key))
    if has_task and _HINT_WORDS.search(key):
        return "hint"
    if has_task and _SOLUTION_WORDS.search(key):
        return "solution"
    if asks_task and _WANT_NEW.search(key):
        return "new_task"
    # Питання про тему («Як знайти периметр?») — це пояснення, а не робота над задачею.
    # Але «Чи правильно 20?» за відкритої задачі — це відповідь: числа лишаємо роутеру.
    if has_task and re.search(r"\d", key):
        return None
    if not asks_task and (_QUESTION_START.search(key) or (message or "").strip().endswith("?")):
        return "explain"
    return None
