import pytest

from app import mongo

pytestmark = pytest.mark.asyncio(loop_scope="session")


async def test_live(client):
    response = await client.get("/health/live")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


async def test_ready(client):
    response = await client.get("/health/ready")
    assert response.status_code == 200
    assert response.json() == {
        "status": "ready",
        "checks": {"postgres": "ok", "mongo": "ok", "redis": "ok"},
    }


async def test_ready_reports_failed_source_without_details(client, monkeypatch):
    async def failing_ping():
        raise RuntimeError("secret connection detail")

    monkeypatch.setattr(mongo, "ping", failing_ping)
    response = await client.get("/health/ready")
    assert response.status_code == 503
    body = response.json()
    assert body["checks"] == {"postgres": "ok", "mongo": "down", "redis": "ok"}
    assert "secret connection detail" not in response.text
