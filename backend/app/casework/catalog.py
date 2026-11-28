"""Document types, case types and their versions, parties and contacts."""

import json
from pathlib import Path
from uuid import UUID

from sqlalchemy.exc import DBAPIError, IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.casework.logic import check_supported
from app.casework.sql import execute, jdump, row, rows, scalar
from app.errors import ApiError
from app.models import User
from tools.validate_definition import validate

CATALOG_FILE = Path(__file__).resolve().parents[2] / "catalog" / "document_types.json"


async def seed_document_types(db: AsyncSession, entity_id: int) -> int:
    """Loads the seed catalog for an entity; existing keys are left untouched."""
    created = 0
    for item in json.loads(CATALOG_FILE.read_text(encoding="utf-8")):
        created += await execute(
            db,
            """
            INSERT INTO document_types (org_id, key, name, description, applies_to, ownership,
                                        capture, accept, max_age_days, has_expiry)
            VALUES (:org, :key, :name, :description,
                    CAST(CAST(:applies_to AS text[]) AS party_kind[]), CAST(:ownership AS doc_ownership),
                    CAST(:capture AS capture_kind), CAST(:accept AS text[]), :max_age, :has_expiry)
            ON CONFLICT (org_id, key) DO NOTHING
            """,
            org=entity_id,
            key=item["key"],
            name=item["name"],
            description=item["description"],
            applies_to=item.get("applies_to", ["individual", "legal_entity"]),
            ownership=item["ownership"],
            capture=item.get("capture", "file"),
            accept=item.get("accept", ["application/pdf", "image/jpeg", "image/png"]),
            max_age=item.get("max_age_days"),
            has_expiry=item.get("has_expiry", False),
        )
    return created


async def list_document_types(db: AsyncSession, user: User) -> list[dict]:
    return await rows(
        db,
        """
        SELECT id, key, name, description, applies_to::text[] AS applies_to,
               ownership::text AS ownership, capture::text AS capture, accept, max_age_days, has_expiry
        FROM document_types WHERE org_id = :org ORDER BY name
        """,
        org=user.entity_id,
    )


async def _catalog(db: AsyncSession, entity_id: int) -> list[dict]:
    return await rows(
        db,
        """
        SELECT key, applies_to::text[] AS applies_to, ownership::text AS ownership
        FROM document_types WHERE org_id = :org
        """,
        org=entity_id,
    )


async def validated_definition(db: AsyncSession, entity_id: int, definition: dict) -> dict:
    """Schema + graph validation against the entity's catalog, plus `when` support."""
    errors = validate(definition, await _catalog(db, entity_id))
    if not errors:
        for owner in [*definition.get("steps", []), *definition.get("requirements", [])]:
            if "when" in owner:
                try:
                    check_supported(owner["when"])
                except ValueError as exc:
                    errors.append(f"{owner['key']}/when: {exc}")
    if errors:
        raise ApiError(
            422, "definition.invalid", "Definition validation failed", details={"errors": errors}
        )
    return definition


_VERSION_SELECT = """
    SELECT v.id, v.case_type_id, v.version, v.status::text AS status, v.definition,
           v.definition_hash, v.authored_by::text AS authored_by, v.changelog, v.created_at,
           v.published_at
    FROM case_type_versions v
"""


def _summary(version: dict | None, *, with_definition: bool) -> dict | None:
    if version is None:
        return None
    out = {k: version[k] for k in ("id", "version", "status", "definition_hash", "published_at")}
    if with_definition:
        out["definition"] = version["definition"]
    return out


async def list_case_types(db: AsyncSession, user: User) -> list[dict]:
    types = await rows(
        db,
        """
        SELECT id, key, name, category, folio_prefix, description, current_version_id
        FROM case_types WHERE org_id = :org ORDER BY name
        """,
        org=user.entity_id,
    )
    for item in types:
        versions = await rows(
            db,
            _VERSION_SELECT + " WHERE v.case_type_id = :t ORDER BY v.version DESC",
            t=item["id"],
        )
        current = next((v for v in versions if v["id"] == item["current_version_id"]), None)
        item["current_version"] = _summary(current, with_definition=True)
        item["versions"] = [_summary(v, with_definition=False) for v in versions]
    return types


