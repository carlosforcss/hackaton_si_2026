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


_DOC_TYPE_COLUMNS = """
    dt.id, dt.key, dt.name, dt.description, dt.applies_to::text[] AS applies_to,
    dt.ownership::text AS ownership, dt.capture::text AS capture, dt.accept, dt.max_age_days,
    dt.has_expiry, dt.archived_at,
    (SELECT count(DISTINCT ct.id)
       FROM case_types ct JOIN case_type_versions v ON v.case_type_id = ct.id
      WHERE ct.org_id = dt.org_id
        AND jsonb_path_exists(v.definition, '$.requirements[*] ? (@.document_type == $k)',
                              jsonb_build_object('k', dt.key))) AS used_in_case_types,
    (SELECT count(*) FROM case_documents d WHERE d.document_type_id = dt.id) AS used_in_cases
"""


async def list_document_types(db: AsyncSession, user: User) -> list[dict]:
    return await rows(
        db,
        f"SELECT {_DOC_TYPE_COLUMNS} FROM document_types dt WHERE dt.org_id = :org ORDER BY dt.name",
        org=user.entity_id,
    )


async def _document_type(db: AsyncSession, user: User, key: str) -> dict:
    found = await row(
        db,
        f"SELECT {_DOC_TYPE_COLUMNS} FROM document_types dt WHERE dt.org_id = :org AND dt.key = :key",
        org=user.entity_id,
        key=key,
    )
    if found is None:
        raise ApiError(404, "document_type.not_found", "Document type not found")
    return found


async def create_document_type(db: AsyncSession, user: User, data: dict) -> dict:
    try:
        await execute(
            db,
            """
            INSERT INTO document_types (org_id, key, name, description, applies_to, ownership,
                                        max_age_days, has_expiry)
            VALUES (:org, :key, :name, :description,
                    CAST(CAST(:applies_to AS text[]) AS party_kind[]), CAST(:ownership AS doc_ownership),
                    :max_age_days, :has_expiry)
            """,
            org=user.entity_id,
            key=data["key"],
            name=data["name"],
            description=data["description"],
            applies_to=sorted(set(data["applies_to"])),
            ownership=data["ownership"],
            max_age_days=data.get("max_age_days"),
            has_expiry=data["has_expiry"],
        )
    except IntegrityError as exc:
        await db.rollback()
        raise ApiError(409, "document_type.key_taken", "Document type key already exists") from exc
    await db.commit()
    return await _document_type(db, user, data["key"])


async def update_document_type(db: AsyncSession, user: User, key: str, changes: dict) -> dict:
    await _document_type(db, user, key)
    if "applies_to" in changes:
        changes = {**changes, "applies_to": sorted(set(changes["applies_to"]))}
    assignments = {
        "name": "name = :name",
        "description": "description = :description",
        "applies_to": "applies_to = CAST(CAST(:applies_to AS text[]) AS party_kind[])",
        "max_age_days": "max_age_days = :max_age_days",
        "has_expiry": "has_expiry = :has_expiry",
    }
    sets = [assignments[name] for name in assignments if name in changes]
    if sets:
        await execute(
            db,
            f"UPDATE document_types SET {', '.join(sets)} WHERE org_id = :org AND key = :key",
            org=user.entity_id,
            key=key,
            **{name: changes[name] for name in assignments if name in changes},
        )
        await db.commit()
    return await _document_type(db, user, key)


async def set_document_type_archived(
    db: AsyncSession, user: User, key: str, archived: bool
) -> dict:
    await _document_type(db, user, key)
    await execute(
        db,
        "UPDATE document_types SET archived_at = "
        + ("COALESCE(archived_at, now())" if archived else "NULL")
        + " WHERE org_id = :org AND key = :key",
        org=user.entity_id,
        key=key,
    )
    await db.commit()
    return await _document_type(db, user, key)


async def delete_document_type(db: AsyncSession, user: User, key: str) -> None:
    found = await _document_type(db, user, key)
    if found["used_in_case_types"] + found["used_in_cases"] > 0:
        raise ApiError(409, "document_type.in_use", "Document type is in use")
    await execute(
        db, "DELETE FROM document_types WHERE org_id = :org AND key = :key",
        org=user.entity_id, key=key,
    )
    await db.commit()


async def _catalog(db: AsyncSession, entity_id: int) -> list[dict]:
    # Archived types are not offered to new definitions.
    return await rows(
        db,
        """
        SELECT key, applies_to::text[] AS applies_to, ownership::text AS ownership
        FROM document_types WHERE org_id = :org AND archived_at IS NULL
        """,
        org=entity_id,
    )


