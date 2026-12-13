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
    "до практики": "practice",
    "дай підказку": "practice",
    "показати розв'язок": "solution",
    "відповісти": "answer",
    "пройти ще раз": "practice",
}

_NOT_LETTERS = re.compile(r"[^\w\s']", re.UNICODE)


def _key(message: str) -> str:
    text = (message or "").replace("’", "'").replace("ʼ", "'")
    return " ".join(_NOT_LETTERS.sub(" ", text).lower().split())


def chip_action(message: str | None) -> str | None:
    """Дія для тексту кнопки: explain / practice / solution / answer; None — не кнопка."""
    return _ACTIONS.get(_key(message or ""))


def is_chip(message: str | None) -> bool:
    return chip_action(message) is not None or _key(message or "") == "наступна тема"
