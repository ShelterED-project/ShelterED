"""Керування акаунтами (#58): вимкнення доступу учнів і дорослих, пароль від адміністрації,
зміна власного пароля."""

import pytest
from conftest import PASSWORD, PIN, auth_header
from httpx import AsyncClient
from test_auth import CLIENT_ID, get_code, login, pkce_pair

pytestmark = pytest.mark.anyio


async def student_join(client: AsyncClient, world, student) -> int:
    r = await client.post(
        "/auth/student/join",
        json={
            "join_code": world.class_a.join_code,
            "display_name": student.display_name,
            "last_name": student.last_name,
            "pin": PIN,
        },
    )
    return r.status_code


async def password_login(client: AsyncClient, email: str, password: str) -> int:
    verifier, challenge = pkce_pair()
    r = await get_code(client, email, challenge, password)
    if r.status_code != 200:
        return r.status_code
    t = await client.post(
        "/auth/token",
        json={
            "grant_type": "authorization_code",
            "code": r.json()["code"],
            "code_verifier": verifier,
            "client_id": CLIENT_ID,
        },
    )
    return t.status_code


# ---------- учні ----------


async def test_teacher_deactivates_and_reactivates_student(client: AsyncClient, world) -> None:
    url = f"/classes/{world.class_a.id}/students/{world.student_a.id}"
    headers = auth_header(world.teacher_a)
    assert await student_join(client, world, world.student_a) == 200
    student_token = auth_header(world.student_a)

    for _ in range(2):  # ідемпотентно
        r = await client.patch(url, json={"is_active": False}, headers=headers)
        assert r.status_code == 204, r.text
    assert await student_join(client, world, world.student_a) == 401
    assert (await client.get("/auth/me", headers=student_token)).status_code == 401
    listed = await client.get(f"/classes/{world.class_a.id}/students", headers=headers)
    row = next(s for s in listed.json() if s["student_id"] == str(world.student_a.id))
    assert row["is_active"] is False  # лишається в класі, щоб повернути доступ

    r = await client.patch(url, json={"is_active": True}, headers=auth_header(world.admin))
    assert r.status_code == 204
    assert await student_join(client, world, world.student_a) == 200


async def test_only_staff_of_class_change_student(client: AsyncClient, world) -> None:
    url = f"/classes/{world.class_a.id}/students/{world.student_a.id}"
    for user in (world.teacher_b, world.other_admin, world.parent_a, world.student_b):
        r = await client.patch(url, json={"is_active": False}, headers=auth_header(user))
        assert r.status_code in (403, 404), user.role
    # Учень іншого класу — 404.
    r = await client.patch(
        f"/classes/{world.class_a.id}/students/{world.student_c.id}",
        json={"is_active": False},
        headers=auth_header(world.admin),
    )
    assert r.status_code == 404


# ---------- дорослі ----------


async def test_admin_deactivates_teacher(client: AsyncClient, world) -> None:
    url = f"/admin/users/{world.teacher_a.id}"
    teacher_token = auth_header(world.teacher_a)
    r = await client.patch(url, json={"is_active": False}, headers=auth_header(world.admin))
    assert r.status_code == 200 and r.json()["is_active"] is False
    assert (await client.get("/auth/me", headers=teacher_token)).status_code == 401
    assert await password_login(client, world.teacher_a.email, PASSWORD) == 401

    # У списку школи вимкнених видно лише з include_inactive.
    active = await client.get("/admin/users", headers=auth_header(world.admin))
    assert str(world.teacher_a.id) not in {u["id"] for u in active.json()}
    everyone = await client.get(
        "/admin/users", params={"include_inactive": True}, headers=auth_header(world.admin)
    )
    row = next(u for u in everyone.json() if u["id"] == str(world.teacher_a.id))
    assert row["is_active"] is False

    r = await client.patch(url, json={"is_active": True}, headers=auth_header(world.admin))
    assert r.json()["is_active"] is True
    assert await password_login(client, world.teacher_a.email, PASSWORD) == 200


async def test_admin_cannot_deactivate_self(client: AsyncClient, world) -> None:
    r = await client.patch(
        f"/admin/users/{world.admin.id}",
        json={"is_active": False},
        headers=auth_header(world.admin),
    )
    assert r.status_code == 409 and r.json()["error"]["code"] == "CANNOT_CHANGE_SELF"


async def test_admin_manages_only_own_school(client: AsyncClient, world, factory) -> None:
    stranger_parent = await factory.adult("parent", None)
    for target in (world.other_admin, world.student_c, stranger_parent):
        r = await client.patch(
            f"/admin/users/{target.id}", json={"is_active": False}, headers=auth_header(world.admin)
        )
        assert r.status_code == 404, target.role
    # Батьки, прив'язані до учня школи, — керовані.
    r = await client.patch(
        f"/admin/users/{world.parent_a.id}",
        json={"is_active": False},
        headers=auth_header(world.admin),
    )
    assert r.status_code == 200
    for user in (world.teacher_a, world.parent_a):
        r = await client.patch(
            f"/admin/users/{world.teacher_b.id}",
            json={"is_active": False},
            headers=auth_header(user),
        )
        assert r.status_code in (401, 403)


async def test_admin_sets_password(client: AsyncClient, world) -> None:
    old_token = auth_header(world.teacher_a)
    r = await client.post(
        f"/admin/users/{world.teacher_a.id}/password",
        json={"password": "brand-new-pass"},
        headers=auth_header(world.admin),
    )
    assert r.status_code == 204, r.text
    assert (await client.get("/auth/me", headers=old_token)).status_code == 401
    assert await password_login(client, world.teacher_a.email, PASSWORD) == 401
    assert await password_login(client, world.teacher_a.email, "brand-new-pass") == 200

    short = await client.post(
        f"/admin/users/{world.teacher_a.id}/password",
        json={"password": "short"},
        headers=auth_header(world.admin),
    )
    assert short.status_code == 422
    student = await client.post(
        f"/admin/users/{world.student_a.id}/password",
        json={"password": "brand-new-pass"},
        headers=auth_header(world.admin),
    )
    assert student.status_code == 422
    assert student.json()["error"]["code"] == "STUDENT_HAS_NO_PASSWORD"


async def test_change_own_password(client: AsyncClient, world) -> None:
    tokens = await login(client, world.parent_a.email)
    headers = {"Authorization": f"Bearer {tokens['access_token']}"}
    wrong = await client.post(
        "/auth/password",
        json={"current_password": "nope", "new_password": "parent-new-pass"},
        headers=headers,
    )
    assert wrong.status_code == 400 and wrong.json()["error"]["code"] == "WRONG_PASSWORD"

    r = await client.post(
        "/auth/password",
        json={"current_password": PASSWORD, "new_password": "parent-new-pass"},
        headers=headers,
    )
    assert r.status_code == 200, r.text
    # Стара сесія більше не діє, нова — діє.
    assert (await client.get("/auth/me", headers=headers)).status_code == 401
    fresh = {"Authorization": f"Bearer {r.json()['access_token']}"}
    assert (await client.get("/auth/me", headers=fresh)).status_code == 200
    old_refresh = await client.post(
        "/auth/token",
        json={"grant_type": "refresh_token", "refresh_token": tokens["refresh_token"]},
    )
    assert old_refresh.status_code == 400
    assert await password_login(client, world.parent_a.email, "parent-new-pass") == 200


async def test_student_cannot_change_password(client: AsyncClient, world) -> None:
    r = await client.post(
        "/auth/password",
        json={"current_password": PIN, "new_password": "whatever-123"},
        headers=auth_header(world.student_a),
    )
    assert r.status_code == 400