async def _case_type(db: AsyncSession, user: User, case_type_id: UUID) -> dict:
    found = await row(
        db,
        "SELECT * FROM case_types WHERE id = :id AND org_id = :org",
        id=case_type_id,
        org=user.entity_id,
    )
    if found is None:
        raise ApiError(404, "case_type.not_found", "Case type not found")
    return found


async def create_case_type(
    db: AsyncSession, user: User, *, key: str, folio_prefix: str, definition: dict,
    changelog: str | None,
) -> dict:
    await validated_definition(db, user.entity_id, definition)
    try:
        case_type_id = await scalar(
            db,
            """
            INSERT INTO case_types (org_id, key, name, category, folio_prefix, description)
            VALUES (:org, :key, :name, :category, :prefix, :description) RETURNING id
            """,
            org=user.entity_id,
            key=key,
            name=definition["name"],
            category=definition["category"],
            prefix=folio_prefix,
            description=definition.get("description"),
        )
    except IntegrityError as exc:
        await db.rollback()
        raise ApiError(409, "case_type.key_taken", "Case type key already exists") from exc
    version = await _insert_version(db, user, case_type_id, definition, changelog)
    await db.commit()
    return {"id": case_type_id, "key": key, "version": _summary(version, with_definition=False)}


async def _insert_version(
    db: AsyncSession, user: User, case_type_id: UUID, definition: dict, changelog: str | None
) -> dict:
    number = (
        await scalar(
            db,
            "SELECT coalesce(max(version), 0) + 1 FROM case_type_versions WHERE case_type_id = :t",
            t=case_type_id,
        )
    )
    version_id = await scalar(
        db,
        """
        INSERT INTO case_type_versions (case_type_id, version, definition, author_user_id, changelog)
        VALUES (:t, :v, CAST(:d AS jsonb), :u, :c) RETURNING id
        """,
        t=case_type_id,
        v=number,
        d=jdump(definition),
        u=user.id,
        c=changelog,
    )
    found = await row(db, _VERSION_SELECT + " WHERE v.id = :id", id=version_id)
    assert found is not None
    return found


async def create_version(
    db: AsyncSession, user: User, case_type_id: UUID, definition: dict, changelog: str | None
) -> dict:
    await _case_type(db, user, case_type_id)
    await validated_definition(db, user.entity_id, definition)
    version = await _insert_version(db, user, case_type_id, definition, changelog)
    await db.commit()
    return _summary(version, with_definition=True) or {}


async def publish_version(db: AsyncSession, user: User, version_id: UUID) -> dict:
    version = await row(
        db,
        _VERSION_SELECT
        + " JOIN case_types ct ON ct.id = v.case_type_id WHERE v.id = :id AND ct.org_id = :org",
        id=version_id,
        org=user.entity_id,
    )
    if version is None:
        raise ApiError(404, "version.not_found", "Version not found")
    if version["status"] != "draft":
        raise ApiError(409, "version.not_draft", "Only draft versions can be published")
    # Re-validate: the entity catalog may have changed since the draft was saved.
    await validated_definition(db, user.entity_id, version["definition"])
    await execute(
        db,
        """
        UPDATE case_type_versions SET status = 'archived'
        WHERE case_type_id = :t AND status = 'published'
        """,
        t=version["case_type_id"],
    )
    await execute(
        db,
        "UPDATE case_type_versions SET status = 'published', published_at = now() WHERE id = :id",
        id=version_id,
    )
    await execute(
        db,
        "UPDATE case_types SET current_version_id = :v WHERE id = :t",
        v=version_id,
        t=version["case_type_id"],
    )
    await db.commit()
    published = await row(db, _VERSION_SELECT + " WHERE v.id = :id", id=version_id)
    return _summary(published, with_definition=False) or {}


