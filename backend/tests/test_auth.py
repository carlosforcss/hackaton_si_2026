from uuid import uuid4

import pytest
from sqlalchemy import func, select

from app.config import API_COOKIE, CSRF_COOKIE
from app.database import SessionLocal
from app.models import Entity
from tests.conftest import api_headers, create_user

pytestmark = pytest.mark.asyncio(loop_scope="session")


def cookie_header(user_headers: dict) -> dict:
    return {"Cookie": user_headers["Cookie"]}


def set_cookie_lines(response) -> list[str]:
    return response.headers.get_list("set-cookie")


def find_cookie(response, name: str) -> str:
    return next(line for line in set_cookie_lines(response) if line.startswith(f"{name}="))


async def entity_count() -> int:
    async with SessionLocal() as db:
        return (await db.scalar(select(func.count()).select_from(Entity))) or 0


def registration(**overrides) -> dict:
    return {
        "entity_name": "Acme",
        "email": f"admin-{uuid4().hex}@acme.example.com",
        "password": "correct-horse-1",
        **overrides,
    }


async def test_login_ok_sets_cookies(client):
    user = await create_user()
    response = await client.post(
        "/api/auth/login", json={"email": user["email"], "password": user["password"]}
    )
    assert response.status_code == 200
    assert "httponly" in find_cookie(response, API_COOKIE).lower()
    assert "httponly" not in find_cookie(response, CSRF_COOKIE).lower()
    body = response.json()
    assert set(body) == {"id", "email", "full_name", "roles", "is_admin", "entity_id", "entity_name"}
    assert body["email"] == user["email"]
    assert body["entity_id"] == user["entity_id"]


async def test_login_failures_are_indistinguishable(client):
    user = await create_user()
    wrong = await client.post(
        "/api/auth/login", json={"email": user["email"], "password": "wrong-password"}
    )
    unknown = await client.post(
        "/api/auth/login", json={"email": "nobody@example.com", "password": "wrong-password"}
    )
    assert wrong.status_code == unknown.status_code == 401
    assert wrong.json()["error"]["code"] == unknown.json()["error"]["code"] == "auth.invalid_credentials"
    assert wrong.json() == unknown.json()


async def test_me_requires_cookie(client):
    user = await create_user()
    anonymous = await client.get("/api/auth/me")
    assert anonymous.status_code == 401
    assert anonymous.json()["error"]["code"] == "auth.not_authenticated"
    headers = await api_headers(user["id"])
    response = await client.get("/api/auth/me", headers=cookie_header(headers))
    assert response.status_code == 200
    assert response.json()["id"] == user["id"]


async def test_logout_requires_csrf_and_revokes(client):
    user = await create_user()
    headers = await api_headers(user["id"])
    missing = await client.post("/api/auth/logout", headers=cookie_header(headers))
    assert missing.status_code == 403
    assert missing.json()["error"]["code"] == "auth.csrf_failed"

    done = await client.post("/api/auth/logout", headers=headers)
    assert done.status_code == 204
    dead = await client.get("/api/auth/me", headers=cookie_header(headers))
    assert dead.status_code == 401
    assert dead.json()["error"]["code"] == "auth.session_invalid"


async def test_logout_all_invalidates_other_sessions(client):
    user = await create_user()
    first = await api_headers(user["id"])
    second = await api_headers(user["id"])
    assert (await client.post("/api/auth/logout-all", headers=first)).status_code == 204
    dead = await client.get("/api/auth/me", headers=cookie_header(second))
    assert dead.status_code == 401
    assert dead.json()["error"]["code"] == "auth.session_invalid"


async def test_admin_guard(client):
    member = await create_user()
    admin = await create_user(admin=True)
    denied = await client.get("/api/_test/admin", headers=await api_headers(member["id"]))
    assert denied.status_code == 403
    assert denied.json()["error"]["code"] == "auth.admin_required"
    allowed = await client.get("/api/_test/admin", headers=await api_headers(admin["id"]))
    assert allowed.status_code == 200


async def test_login_rate_limit_per_account(client):
    email = f"limited-{uuid4().hex}@example.com"
    statuses = []
    for _ in range(11):
        response = await client.post(
            "/api/auth/login", json={"email": email, "password": "wrong-password"}
        )
        statuses.append(response.status_code)
    assert statuses[:10] == [401] * 10
    assert statuses[10] == 429
    assert response.json()["error"]["code"] == "rate_limit.too_many_requests"
    assert int(response.headers["retry-after"]) > 0


async def test_invalid_email_is_validation_error(client):
    response = await client.post(
        "/api/auth/login", json={"email": "not-an-email", "password": "whatever"}
    )
    assert response.status_code == 422
    body = response.json()["error"]
    assert body["code"] == "validation_error"
    assert body["fields"][0]["field"] == "email"


async def test_register_entity_creates_admin_session(client):
    body = registration(entity_name="  Acme Corp  ")
    response = await client.post("/api/auth/register-entity", json=body)
    assert response.status_code == 201
    assert "httponly" in find_cookie(response, API_COOKIE).lower()
    assert "httponly" not in find_cookie(response, CSRF_COOKIE).lower()
    user = response.json()
    assert user["is_admin"] is True
    assert user["entity_name"] == "Acme Corp"
    assert user["email"] == body["email"]
    me = await client.get("/api/auth/me")
    assert me.status_code == 200
    assert me.json()["entity_id"] == user["entity_id"]
    catalog = await client.get("/api/document-types")
    assert catalog.status_code == 200 and len(catalog.json()) == 15


async def test_register_entity_duplicate_email_rolls_back(client):
    body = registration()
    assert (await client.post("/api/auth/register-entity", json=body)).status_code == 201
    before = await entity_count()
    again = await client.post("/api/auth/register-entity", json={**body, "entity_name": "Other"})
    assert again.status_code == 409
    assert again.json()["error"]["code"] == "auth.email_taken"
    assert await entity_count() == before


async def test_register_entity_validation(client):
    short = await client.post("/api/auth/register-entity", json=registration(password="short"))
    assert short.status_code == 422
    assert short.json()["error"]["code"] == "validation_error"
    assert short.json()["error"]["fields"][0]["field"] == "password"

    for name in ("", "   "):
        blank = await client.post("/api/auth/register-entity", json=registration(entity_name=name))
        assert blank.status_code == 422
        assert blank.json()["error"]["fields"][0]["field"] == "entity_name"


async def test_register_entity_rate_limit(client):
    for _ in range(5):
        assert (
            await client.post("/api/auth/register-entity", json=registration())
        ).status_code == 201
    limited = await client.post("/api/auth/register-entity", json=registration())
    assert limited.status_code == 429
    assert limited.json()["error"]["code"] == "rate_limit.too_many_requests"
