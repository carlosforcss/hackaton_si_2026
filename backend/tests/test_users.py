import pytest

from uuid import uuid4

from tests.conftest import api_headers, create_entity, create_user

pytestmark = pytest.mark.asyncio(loop_scope="session")


def unique_email(prefix: str) -> str:
    return f"{prefix}-{uuid4().hex[:10]}@acme.example.com"


def new_user(email: str, **extra) -> dict:
    return {"email": email, "password": "correct-horse-1", **extra}


async def test_admin_creates_member_in_own_entity(client):
    admin = await create_user(admin=True)
    headers = await api_headers(admin["id"])
    email = unique_email("member")
    response = await client.post("/api/users", json=new_user(email), headers=headers)
    assert response.status_code == 201
    body = response.json()
    assert body["entity_id"] == admin["entity_id"]
    assert body["is_admin"] is False

    login = await client.post(
        "/api/auth/login", json={"email": email, "password": "correct-horse-1"}
    )
    assert login.status_code == 200


async def test_admin_can_create_second_admin(client):
    admin = await create_user(admin=True)
    headers = await api_headers(admin["id"])
    response = await client.post(
        "/api/users", json=new_user(unique_email("admin2"), is_admin=True), headers=headers
    )
    assert response.status_code == 201
    assert response.json()["is_admin"] is True


async def test_body_entity_id_is_ignored(client):
    admin = await create_user(admin=True)
    other_entity = await create_entity()
    headers = await api_headers(admin["id"])
    response = await client.post(
        "/api/users",
        json=new_user(unique_email("scoped"), entity_id=other_entity),
        headers=headers,
    )
    assert response.status_code == 201
    assert response.json()["entity_id"] == admin["entity_id"] != other_entity


async def test_member_cannot_create_users(client):
    member = await create_user()
    response = await client.post(
        "/api/users", json=new_user("nope@acme.example.com"), headers=await api_headers(member["id"])
    )
    assert response.status_code == 403
    assert response.json()["error"]["code"] == "auth.admin_required"


async def test_anonymous_cannot_create_users(client):
    response = await client.post("/api/users", json=new_user("anon@acme.example.com"))
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "auth.not_authenticated"


async def test_create_user_requires_csrf(client):
    admin = await create_user(admin=True)
    headers = await api_headers(admin["id"])
    response = await client.post(
        "/api/users", json=new_user("csrf@acme.example.com"), headers={"Cookie": headers["Cookie"]}
    )
    assert response.status_code == 403
    assert response.json()["error"]["code"] == "auth.csrf_failed"


async def test_duplicate_email_conflicts(client):
    admin = await create_user(admin=True)
    headers = await api_headers(admin["id"])
    email = unique_email("dup")
    first = await client.post("/api/users", json=new_user(email), headers=headers)
    assert first.status_code == 201
    again = await client.post("/api/users", json=new_user(email.upper() + " "), headers=headers)
    assert again.status_code == 409
    assert again.json()["error"]["code"] == "auth.email_taken"