# ── Parties ───────────────────────────────────────────────────────────────────


async def list_parties(db: AsyncSession, user: User, q: str | None, limit: int) -> list[dict]:
    pattern = f"%{q.strip()}%" if q and q.strip() else None
    return await rows(
        db,
        """
        SELECT p.id, p.kind::text AS kind, p.legal_name, p.display_name, p.tax_id, p.email, p.phone,
               COALESCE((SELECT jsonb_agg(jsonb_build_object('id', x.id, 'full_name', x.full_name,
                         'email', x.email, 'phone', x.phone) ORDER BY x.created_at)
                         FROM participants x WHERE x.party_id = p.id), '[]'::jsonb) AS contacts
        FROM parties p
        WHERE p.org_id = :org
          AND (CAST(:pattern AS text) IS NULL OR p.legal_name ILIKE :pattern
               OR p.display_name ILIKE :pattern OR p.tax_id ILIKE :pattern)
        ORDER BY p.legal_name LIMIT :limit
        """,
        org=user.entity_id,
        pattern=pattern,
        limit=limit,
    )


async def create_party(db: AsyncSession, user: User, data: dict) -> dict:
    try:
        party_id = await scalar(
            db,
            """
            INSERT INTO parties (org_id, kind, legal_name, display_name, tax_id, national_id, email, phone)
            VALUES (:org, CAST(:kind AS party_kind), :legal_name, :display_name, :tax_id,
                    :national_id, :email, :phone) RETURNING id
            """,
            org=user.entity_id,
            **data,
        )
    except IntegrityError as exc:
        await db.rollback()
        raise ApiError(409, "party.tax_id_taken", "A party with this RFC already exists") from exc
    await db.commit()
    found = await row(
        db,
        "SELECT id, kind::text AS kind, legal_name, display_name, tax_id, email, phone "
        "FROM parties WHERE id = :id",
        id=party_id,
    )
    assert found is not None
    return {**found, "contacts": []}


async def create_contact(db: AsyncSession, user: User, party_id: UUID, data: dict) -> dict:
    party = await row(
        db,
        "SELECT id FROM parties WHERE id = :id AND org_id = :org",
        id=party_id,
        org=user.entity_id,
    )
    if party is None:
        raise ApiError(404, "party.not_found", "Party not found")
    try:
        contact_id = await scalar(
            db,
            """
            INSERT INTO participants (org_id, party_id, full_name, email, phone)
            VALUES (:org, :party, :full_name, :email, :phone) RETURNING id
            """,
            org=user.entity_id,
            party=party_id,
            **data,
        )
    except DBAPIError as exc:
        await db.rollback()
        raise ApiError(422, "validation_error", "Email or phone is required") from exc
    await db.commit()
    return {"id": contact_id, "party_id": party_id, **data}


EXAMPLES_DIR = Path(__file__).resolve().parents[2] / "examples"
EXAMPLE_CASE_TYPES = (
    ("credito_pyme", "CPY", "credito_pyme.json"),
    ("alta_proveedor", "PRV", "alta_proveedor.json"),
)


async def publish_example_case_types(db: AsyncSession, author: User) -> list[str]:
    """Creates and publishes the bundled example case types the entity lacks.
    Returns the keys created."""
    existing = {t["key"] for t in await list_case_types(db, author) if t["current_version"]}
    created: list[str] = []
    for key, prefix, filename in EXAMPLE_CASE_TYPES:
        if key in existing:
            continue
        definition = json.loads((EXAMPLES_DIR / filename).read_text(encoding="utf-8"))
        made = await create_case_type(
            db, author, key=key, folio_prefix=prefix, definition=definition,
            changelog="Example definition",
        )
        await publish_version(db, author, made["version"]["id"])
        created.append(key)
    return created
