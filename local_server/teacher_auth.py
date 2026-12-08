"""Доступ до панелі вчителя: PIN і підписана cookie.

Без цього будь-хто в Wi-Fi укриття міг би керувати перекличкою (#63). PIN задає вчитель під
час підключення до ShelterED (email + пароль), тож забутий PIN скидається повторним входом.
У базі лише хеш PIN; cookie підписана секретом цього сервера й діє TEACHER_SESSION_HOURS.
"""

import hashlib
import hmac
import re
import secrets
import threading
import time

from models import State

PIN_RE = re.compile(r"^[0-9]{4,8}$")
COOKIE = "teacher_session"
SESSION_S = 12 * 60 * 60
PBKDF2_ITERATIONS = 200_000

# Невдалі спроби PIN з одного пристрою (IP) за вікно; понад ліміт — чекати.
MAX_FAILURES = 5
FAILURE_WINDOW_S = 5 * 60


def valid_pin(pin: str) -> bool:
    return bool(PIN_RE.fullmatch(pin))


def hash_pin(pin: str) -> str:
    salt = secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", pin.encode(), salt, PBKDF2_ITERATIONS)
    return f"pbkdf2_sha256${PBKDF2_ITERATIONS}${salt.hex()}${digest.hex()}"


def check_pin(pin: str, stored: str | None) -> bool:
    if not stored:
        return False
    try:
        _, iterations, salt, digest = stored.split("$")
        actual = hashlib.pbkdf2_hmac("sha256", pin.encode(), bytes.fromhex(salt), int(iterations))
    except ValueError:
        return False
    return hmac.compare_digest(actual.hex(), digest)


def set_pin(state: State, pin: str) -> None:
    """Новий PIN; новий секрет робить недійсними всі видані раніше cookie."""
    state.teacher_pin_hash = hash_pin(pin)
    state.session_secret = secrets.token_hex(32)


def _sign(secret: str, expires: int) -> str:
    return hmac.new(secret.encode(), str(expires).encode(), hashlib.sha256).hexdigest()


def issue_cookie(state: State, now: float | None = None) -> str:
    expires = int((now or time.time()) + SESSION_S)
    return f"{expires}.{_sign(state.session_secret, expires)}"


def is_unlocked(state: State, cookie: str | None, now: float | None = None) -> bool:
    if not (state.teacher_pin_hash and state.session_secret and cookie):
        return False
    expires, _, signature = cookie.partition(".")
    if not expires.isdigit() or int(expires) < (now or time.time()):
        return False
    return hmac.compare_digest(signature, _sign(state.session_secret, int(expires)))


class FailureLimiter:
    """Лічильник невдалих спроб PIN у пам'яті процесу (сервер один на ноутбуці)."""

    def __init__(self, limit: int = MAX_FAILURES, window_s: float = FAILURE_WINDOW_S):
        self.limit = limit
        self.window_s = window_s
        self._failures: dict[str, list[float]] = {}
        self._lock = threading.Lock()

    def _recent(self, key: str, now: float) -> list[float]:
        recent = [t for t in self._failures.get(key, []) if now - t < self.window_s]
        self._failures[key] = recent
        return recent

    def retry_after(self, key: str, now: float | None = None) -> int:
        """Скільки секунд чекати (0 — можна пробувати)."""
        now = now or time.time()
        with self._lock:
            recent = self._recent(key, now)
            if len(recent) < self.limit:
                return 0
            return max(1, int(recent[0] + self.window_s - now) + 1)

    def fail(self, key: str, now: float | None = None) -> None:
        now = now or time.time()
        with self._lock:
            self._recent(key, now).append(now)

    def reset(self, key: str) -> None:
        with self._lock:
            self._failures.pop(key, None)


limiter = FailureLimiter()
