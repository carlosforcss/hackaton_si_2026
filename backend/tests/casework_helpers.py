import hashlib
from uuid import uuid4

from sqlalchemy import select, text

from app.casework import demo
from app.casework.engine import Actor
from app.casework.ingest import record_extraction, record_upload
from app.database import SessionLocal
from app.models import User
from tests.conftest import api_headers, create_entity


async def make_org() -> dict:
    """An entity with the demo users (ana admin/gestor, luis analista, sofia + diego
    comité), catalog, both published case types and the demo parties."""
    entity_id = await create_entity()
    domain = f"{uuid4().hex[:10]}.example.com"
    async with SessionLocal() as db:
        seeded = await demo.seed_demo(db, entity_id, domain)
        users = {}
        for local, *_ in demo.DEMO_USERS:
            users[local] = (
                await db.scalars(select(User).where(User.email == f"{local}@{domain}"))
            ).one()
    return {
        "entity_id": entity_id,
        "domain": domain,
        "parties": seeded["parties"],
        "headers": {name: await api_headers(user.id) for name, user in users.items()},
        "users": {name: user.id for name, user in users.items()},
    }


async def case_type_id(org: dict, key: str):
    async with SessionLocal() as db:
        return (
            await db.execute(
                text("SELECT id FROM case_types WHERE org_id = :o AND key = :k"),
                {"o": org["entity_id"], "k": key},
            )
        ).scalar_one()


async def walk_credit(org: dict):
    async with SessionLocal() as db:
        return await demo.run_credit_walkthrough(db, org["entity_id"], org["domain"])


async def contact_actor(party_id) -> Actor:
    async with SessionLocal() as db:
        participant = (
            await db.execute(
                text("SELECT id FROM participants WHERE party_id = :p"), {"p": party_id}
            )
        ).scalar_one()
    return Actor("participant", str(participant))


async def upload(case_id, step, requirement, actor, values=None, name=None):
    filename = name or f"{requirement}.pdf"
    async with SessionLocal() as db:
        await record_upload(
            db, case_id, step, requirement,
            filename=filename, storage_key=f"test://{case_id}/{filename}",
            mime_type="application/pdf", sha256=hashlib.sha256(filename.encode()).hexdigest(),
            size_bytes=10, actor=actor,
        )
        if values:
            await record_extraction(db, case_id, requirement, values)
        await db.commit()


async def open_provider(client, org: dict, specialized: bool = True):
    body = {
        "case_type_id": str(await case_type_id(org, "alta_proveedor")),
        "title": "Alta proveedor",
        "parties": [
            {"party_id": str(org["parties"]["empresa"]), "role": "proveedor", "is_primary": True},
            {"party_id": str(org["parties"]["maria"]), "role": "representante_legal"},
        ],
        "attributes": {"servicio_especializado": specialized},
    }
    return await client.post("/api/cases", json=body, headers=org["headers"]["ana"])
