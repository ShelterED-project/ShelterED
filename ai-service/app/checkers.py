"""Детермінована перевірка закритих відповідей (число, дріб, варіант) без LLM.

LLM на коротку відповідь «12» інколи вигадує помилку («ти додав лише катети»), хоча 12 —
правильно. Для відповідей, які можна порівняти кодом, вердикт ставить код, а LLM лише пише
пояснення до вже відомого вердикту.
"""

import re
from fractions import Fraction
from typing import Any, Dict, Optional

# 12 · -3,5 · 0.25 · 3/4 · 1 1/2 (мішане число)
_NUM = r"[-−]?\d+(?:[.,]\d+)?"
_FRACTION = rf"(?:[-−]?\d+\s+)?\d+\s*/\s*\d+"
_VALUE = re.compile(rf"{_FRACTION}|{_NUM}")
# Відповідь-еталон — «чисте» число: «12», «12 см», «-3,5 м/с», «3/4», «x = 5»
_PURE = re.compile(rf"^\s*(?:[a-zа-яіїєґ]\s*=\s*)?(?:{_FRACTION}|{_NUM})\s*[a-zа-яіїєґ°%/²³.\s]{{0,12}}$", re.I)


def _to_fraction(token: str) -> Optional[Fraction]:
    token = token.replace("−", "-").replace(",", ".").strip()
    try:
        if "/" in token:
            whole = Fraction(0)
            parts = token.split()
            if len(parts) == 2 and "/" not in parts[0]:  # мішане «1 1/2»
                whole, token = Fraction(parts[0]), parts[1]
            num, den = (p.strip() for p in token.replace(" ", "").split("/"))
            frac = Fraction(int(num), int(den))
            return whole + frac if whole >= 0 else whole - frac
        return Fraction(token)
    except (ValueError, ZeroDivisionError):
        return None


def _last_value(text: str) -> Optional[Fraction]:
    """Остання величина в тексті: «12», «P = 12 см», «3 + 4 + 5 = 12» → 12."""
    found = _VALUE.findall(text or "")
    return _to_fraction(found[-1]) if found else None


def _norm(text: str) -> str:
    text = (text or "").lower().replace("’", "'").replace("ʼ", "'")
    return " ".join(re.sub(r"[^\w\s']", " ", text).split())


def check_closed(task: Dict[str, Any] | None, student_answer: str) -> Optional[bool]:
    """True/False — вердикт коду; None — кодом не перевірити (відкрита відповідь), хай LLM."""
    task = task or {}
    expected = str(task.get("answer") or task.get("expected_answer") or "").strip()
    answer = (student_answer or "").strip()
    if not expected or not answer:
        return None
    atype = task.get("answer_type")

    if atype == "choice":
        exp, got = _norm(expected), _norm(answer)
        if not got:
            return None
        # «Б», «б)», «варіант Б» або повний текст варіанта
        return got == exp or got.split()[-1] == exp or (len(exp) > 1 and exp in got)

    if atype in ("number", "fraction") or _PURE.match(expected):
        exp_val = _last_value(expected)
        got_val = _last_value(answer)
        if exp_val is None:
            return None
        if got_val is None:
            return False if atype in ("number", "fraction") else None
        tolerance = max(Fraction(1, 100), abs(exp_val) / 1000)  # 0,333 ≈ 1/3
        return abs(exp_val - got_val) <= tolerance

    return None