async def definition_errors(
    db: AsyncSession, entity_id: int, definition: dict, extra_catalog: list[dict] | None = None
) -> list[str]:
    """Schema + graph validation against the entity's catalog, plus `when` support.

    `extra_catalog` adds document types that do not exist yet (agent plans)."""
    catalog_rows = [*await _catalog(db, entity_id), *(extra_catalog or [])]
    errors = validate(definition, catalog_rows)
    if not errors:
        for owner in [*definition.get("steps", []), *definition.get("requirements", [])]:
            if "when" in owner:
                try:
                    check_supported(owner["when"])
                except ValueError as exc:
                    errors.append(f"{owner['key']}/when: {exc}")
    return errors


async def validated_definition(db: AsyncSession, entity_id: int, definition: dict) -> dict:
    errors = await definition_errors(db, entity_id, definition)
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
        SELECT ct.id, ct.key, ct.name, ct.category, ct.folio_prefix, ct.description,
               ct.current_version_id,
               (SELECT count(*) FROM cases c
                 WHERE c.case_type_id = ct.id AND c.status IN ('open', 'on_hold')) AS open_cases,
               (SELECT percentile_cont(0.5) WITHIN GROUP (
                         ORDER BY CAST(extract(epoch FROM c.closed_at - c.opened_at) AS double precision) / 86400.0)
                  FROM cases c
                 WHERE c.case_type_id = ct.id AND c.status = 'completed'
                   AND c.closed_at IS NOT NULL) AS median_completion_days
        FROM case_types ct WHERE ct.org_id = :org ORDER BY ct.name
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
    changelog: str | None, authored_by: str = "user",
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
    version = await _insert_version(db, user, case_type_id, definition, changelog, authored_by)
    await db.commit()
    return {"id": case_type_id, "key": key, "version": _summary(version, with_definition=False)}


