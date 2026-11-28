from datetime import datetime, timedelta, timezone
from uuid import uuid4

import pytest
from app.config import ACCESS_COOKIE
from app.database import SessionLocal
from app.utils.access import create_share_link, revoke_share_link
from tests.conftest import create_entity

pytestmark = pytest.mark.asyncio(loop_scope="session")


async def make_link(resource_id: str = "d1", resource_type: str = "document", **kwargs):
    entity_id = await create_entity()
    async with SessionLocal() as db:
        link, raw = await create_share_link(
            db,
            entity_id=entity_id,
            resource_type=resource_type,
            resource_id=resource_id,
            **kwargs,
        )
        await db.commit()
        return link.id, raw


async def redeem(client, raw: str):
    return await client.post("/api/access/redeem", json={"token": raw})


async def test_redeem_grants_only_that_resource(client):
    _, raw = await make_link("d1")
    response = await redeem(client, raw)
    assert response.status_code == 200
    assert response.json() == {"resource_type": "document", "resource_id": "d1"}
    cookie = next(
        line for line in response.headers.get_list("set-cookie") if line.startswith(f"{ACCESS_COOKIE}=")
    )
    assert "httponly" in cookie.lower()

    assert (await client.get("/api/_test/doc/d1")).status_code == 200
    other = await client.get("/api/_test/doc/d2")
    assert other.status_code == 403
    assert other.json()["error"]["code"] == "access.link_required"


async def test_no_cookie_is_forbidden(client):
    response = await client.get("/api/_test/doc/d1")
    assert response.status_code == 403
    assert response.json()["error"]["code"] == "access.link_required"


async def test_revocation_is_live(client):
    link_id, raw = await make_link("d1")
    assert (await redeem(client, raw)).status_code == 200
    assert (await client.get("/api/_test/doc/d1")).status_code == 200
    async with SessionLocal() as db:
        await revoke_share_link(db, link_id)
        await db.commit()
    response = await client.get("/api/_test/doc/d1")
    assert response.status_code == 403
    assert response.json()["error"]["code"] == "access.link_required"
    assert (await client.get("/api/access/grants")).json() == []


async def test_expired_and_unknown_links_look_identical(client):
    _, expired = await make_link(expires_at=datetime.now(timezone.utc) - timedelta(minutes=1))
    gone = await redeem(client, expired)
    unknown = await redeem(client, uuid4().hex + uuid4().hex)
    assert gone.status_code == unknown.status_code == 404
    assert gone.json()["error"]["code"] == "access.invalid_link"
    assert gone.json() == unknown.json()


async def test_tampered_cookie_means_no_grants(client):
    _, raw = await make_link("d1")
    assert (await redeem(client, raw)).status_code == 200
    value = client.cookies[ACCESS_COOKIE]
    client.cookies.set(ACCESS_COOKIE, value[:-3] + ("AAA" if not value.endswith("AAA") else "BBB"))
    response = await client.get("/api/_test/doc/d1")
    assert response.status_code == 403
    assert response.json()["error"]["code"] == "access.link_required"
    assert (await client.get("/api/access/grants")).json() == []


async def test_grants_accumulate(client):
    _, first = await make_link("d1")
    _, second = await make_link("d2", resource_type="report")
    await redeem(client, first)
    await redeem(client, second)
    grants = (await client.get("/api/access/grants")).json()
    assert {(g["resource_type"], g["resource_id"]) for g in grants} == {
        ("document", "d1"),
        ("report", "d2"),
    }


async def test_grants_cap_keeps_newest_twenty(client):
    tokens = []
    for index in range(21):
        _, raw = await make_link(f"cap-{index}")
        tokens.append(raw)
        assert (await redeem(client, raw)).status_code == 200
    grants = (await client.get("/api/access/grants")).json()
    ids = {g["resource_id"] for g in grants}
    assert len(ids) == 20
    assert "cap-0" not in ids
    assert "cap-20" in ids
