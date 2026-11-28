import hashlib

import pytest
from sqlalchemy import text

from app.database import SessionLocal
from tests.casework_helpers import make_org, walk_credit

pytestmark = pytest.mark.asyncio(loop_scope="session")

PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 64


async def anchor_of(case_id) -> tuple[str, str, int]:
    async with SessionLocal() as db:
        folio = (
            await db.execute(text("SELECT folio FROM cases WHERE id = :c"), {"c": case_id})
        ).scalar_one()
        last = (
            await db.execute(
                text("SELECT hash, seq FROM case_events WHERE case_id = :c ORDER BY seq DESC LIMIT 1"),
                {"c": case_id},
            )
        ).one()
    return folio, last[0], last[1]


async def test_verify_authentic_then_tampered(client):
    org = await make_org()
    case_id = await walk_credit(org)
    folio, digest, last_seq = await anchor_of(case_id)

    ok = await client.get(f"/api/public/verify/{folio}/{digest}")
    assert ok.status_code == 200
    body = ok.json()
    assert body["status"] == "authentic"
    assert body["folio"] == folio
    assert body["anchored_seq"] == last_seq and body["events"] == last_seq
    assert body["broken_at"] is None and body["organization"]

    async with SessionLocal() as db:
        await db.execute(text("ALTER TABLE case_events DISABLE TRIGGER case_events_no_update"))
        await db.execute(
            text("UPDATE case_events SET payload = jsonb_set(payload, '{requirement}', '\"x\"') "
                 "WHERE case_id = :c AND seq = 7"),
            {"c": case_id},
        )
        await db.execute(text("ALTER TABLE case_events ENABLE TRIGGER case_events_no_update"))
        await db.commit()
    broken = (await client.get(f"/api/public/verify/{folio}/{digest}")).json()
    assert broken["status"] == "tampered" and broken["broken_at"] == 7


async def test_verify_unknown(client):
    org = await make_org()
    folio, digest, _ = await anchor_of(await walk_credit(org))
    wrong = await client.get(f"/api/public/verify/{folio}/{'0' * 64}")
    assert wrong.status_code == 200 and wrong.json()["status"] == "unknown"
    wrong_folio = await client.get(f"/api/public/verify/CPY-1999-000001/{digest}")
    assert wrong_folio.json()["status"] == "unknown"
    malformed = await client.get(f"/api/public/verify/{folio}/not-a-hash")
    assert malformed.json()["status"] == "unknown"


async def test_verify_sandbox_acuse(client):
    sandbox_id = (await client.post("/api/public/sandbox")).json()["id"]
    await client.post(
        f"/api/public/sandbox/{sandbox_id}/photo", files={"file": ("a.png", PNG, "image/png")}
    )
    acuse = (
        await client.post(
            f"/api/public/sandbox/{sandbox_id}/acuse",
            json={"signature_sha256": hashlib.sha256(b"s").hexdigest()},
        )
    ).json()
    ok = (await client.get(f"/api/public/verify/{acuse['folio']}/{acuse['hash']}")).json()
    assert ok["status"] == "authentic" and ok["anchored_at"] == acuse["issued_at"]
    bad = (await client.get(f"/api/public/verify/{acuse['folio']}/{'f' * 64}")).json()
    assert bad["status"] == "unknown"


async def test_verify_is_rate_limited(client):
    for _ in range(60):
        assert (await client.get(f"/api/public/verify/X-1/{'a' * 64}")).status_code == 200
    limited = await client.get(f"/api/public/verify/X-1/{'a' * 64}")
    assert limited.status_code == 429
    assert limited.json()["error"]["code"] == "rate_limit.too_many_requests"