async def _insert_version(
    db: AsyncSession, user: User, case_type_id: UUID, definition: dict, changelog: str | None,
    authored_by: str = "user",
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
        INSERT INTO case_type_versions
            (case_type_id, version, definition, author_user_id, changelog, authored_by)
        VALUES (:t, :v, CAST(:d AS jsonb), :u, :c, CAST(:by AS authored_by)) RETURNING id
        """,
        t=case_type_id,
        v=number,
        d=jdump(definition),
        u=user.id,
        c=changelog,
        by=authored_by,
    )
    found = await row(db, _VERSION_SELECT + " WHERE v.id = :id", id=version_id)
    assert found is not None
    return found


async def create_version(
    db: AsyncSession, user: User, case_type_id: UUID, definition: dict, changelog: str | None
) -> dict:
    await _case_type(db, user, case_type_id)
    draft = await scalar(
        db,
        "SELECT id FROM case_type_versions WHERE case_type_id = :t AND status = 'draft'",
        t=case_type_id,
    )
    if draft is not None:
        raise ApiError(
            409, "version.draft_exists", "A draft already exists", details={"draft_id": str(draft)}
        )
    await validated_definition(db, user.entity_id, definition)
    version = await _insert_version(db, user, case_type_id, definition, changelog)
    await db.commit()
    return _summary(version, with_definition=True) or {}


async def _scoped_version(db: AsyncSession, user: User, version_id: UUID) -> dict:
    found = await row(
        db,
        _VERSION_SELECT
        + " JOIN case_types ct ON ct.id = v.case_type_id WHERE v.id = :id AND ct.org_id = :org",
        id=version_id,
        org=user.entity_id,
    )
    if found is None:
        raise ApiError(404, "version.not_found", "Version not found")
    return found


async def get_version(db: AsyncSession, user: User, version_id: UUID) -> dict:
    found = await _scoped_version(db, user, version_id)
    key_name = await row(
        db, "SELECT key, name FROM case_types WHERE id = :id", id=found["case_type_id"]
    )
    assert key_name is not None
    return {
        "id": found["id"],
        "case_type_id": found["case_type_id"],
        "key": key_name["key"],
        "name": key_name["name"],
        "version": found["version"],
        "status": found["status"],
        "definition": found["definition"],
        "definition_hash": found["definition_hash"],
        "changelog": found["changelog"],
        "published_at": found["published_at"],
    }


MAX_DEFINITION_BYTES = 512 * 1024


async def save_draft(
    db: AsyncSession, user: User, version_id: UUID, definition: dict, changelog: str | None
) -> dict:
    """Stores a draft as is: drafts may be invalid; validation happens on demand and on publish."""
    if len(jdump(definition).encode("utf-8")) > MAX_DEFINITION_BYTES:
        raise ApiError(413, "definition.too_large", "Definition is too large")
    found = await _scoped_version(db, user, version_id)
    if found["status"] != "draft":
        raise ApiError(409, "version.not_draft", "Only draft versions can be edited")
    await execute(
        db,
        """
        UPDATE case_type_versions
        SET definition = CAST(:d AS jsonb), changelog = COALESCE(:c, changelog)
        WHERE id = :id
        """,
        d=jdump(definition),
        c=changelog,
        id=version_id,
    )
    await db.commit()
    saved = await row(db, _VERSION_SELECT + " WHERE v.id = :id", id=version_id)
    return _summary(saved, with_definition=False) or {}


async def publish_version(db: AsyncSession, user: User, version_id: UUID) -> dict:
    version = await _scoped_version(db, user, version_id)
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
                         FROM participants x WHERE x.party_id = p.id), '[]'::jsonb) AS contacts,
               (SELECT count(DISTINCT c.id) FROM case_parties cp JOIN cases c ON c.id = cp.case_id
                 WHERE cp.party_id = p.id AND c.status IN ('open', 'on_hold')) AS open_cases,
               (SELECT max(c.updated_at) FROM case_parties cp JOIN cases c ON c.id = cp.case_id
                 WHERE cp.party_id = p.id) AS last_activity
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


async def party_detail(db: AsyncSession, user: User, party_id: UUID) -> dict:
    party = await row(
        db,
        """
        SELECT p.id, p.kind::text AS kind, p.legal_name, p.display_name, p.tax_id, p.email, p.phone,
               COALESCE((SELECT jsonb_agg(jsonb_build_object('id', x.id, 'full_name', x.full_name,
                         'email', x.email, 'phone', x.phone) ORDER BY x.created_at)
                         FROM participants x WHERE x.party_id = p.id), '[]'::jsonb) AS contacts
        FROM parties p WHERE p.id = :id AND p.org_id = :org
        """,
        id=party_id,
        org=user.entity_id,
    )
    if party is None:
        raise ApiError(404, "party.not_found", "Party not found")
    party["documents"] = await rows(
        db,
        """
        SELECT d.requirement_key AS requirement, d.label, dt.name AS document_type_name,
               d.status::text AS status, d.issued_at, d.expires_at, c.id AS case_id, c.folio,
               e.filename, e.sha256,
               (SELECT count(*) FROM evidences ev WHERE ev.document_id = d.id) AS files_count,
               (dt.ownership = 'party' AND d.status = 'valid'
                AND (d.expires_at IS NULL OR d.expires_at > current_date)
                AND (d.max_age_days IS NULL OR d.issued_at >= current_date - d.max_age_days)
               ) AS reusable
        FROM case_documents d
        JOIN cases c ON c.id = d.case_id
        JOIN document_types dt ON dt.id = d.document_type_id
        LEFT JOIN evidences e ON e.id = d.current_evidence_id
        WHERE d.party_id = :id AND c.org_id = :org
        ORDER BY c.opened_at DESC, d.requirement_key
        """,
        id=party_id,
        org=user.entity_id,
    )
    party["cases"] = await rows(
        db,
        """
        SELECT DISTINCT ON (c.id) c.id, c.folio, c.title, c.status::text AS status, c.progress,
               c.opened_at, cp.role
        FROM case_parties cp JOIN cases c ON c.id = cp.case_id
        WHERE cp.party_id = :id AND c.org_id = :org
        ORDER BY c.id, cp.is_primary DESC
        """,
        id=party_id,
        org=user.entity_id,
    )
    party["cases"].sort(key=lambda item: item["opened_at"], reverse=True)
    party["events"] = await rows(
        db,
        """
        SELECT ev.seq, ev.occurred_at, ev.event_type, c.folio, c.id AS case_id, ev.payload,
               CASE ev.actor_type
                 WHEN 'user' THEN (SELECT u.full_name FROM users u WHERE u.id::text = ev.actor_id)
                 WHEN 'participant' THEN (SELECT x.full_name FROM participants x
                                          WHERE x.id::text = ev.actor_id)
               END AS actor_name
        FROM case_events ev JOIN cases c ON c.id = ev.case_id
        WHERE c.org_id = :org
          AND c.id IN (SELECT cp.case_id FROM case_parties cp WHERE cp.party_id = :id)
        ORDER BY ev.occurred_at DESC, ev.id DESC LIMIT 50
        """,
        id=party_id,
        org=user.entity_id,
    )
    return party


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
    ("ingreso_colaborador", "ING", "ingreso_colaborador.json"),
)


def flow_templates() -> list[dict]:
    """The bundled example definitions, offered as starting points for new flows."""
    out = []
    for key, prefix, filename in EXAMPLE_CASE_TYPES:
        definition = json.loads((EXAMPLES_DIR / filename).read_text(encoding="utf-8"))
        out.append(
            {
                "key": key,
                "name": definition["name"],
                "category": definition["category"],
                "folio_prefix": prefix,
                "description": definition.get("description"),
                "definition": definition,
            }
        )
    return out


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
