"""All async tests and fixtures share one loop and one application lifespan."""
import asyncio
import os
from uuid import uuid4

import pytest_asyncio
from fastapi import APIRouter, Depends
from httpx import ASGITransport, AsyncClient
from sqlalchemy.engine import make_url

from app.config import API_COOKIE, CSRF_COOKIE, MONGO_DB
from app.database import SessionLocal
from app.main import app
from app.models import Entity, User
from app.utils import rate_limit, security
from app.utils.access import require_link_access

test_router = APIRouter(prefix="/api/_test")


@test_router.get("/admin")
async def _admin_only(user: User = Depends(security.require_admin)):
    return {"id": user.id}


@test_router.get("/doc/{doc_id}")
async def _doc(doc_id: str, link=Depends(require_link_access("document", "doc_id"))):
    return {"doc_id": doc_id, "link_id": link.id}


app.include_router(test_router)


@pytest_asyncio.fixture(scope="session", loop_scope="session", autouse=True)
async def application():
    if (
        "test" not in (make_url(os.environ["DATABASE_URL"]).database or "").lower()
        or "test" not in MONGO_DB.lower()
    ):
        raise RuntimeError("Backend tests require disposable test databases")
    # AnyIO-style context managers need entry/exit in the same task, and
    # pytest-asyncio runs fixture setup and teardown in separate tasks.
    ready = asyncio.get_running_loop().create_future()
    stop = asyncio.Event()

    async def run_lifespan():
        try:
            async with app.router.lifespan_context(app):
                ready.set_result(None)
                await stop.wait()
        except BaseException as exc:
            if not ready.done():
                ready.set_exception(exc)
            raise

    task = asyncio.create_task(run_lifespan())
    try:
        await ready
        yield app
    finally:
        stop.set()
        await task


@pytest_asyncio.fixture(loop_scope="session")
async def client(application, monkeypatch):
    # Each client is its own "IP" so per-IP abuse buckets never leak across tests.
    monkeypatch.setattr(rate_limit, "TRUSTED_PROXY_HOPS", 1)
    octets = uuid4().bytes[:3]
    async with AsyncClient(
        transport=ASGITransport(app=application),
        base_url="http://localhost",
        headers={"X-Forwarded-For": "10." + ".".join(str(b) for b in octets)},
    ) as client:
        yield client


async def create_entity(name: str | None = None) -> int:
    async with SessionLocal() as db:
        entity = Entity(name=name or f"Entity {uuid4().hex[:8]}")
        db.add(entity)
        await db.commit()
        return entity.id


async def create_user(
    entity_id: int | None = None,
    email: str | None = None,
    admin: bool = False,
    password: str = "correct-horse-1",
    roles: list[str] | None = None,
    full_name: str | None = None,
) -> dict:
    if entity_id is None:
        entity_id = await create_entity()
    email = email or f"user-{uuid4().hex}@example.com"
    async with SessionLocal() as db:
        user = User(
            entity_id=entity_id,
            email=email,
            full_name=full_name or email.split("@")[0],
            roles=roles or [],
            hashed_password=await security.hash_password(password),
            is_admin=admin,
        )
        db.add(user)
        await db.commit()
        return {"id": user.id, "email": email, "password": password, "entity_id": entity_id}


async def api_headers(user_id: int) -> dict:
    """Cookie-session headers for REST, with the matching CSRF header."""
    async with SessionLocal() as db:
        user = await db.get(User, user_id)
        token = await security.issue_token(db, user)
        await db.commit()
    return {
        "Cookie": f"{API_COOKIE}={token}; {CSRF_COOKIE}=test-csrf",
        "X-CSRF-Token": "test-csrf",
    }
