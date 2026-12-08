from typing import ClassVar

import pytest
from fastapi.testclient import TestClient

import main
import teacher_auth
from models import LocalSession, RosterStudent, get_state

CLOUD_SESSION = "0192f0a0-0000-7000-8000-000000000901"
PIN = "4821"


@pytest.fixture(autouse=True)
def fresh_limiter(monkeypatch):
    monkeypatch.setattr(teacher_auth, "limiter", teacher_auth.FailureLimiter())


@pytest.fixture
def client(db):
    main.app.dependency_overrides[main.get_db] = lambda: db
    # Без `with`: lifespan (фонова синхронізація) у тестах не запускаємо.
    yield TestClient(main.app)
    main.app.dependency_overrides.clear()


def set_pin(db, pin=PIN):
    teacher_auth.set_pin(get_state(db), pin)
    db.commit()


def unlock(db, client, pin=PIN):
    set_pin(db, pin)
    r = client.post("/teacher/unlock", data={"pin": pin}, follow_redirects=False)
    assert r.status_code == 303 and teacher_auth.COOKIE in r.cookies


def test_restart_after_finish_creates_new_session_even_if_cloud_id_is_stale(
    db, connected, client
):
    unlock(db, client)
    get_state(db).cloud_session_id = CLOUD_SESSION
    db.commit()
    client.post("/teacher/start")
    first = db.query(LocalSession).one()
    assert first.id == CLOUD_SESSION and first.registered  # продовжуємо хмарну перекличку

    client.post("/teacher/finish")
    # Мережі немає: id хмарної переклички в стані лишився (міг застаріти).
    client.post("/teacher/start")
    sessions = db.query(LocalSession).order_by(LocalSession.started_at).all()
    assert len(sessions) == 2
    old, new = sessions
    assert old.ended_at is not None  # завершену не відкриваємо знову
    assert new.id != CLOUD_SESSION and not new.registered and new.ended_at is None


# ---------- PIN вчителя (#63) ----------


def test_locked_dashboard_shows_only_login_forms(db, connected, client):
    set_pin(db)
    db.add(RosterStudent(student_id="s1", display_name="Марія", last_name="Бондаренко"))
    db.commit()
    page = client.get("/teacher").text
    assert 'action="/teacher/unlock"' in page
    assert "Учнів у списку" not in page and 'action="/teacher/start"' not in page

    unlock(db, client)
    page = client.get("/teacher").text
    assert "Учнів у списку: 1" in page and 'action="/teacher/start"' in page


@pytest.mark.parametrize(
    "path, data",
    [
        ("/teacher/start", None),
        ("/teacher/class", {"class_id": "x"}),
        ("/teacher/disconnect", None),
        ("/teacher/sync", None),
    ],
)
def test_actions_need_unlocked_panel(db, connected, client, path, data):
    set_pin(db)
    r = client.post(path, data=data, follow_redirects=False)
    assert r.status_code == 303 and "msg=" in r.headers["location"]
    assert db.query(LocalSession).count() == 0
    assert get_state(db).refresh_token == "refresh-1"  # не відключено


def test_finish_needs_unlocked_panel(db, connected, client):
    unlock(db, client)
    client.post("/teacher/start")
    client.cookies.clear()
    client.post("/teacher/finish")
    assert db.query(LocalSession).one().ended_at is None


def test_connected_without_pin_is_locked(db, connected, client):
    """Сервер, підключений до появи PIN: керувати не можна, доки вчитель не задасть PIN."""
    page = client.get("/teacher").text
    assert "Задайте PIN" in page
    client.post("/teacher/start")
    assert db.query(LocalSession).count() == 0


def test_wrong_pin_and_failure_limit(db, connected, client):
    set_pin(db)
    for _ in range(teacher_auth.MAX_FAILURES):
        r = client.post("/teacher/unlock", data={"pin": "0000"}, follow_redirects=False)
        assert teacher_auth.COOKIE not in r.cookies
    # Ліміт вичерпано: навіть правильний PIN зараз не відкриває панель.
    r = client.post("/teacher/unlock", data={"pin": PIN}, follow_redirects=False)
    assert teacher_auth.COOKIE not in r.cookies and "msg=" in r.headers["location"]


def test_forged_expired_and_old_cookies_are_rejected(db, connected):
    st = get_state(db)
    teacher_auth.set_pin(st, PIN)
    cookie = teacher_auth.issue_cookie(st)
    assert teacher_auth.is_unlocked(st, cookie)
    assert not teacher_auth.is_unlocked(st, cookie[:-1] + ("0" if cookie[-1] != "0" else "1"))
    assert not teacher_auth.is_unlocked(st, "9999999999.abc")
    expired = teacher_auth.issue_cookie(st, now=1_000)
    assert not teacher_auth.is_unlocked(st, expired)
    teacher_auth.set_pin(st, "9876")  # новий PIN робить старі cookie недійсними
    assert not teacher_auth.is_unlocked(st, cookie)


def test_pin_is_stored_hashed(db):
    st = get_state(db)
    teacher_auth.set_pin(st, PIN)
    assert PIN not in st.teacher_pin_hash
    assert teacher_auth.check_pin(PIN, st.teacher_pin_hash)
    assert not teacher_auth.check_pin("4822", st.teacher_pin_hash)


class FakeLoginCloud:
    logins: ClassVar[list[str]] = []

    def __init__(self, db, state):
        self.state = state

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        pass

    def login(self, email, password):
        FakeLoginCloud.logins.append(email)
        self.state.refresh_token = "refresh-new"


@pytest.fixture
def fake_login(monkeypatch):
    FakeLoginCloud.logins = []
    monkeypatch.setattr(main, "CloudClient", FakeLoginCloud)
    monkeypatch.setattr(main.sync_worker, "wake", lambda: None)
    return FakeLoginCloud


def test_connect_requires_new_pin_when_locked(db, client, fake_login):
    r = client.post(
        "/teacher/connect", data={"email": "t@example.com", "password": "x"}, follow_redirects=False
    )
    assert fake_login.logins == [] and teacher_auth.COOKIE not in r.cookies
    r = client.post(
        "/teacher/connect",
        data={"email": "t@example.com", "password": "x", "pin": "12"},
        follow_redirects=False,
    )
    assert fake_login.logins == []


def test_connect_sets_pin_and_unlocks(db, client, fake_login):
    r = client.post(
        "/teacher/connect",
        data={"email": "t@example.com", "password": "x", "pin": PIN},
        follow_redirects=False,
    )
    assert fake_login.logins == ["t@example.com"] and teacher_auth.COOKIE in r.cookies
    assert teacher_auth.check_pin(PIN, get_state(db).teacher_pin_hash)
    assert 'action="/teacher/lock"' in client.get("/teacher").text


def test_forgotten_pin_is_replaced_by_new_login(db, connected, client, fake_login):
    set_pin(db, "1111")
    client.post(
        "/teacher/connect", data={"email": "t@example.com", "password": "x", "pin": "2222"}
    )
    st = get_state(db)
    assert teacher_auth.check_pin("2222", st.teacher_pin_hash)
    assert not teacher_auth.check_pin("1111", st.teacher_pin_hash)


def test_lock_clears_cookie(db, connected, client):
    unlock(db, client)
    client.post("/teacher/lock")
    assert 'action="/teacher/unlock"' in client.get("/teacher").text
