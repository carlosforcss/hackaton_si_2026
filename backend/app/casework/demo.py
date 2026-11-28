"""Demo data: users, parties, published case types and a credit case walked up to
the committee decision (with a razón social conflict between the acta and the CSF).

Uploads and extractions are recorded exactly as the upload endpoints and the
extraction worker will record them; only the file bytes and the LLM call are
simulated.
"""

import hashlib
import json
from datetime import date, timedelta
from pathlib import Path
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.casework import cases, catalog, review
from app.casework.engine import Actor
from app.casework.ingest import record_extraction, record_upload
from app.casework.sql import row, scalar
from app.models import User
from app.utils.security import hash_password

EXAMPLES = Path(__file__).resolve().parents[2] / "examples"
DEMO_PASSWORD = "demo-password-1"

DEMO_USERS = [
    ("ana", "Ana Gestora", ["gestor"], True),
    ("luis", "Luis Analista", ["analista", "compras"], False),
    ("sofia", "Sofía Comité", ["comite_credito"], False),
    ("diego", "Diego Comité", ["comite_credito"], False),
]


async def _user(db: AsyncSession, email: str) -> User:
    found = (await db.scalars(select(User).where(User.email == email))).first()
    assert found is not None
    return found


async def seed_demo(db: AsyncSession, entity_id: int, domain: str = "demo.mx") -> dict:
    """Idempotent per entity. Returns what was created (for the CLI to print).
    `domain` lets tests create several demo organizations (emails are unique)."""
    await catalog.seed_document_types(db, entity_id)
    created_users = []
    for local, name, roles, admin in DEMO_USERS:
        email = f"{local}@{domain}"
        if (await db.scalars(select(User).where(User.email == email))).first():
            continue
        db.add(
            User(
                entity_id=entity_id,
                email=email,
                full_name=name,
                roles=roles,
                is_admin=admin,
                hashed_password=await hash_password(DEMO_PASSWORD),
            )
        )
        created_users.append(email)
    await db.commit()

    owner = await _user(db, f"ana@{domain}")
    if owner.entity_id != entity_id:
        raise RuntimeError("Demo users already exist in another entity")

    await catalog.publish_example_case_types(db, owner)

    names = {
        "empresa": ("legal_entity", "Tortillería La Norteña S.A. de C.V.", "La Norteña", "TNO150301AB1"),
        "maria": ("individual", "María López Chávez", None, "LOCM800101XX1"),
    }
    parties: dict[str, UUID] = {}
    for key, (kind, legal_name, display, tax_id) in names.items():
        found = await row(
            db,
            "SELECT id FROM parties WHERE org_id = :o AND tax_id = :t",
            o=entity_id,
            t=tax_id,
        )
        if found is None:
            created_party = await catalog.create_party(
                db,
                owner,
                {
                    "kind": kind, "legal_name": legal_name, "display_name": display,
                    "tax_id": tax_id, "national_id": None, "email": None, "phone": None,
                },
            )
            parties[key] = created_party["id"]
            if key == "maria":
                await catalog.create_contact(
                    db, owner, created_party["id"],
                    {"full_name": legal_name, "email": "maria@lanortena.mx", "phone": "+526140000000"},
                )
        else:
            parties[key] = found["id"]
    return {"users": created_users, "parties": parties}


def _sha(name: str) -> str:
    return hashlib.sha256(name.encode()).hexdigest()


async def run_credit_walkthrough(
    db: AsyncSession, entity_id: int, domain: str = "demo.mx"
) -> UUID:
    """Opens 'Crédito para La Norteña' and advances it to the committee decision."""
    ana, luis = await _user(db, f"ana@{domain}"), await _user(db, f"luis@{domain}")
    empresa = await scalar(
        db, "SELECT id FROM parties WHERE org_id = :o AND tax_id = 'TNO150301AB1'", o=entity_id
    )
    maria = await scalar(
        db, "SELECT id FROM parties WHERE org_id = :o AND tax_id = 'LOCM800101XX1'", o=entity_id
    )
    credit_type = await scalar(
        db, "SELECT id FROM case_types WHERE org_id = :o AND key = 'credito_pyme'", o=entity_id
    )
    case_id = await cases.open_case(
        db,
        ana,
        case_type_id=credit_type,
        title="Crédito capital de trabajo — La Norteña",
        parties=[
            {"party_id": empresa, "role": "acreditado", "is_primary": True},
            {"party_id": maria, "role": "representante_legal"},
        ],
        attributes={
            "monto": 850000,
            "plazo_meses": 24,
            "destino": "capital_trabajo",
            "sucursal": "Chihuahua Centro",
        },
    )
    contact = await scalar(db, "SELECT id FROM participants WHERE party_id = :p", p=maria)
    maria_actor = Actor("participant", str(contact))
    analyst_actor = Actor("user", str(luis.id))
    meta = {"ip": "189.203.0.10", "user_agent": "iPhone"}
    today = date.today()

    async def deliver(step: str, requirement: str, extracted: dict, actor: Actor, issued=None, expires=None):
        filename = f"{requirement}.pdf"
        await record_upload(
            db, case_id, step, requirement,
            filename=filename, storage_key=f"demo://{case_id}/{filename}",
            mime_type="application/pdf", sha256=_sha(filename), size_bytes=1024,
            actor=actor, capture_meta=meta,
        )
        if extracted:
            await record_extraction(db, case_id, requirement, extracted)
        await db.commit()
        if issued is not None or expires is not None:
            await review.validate_document(db, luis, case_id, requirement, issued, expires)

    await deliver("identificacion", "ine_representante",
                  {"representante_nombre": "MARIA LOPEZ CHAVEZ"}, maria_actor,
                  date(2021, 6, 10), date(2031, 12, 31))
    await deliver("acta_y_poderes", "acta_constitutiva",
                  {"razon_social": "TORTILLERIA LA NORTENA SA DE CV", "fecha_constitucion": "2015-03-01"},
                  maria_actor, date(2015, 3, 1), None)
    await deliver("acta_y_poderes", "poder_representante",
                  {"representante_nombre": "MARIA LOPEZ CHAVEZ"}, maria_actor, date(2019, 8, 20), None)
    await deliver("constancia_fiscal", "csf_acreditado",
                  {"razon_social": "LA NORTENA ALIMENTOS SA DE CV", "rfc": "TNO150301AB1",
                   "regimen_fiscal": "601"},
                  maria_actor, today - timedelta(days=5), None)
    await deliver("estados_financieros", "estados_financieros", {}, maria_actor,
                  today - timedelta(days=60), None)
    await deliver("foto_domicilio", "fotos_negocio", {}, maria_actor, today, None)
    await deliver("consulta_buro", "reporte_buro", {"rfc": "TNO150301AB1", "score_buro": 712},
                  analyst_actor, today, None)
    return case_id
