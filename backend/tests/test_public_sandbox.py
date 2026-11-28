import hashlib
import os

import pytest

pytestmark = pytest.mark.asyncio(loop_scope="session")

PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 64


def png(extra: bytes = b"") -> bytes:
    return PNG + extra


async def new_sandbox(client) -> str:
    response = await client.post("/api/public/sandbox")
    assert response.status_code == 201, response.text
    body = response.json()
    assert body["expires_at"]
    return body["id"]


async def add_photo(client, sandbox_id: str, content: bytes, name="photo.png", mime="image/png"):
    return await client.post(
        f"/api/public/sandbox/{sandbox_id}/photo", files={"file": (name, content, mime)}
    )


async def test_sandbox_photo_roundtrip(client):
    sandbox_id = await new_sandbox(client)
    content = png(os.urandom(32))
    response = await add_photo(client, sandbox_id, content)
    assert response.status_code == 201, response.text
    assert response.json()["sha256"] == hashlib.sha256(content).hexdigest()

    state = (await client.get(f"/api/public/sandbox/{sandbox_id}")).json()
    assert [p["n"] for p in state["photos"]] == [1]
    assert state["photos"][0]["sha256"] == hashlib.sha256(content).hexdigest()
    assert state["photos"][0]["size"] == len(content)
    assert state["acuse"] is None and state["extraction"] is None

    fetched = await client.get(f"/api/public/sandbox/{sandbox_id}/photo/1")
    assert fetched.status_code == 200
    assert fetched.content == content
    assert fetched.headers["content-type"] == "image/png"
    assert fetched.headers["cache-control"] == "no-store"


async def test_sandbox_photo_rejections(client):
    sandbox_id = await new_sandbox(client)

    too_big = await add_photo(client, sandbox_id, png(b"\x00" * (4 * 1024 * 1024)))
    assert too_big.status_code == 413
    assert too_big.json()["error"]["code"] == "sandbox.photo_too_large"

    gif = await add_photo(client, sandbox_id, b"GIF89a" + b"\x00" * 32, "a.gif", "image/gif")
    assert gif.status_code == 415
    assert gif.json()["error"]["code"] == "sandbox.unsupported_type"

    for index in range(3):
        assert (await add_photo(client, sandbox_id, png(bytes([index])))).status_code == 201
    fourth = await add_photo(client, sandbox_id, png(b"\x09"))
    assert fourth.status_code == 409
    assert fourth.json()["error"]["code"] == "sandbox.photo_limit"


async def test_sandbox_unknown_id(client):
    for path in ("sandbox/does-not-exist-0000000", "sandbox/short"):
        response = await client.get(f"/api/public/{path}")
        assert response.status_code == 404
        assert response.json()["error"]["code"] == "sandbox.not_found"
    missing = await add_photo(client, "missing-sandbox-0000000", png())
    assert missing.status_code == 404


async def test_sandbox_acuse_is_idempotent_and_photo_bound(client):
    signature = hashlib.sha256(b"signature").hexdigest()
    first_id, second_id = await new_sandbox(client), await new_sandbox(client)
    await add_photo(client, first_id, png(b"a"))
    await add_photo(client, first_id, png(b"b"))
    await add_photo(client, second_id, png(b"c"))

    acuse = await client.post(
        f"/api/public/sandbox/{first_id}/acuse", json={"signature_sha256": signature}
    )
    assert acuse.status_code == 200, acuse.text
    body = acuse.json()
    assert body["folio"].startswith("DEM-") and len(body["folio"]) == len("DEM-2026-000000")
    assert [f["name"] for f in body["files"]] == ["Identificación", "Comprobante", "Firma"]
    assert body["files"][2]["sha256"] == signature

    again = await client.post(
        f"/api/public/sandbox/{first_id}/acuse",
        json={"signature_sha256": hashlib.sha256(b"other").hexdigest()},
    )
    assert again.json() == body
    state = (await client.get(f"/api/public/sandbox/{first_id}")).json()
    assert state["acuse"] == body

    other = (
        await client.post(
            f"/api/public/sandbox/{second_id}/acuse", json={"signature_sha256": signature}
        )
    ).json()
    assert other["hash"] != body["hash"]

    bad = await client.post(
        f"/api/public/sandbox/{first_id}/acuse", json={"signature_sha256": "nope"}
    )
    assert bad.status_code == 422


async def test_sandbox_creation_is_rate_limited(client):
    for _ in range(5):
        assert (await client.post("/api/public/sandbox")).status_code == 201
    sixth = await client.post("/api/public/sandbox")
    assert sixth.status_code == 429
    assert sixth.json()["error"]["code"] == "rate_limit.too_many_requests"
