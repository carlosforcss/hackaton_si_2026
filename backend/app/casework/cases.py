"""Opening, listing and reading cases; audit log; inbox."""

import re
from datetime import date, datetime, timedelta, timezone
from typing import Any
from uuid import UUID

from sqlalchemy.exc import DBAPIError
from sqlalchemy.ext.asyncio import AsyncSession

from app.casework.engine import (
    apply_conditions,
    case_steps,
    load_case,
    step_blockers,
)
from app.casework.fields import InvalidFieldValue, coerce
from app.casework.permissions import can_act_on_step, is_case_owner
from app.casework.sql import jdump, row, rows, scalar
from app.errors import ApiError
from app.models import User

ATTR_KEY = re.compile(r"^[a-z][a-z0-9_]{1,62}$")


def field_definitions(definition: dict) -> dict[str, dict]:
    return {f["key"]: f for f in definition.get("fields", [])}


def coerce_attributes(definition: dict, attributes: dict[str, Any]) -> dict[str, Any]:
    fields = field_definitions(definition)
    clean: dict[str, Any] = {}
    for key, value in attributes.items():
        if key not in fields:
            raise ApiError(422, "case.unknown_field", "Unknown field", details={"field": key})
        try:
            clean[key] = coerce(fields[key], value)
        except InvalidFieldValue as exc:
            raise ApiError(
                422, "case.invalid_field_value", "Invalid field value", details={"field": key}
            ) from exc
    return clean


# ── Open ──────────────────────────────────────────────────────────────────────


async def open_case(
    db: AsyncSession,
    user: User,
    *,
    case_type_id: UUID,
    title: str,
    parties: list[dict],
    attributes: dict[str, Any],
) -> UUID:
    case_type = await row(
        db,
        """
        SELECT ct.id, v.id AS version_id, v.definition FROM case_types ct
        LEFT JOIN case_type_versions v ON v.id = ct.current_version_id AND v.status = 'published'
        WHERE ct.id = :id AND ct.org_id = :org
        """,
        id=case_type_id,
        org=user.entity_id,
    )
    if case_type is None:
        raise ApiError(404, "case_type.not_found", "Case type not found")
    if case_type["version_id"] is None:
        raise ApiError(409, "case_type.not_published", "Case type has no published version")
    definition = case_type["definition"]

    await _validate_parties(db, user, definition, parties)
    clean = coerce_attributes(definition, attributes)

    try:
        case_id = await scalar(
            db,
            "SELECT open_case(:ct, :mgr, :title, CAST(:parties AS jsonb), CAST(:attrs AS jsonb))",
            ct=case_type_id,
            mgr=user.id,
            title=title,
            parties=jdump(
                [
                    {
                        "party_id": str(p["party_id"]),
                        "role": p["role"],
                        "is_primary": bool(p.get("is_primary")),
                    }
                    for p in parties
                ]
            ),
            attrs=jdump(clean),
        )
    except DBAPIError as exc:
        await db.rollback()
        raise ApiError(409, "case.rule_violation", "The case could not be opened") from exc
    await apply_conditions(db, case_id)
    await db.commit()
    return case_id


async def _validate_parties(
    db: AsyncSession, user: User, definition: dict, parties: list[dict]
) -> None:
    def invalid(reason: str) -> ApiError:
        return ApiError(
            422, "case.invalid_parties", "Invalid parties", details={"reason": reason}
        )

    roles = {r["role"]: r for r in definition["party_roles"]}
    primary_role = next(r["role"] for r in definition["party_roles"] if r.get("primary"))

    ids = [p["party_id"] for p in parties]
    found = {
        str(r["id"]): r
        for r in await rows(
            db,
            "SELECT id, kind::text AS kind FROM parties WHERE org_id = :org AND id = ANY(:ids)",
            org=user.entity_id,
            ids=ids,
        )
    }
    seen: set[tuple[str, str]] = set()
    counts: dict[str, int] = {}
    primaries = 0
    for p in parties:
        role, party = p["role"], found.get(str(p["party_id"]))
        if party is None:
            raise ApiError(404, "party.not_found", "Party not found")
        if role not in roles:
            raise invalid("unknown_role")
        if party["kind"] not in roles[role]["kinds"]:
            raise invalid("kind_mismatch")
        if (str(p["party_id"]), role) in seen:
            raise invalid("duplicate")
        seen.add((str(p["party_id"]), role))
        counts[role] = counts.get(role, 0) + 1
        if p.get("is_primary"):
            primaries += 1
            if role != primary_role:
                raise invalid("primary_role")
    if primaries != 1:
        raise invalid("primary_required")
    for role, spec in roles.items():
        if counts.get(role, 0) < spec.get("min", 1):
            raise invalid("missing_role")
        if "max" in spec and counts.get(role, 0) > spec["max"]:
            raise invalid("too_many")


# ── List ──────────────────────────────────────────────────────────────────────


def _coerce_query_value(raw: str) -> Any:
    if raw in ("true", "false"):
        return raw == "true"
    try:
        return int(raw)
    except ValueError:
        pass
    try:
        return float(raw)
    except ValueError:
        return raw


async def list_cases(
    db: AsyncSession,
    user: User,
    *,
    type_key: str | None,
    status: str | None,
    manager: int | None,
    party: str | None,
    role: str | None,
    stage: str | None,
    due_before: date | None,
    q: str | None,
    attrs: dict[str, str],
    limit: int,
    offset: int,
) -> dict:
    where = ["c.org_id = :org"]
    params: dict[str, Any] = {"org": user.entity_id, "limit": limit, "offset": offset}
    if type_key:
        where.append("ct.key = :type_key")
        params["type_key"] = type_key
    if status:
        where.append("c.status = CAST(:status AS case_status)")
        params["status"] = status
    if manager is not None:
        where.append("c.manager_user_id = :manager")
        params["manager"] = manager
    if party or role:
        sub = ["cp.case_id = c.id"]
        if party:
            try:
                UUID(party)
                sub.append("cp.party_id = CAST(:party AS uuid)")
            except ValueError:
                sub.append("p2.tax_id = upper(:party)")
            params["party"] = party
        if role:
            sub.append("cp.role = :role")
            params["role"] = role
        where.append(
            "EXISTS (SELECT 1 FROM case_parties cp JOIN parties p2 ON p2.id = cp.party_id "
            f"WHERE {' AND '.join(sub)})"
        )
    if stage:
        where.append("c.current_stage = :stage")
        params["stage"] = stage
    if due_before:
        where.append("c.due_at < :due_before")
        params["due_before"] = datetime.combine(due_before, datetime.min.time(), timezone.utc)
    if q and q.strip():
        where.append(
            "(c.search @@ plainto_tsquery('spanish', :q) OR p.legal_name ILIKE :qlike "
            "OR p.tax_id ILIKE :qlike OR c.folio ILIKE :qlike)"
        )
        params["q"] = q.strip()
        params["qlike"] = f"%{q.strip()}%"

    for index, (raw_key, raw_value) in enumerate(attrs.items()):
        key, _, op = raw_key.partition(".")
        if not ATTR_KEY.match(key) or op not in ("", "gte", "lte"):
            raise ApiError(422, "validation_error", "Invalid attribute filter")
        params[f"ak{index}"], params[f"av{index}"] = key, raw_value
        if op:
            try:
                params[f"av{index}"] = float(raw_value)
            except ValueError as exc:
                raise ApiError(422, "validation_error", "Invalid attribute filter") from exc
            comparator = ">=" if op == "gte" else "<="
            where.append(
                f"(c.attributes->>CAST(:ak{index} AS text))::numeric {comparator} CAST(:av{index} AS numeric)"
            )
        else:
            params[f"av{index}"] = jdump(_coerce_query_value(raw_value))
            where.append(
                f"c.attributes @> jsonb_build_object(CAST(:ak{index} AS text), "
                f"CAST(:av{index} AS jsonb))"
            )

    clause = " AND ".join(where)
    base = f"""
        FROM cases c
        JOIN case_types ct ON ct.id = c.case_type_id
        LEFT JOIN parties p ON p.id = c.primary_party_id
        JOIN users m ON m.id = c.manager_user_id
        WHERE {clause}
    """
    total = await scalar(db, f"SELECT count(*) {base}", **params)
    items = await rows(
        db,
        f"""
        SELECT c.id, c.folio, c.title, c.status::text AS status, c.progress, c.current_stage,
               c.due_at, c.opened_at, c.attributes, ct.key AS case_type_key, ct.name AS case_type_name,
               p.legal_name AS titular, p.tax_id AS titular_tax_id,
               m.id AS manager_id, m.full_name AS manager_name,
               CASE WHEN ns.step_key IS NULL THEN NULL ELSE jsonb_build_object(
                 'key', ns.step_key, 'name', ns.name, 'due_at', ns.due_at,
                 'assignee', jsonb_build_object(
                   'type', ns.assignee_type::text, 'role', ns.assignee_role,
                   'name', CASE ns.assignee_type
                             WHEN 'manager' THEN m.full_name
                             WHEN 'user' THEN ns.user_name
                             WHEN 'participant' THEN ns.participant_name
                           END)) END AS next_step
        FROM cases c
        JOIN case_types ct ON ct.id = c.case_type_id
        LEFT JOIN parties p ON p.id = c.primary_party_id
        JOIN users m ON m.id = c.manager_user_id
        LEFT JOIN LATERAL (
          SELECT s.step_key, s.name, s.due_at, s.assignee_type, s.assignee_role,
                 su.full_name AS user_name, sp.full_name AS participant_name
          FROM case_steps s
          LEFT JOIN users su ON su.id = s.assignee_user_id
          LEFT JOIN participants sp ON sp.id = s.assignee_participant_id
          WHERE s.case_id = c.id
            AND s.status IN ('in_review', 'in_progress', 'changes_requested', 'ready', 'blocked')
          ORDER BY (s.status = 'blocked'), s.position
          LIMIT 1
        ) ns ON true
        WHERE {clause}
        ORDER BY c.opened_at DESC LIMIT :limit OFFSET :offset
        """,
        **params,
    )
    return {"items": items, "total": total}


# ── Detail ────────────────────────────────────────────────────────────────────


async def case_detail(db: AsyncSession, user: User, case_id: UUID) -> dict:
    case = await load_case(db, user, case_id)
    definition = case["definition"]
    steps = await case_steps(db, case_id)

    manager = await row(
        db, "SELECT id, full_name FROM users WHERE id = :id", id=case["manager_user_id"]
    )
    parties = await rows(
        db,
        """
        SELECT cp.role, cp.is_primary, p.id AS party_id, p.kind::text AS kind, p.legal_name,
               p.tax_id,
               COALESCE((SELECT jsonb_agg(jsonb_build_object('id', x.id, 'full_name', x.full_name,
                         'email', x.email, 'phone', x.phone) ORDER BY x.created_at)
                         FROM participants x WHERE x.party_id = p.id), '[]'::jsonb) AS contacts
        FROM case_parties cp JOIN parties p ON p.id = cp.party_id
        WHERE cp.case_id = :id ORDER BY cp.is_primary DESC, cp.role
        """,
        id=case_id,
    )
    role_labels = {r["role"]: r["label"] for r in definition["party_roles"]}
    for party in parties:
        party["role_label"] = role_labels.get(party["role"], party["role"])

    documents = await rows(
        db,
        """
        SELECT d.requirement_key AS key, d.label, d.status::text AS status, d.required,
               d.party_id, p.legal_name AS party_name, d.issued_at, d.expires_at, d.max_age_days,
               d.validated_at, d.reused_from_id, rc.id AS reused_case_id, rc.folio AS reused_folio,
               dt.key AS type_key, dt.name AS type_name, dt.has_expiry, dt.capture::text AS capture,
               e.id AS evidence_id, e.filename, e.mime_type, e.sha256, e.capture_meta,
               (e.storage_key LIKE 'files/%') AS has_file, e.created_at AS evidence_at
        FROM case_documents d
        JOIN document_types dt ON dt.id = d.document_type_id
        LEFT JOIN parties p ON p.id = d.party_id
        LEFT JOIN evidences e ON e.id = d.current_evidence_id
        LEFT JOIN case_documents rd ON rd.id = d.reused_from_id
        LEFT JOIN cases rc ON rc.id = rd.case_id
        WHERE d.case_id = :id ORDER BY d.requirement_key
        """,
        id=case_id,
    )
    fulfilled_by: dict[str, list[str]] = {}
    for step in steps:
        for key in (step["config"] or {}).get("fulfills", []):
            fulfilled_by.setdefault(key, []).append(step["step_key"])
        produces = (step["config"] or {}).get("produces")
        if produces:
            fulfilled_by.setdefault(produces, []).append(step["step_key"])
    for document in documents:
        document["fulfilled_by"] = fulfilled_by.get(document["key"], [])

    values = await rows(
        db,
        """
        SELECT v.id, v.field_key, v.value, v.source::text AS source, v.status::text AS status,
               v.confidence, v.created_at, d.requirement_key AS document, d.label AS document_label
        FROM case_field_values v LEFT JOIN case_documents d ON d.id = v.document_id
        WHERE v.case_id = :id AND v.status IN ('suggested', 'confirmed')
        ORDER BY v.created_at
        """,
        id=case_id,
    )
    fields = []
    for spec in definition.get("fields", []):
        candidates = [v for v in values if v["field_key"] == spec["key"]]
        distinct = {jdump(v["value"]) for v in candidates}
        fields.append(
            {
                "key": spec["key"],
                "label": spec["label"],
                "type": spec["type"],
                "options": spec.get("options"),
                "filterable": bool(spec.get("filterable")),
                "on_conflict": spec.get("on_conflict", "flag"),
                "sources": spec.get("sources", []),
                "confirmed": case["attributes"].get(spec["key"]),
                "candidates": candidates,
                "conflict": len(distinct) > 1,
            }
        )

    latest = {
        r["case_step_id"]: r
        for r in await rows(
            db,
            """
            SELECT DISTINCT ON (s.case_step_id) s.case_step_id, s.attempt, s.data,
                   s.review_status::text AS review_status, s.review_note, s.submitted_at
            FROM step_submissions s JOIN case_steps cs ON cs.id = s.case_step_id
            WHERE cs.case_id = :id ORDER BY s.case_step_id, s.attempt DESC
            """,
            id=case_id,
        )
    }
    participant_names = {
        r["id"]: r["full_name"]
        for r in await rows(
            db,
            "SELECT id, full_name FROM participants WHERE id IN "
            "(SELECT assignee_participant_id FROM case_steps WHERE case_id = :id)",
            id=case_id,
        )
    }
    step_defs = {s["key"]: s for s in definition["steps"]}
    step_views = []
    for step in steps:
        spec = step_defs.get(step["step_key"], {})
        assignee = {"type": step["assignee_type"], "role": step["assignee_role"]}
        if step["assignee_type"] == "participant":
            assignee["name"] = participant_names.get(step["assignee_participant_id"])
        elif step["assignee_type"] == "manager":
            assignee["name"] = manager["full_name"] if manager else None
        blockers = (
            await step_blockers(db, step["id"])
            if step["kind"] == "approval"
            and step["status"] in ("ready", "in_progress", "in_review", "changes_requested")
            else []
        )
        step_views.append(
            {
                "id": step["id"],
                "key": step["step_key"],
                "name": step["name"],
                "description": spec.get("description"),
                "kind": step["kind"],
                "stage": step["stage_key"],
                "status": step["status"],
                "depends_on": step["depends_on"],
                "requires_review": step["requires_review"],
                "reviewer_role": step["reviewer_role"],
                "assignee": assignee,
                "config": step["config"],
                "due_at": step["due_at"],
                "completed_at": step["completed_at"],
                "can_act": can_act_on_step(user, case, step),
                "can_override": step["kind"] == "approval"
                and step["status"] not in ("completed", "skipped", "cancelled")
                and is_case_owner(user, case),
                "latest_submission": latest.get(step["id"]),
                "blockers": [{"kind": b["kind"], "ref": b["ref"]} for b in blockers],
            }
        )

    stages = definition.get("stages") or [
        {"key": k, "name": k} for k in dict.fromkeys(s["stage_key"] for s in steps if s["stage_key"])
    ]
    return {
        "id": case["id"],
        "folio": case["folio"],
        "title": case["title"],
        "status": case["status"],
        "progress": case["progress"],
        "current_stage": case["current_stage"],
        "due_at": case["due_at"],
        "opened_at": case["opened_at"],
        "closed_at": case["closed_at"],
        "external_ref": case["external_ref"],
        "attributes": case["attributes"],
        "case_type": {
            "key": case["case_type_key"],
            "name": case["case_type_name"],
            "version": case["definition_version"],
        },
        "definition_version": case["definition_version"],
        "manager": manager,
        "parties": parties,
        "stages": stages,
        "steps": step_views,
        "documents": documents,
        "fields": fields,
    }


# ── Audit log ─────────────────────────────────────────────────────────────────


async def list_events(
    db: AsyncSession, user: User, case_id: UUID, after: int, limit: int
) -> list[dict]:
    await load_case(db, user, case_id)
    return await rows(
        db,
        """
        SELECT e.seq, e.occurred_at, e.actor_type::text AS actor_type, e.event_type, e.payload,
               e.hash, COALESCE(u.full_name, pa.full_name) AS actor_name, cs.step_key
        FROM case_events e
        LEFT JOIN users u ON e.actor_type = 'user' AND u.id::text = e.actor_id
        LEFT JOIN participants pa ON e.actor_type = 'participant' AND pa.id::text = e.actor_id
        LEFT JOIN case_steps cs ON cs.id = e.case_step_id
        WHERE e.case_id = :id AND e.seq > :after ORDER BY e.seq LIMIT :limit
        """,
        id=case_id,
        after=after,
        limit=limit,
    )


async def verify_chain(db: AsyncSession, user: User, case_id: UUID) -> dict:
    await load_case(db, user, case_id)
    result = await row(db, "SELECT ok, broken_at FROM verify_case_chain(:id)", id=case_id)
    checked = await scalar(db, "SELECT count(*) FROM case_events WHERE case_id = :id", id=case_id)
    assert result is not None
    return {"ok": result["ok"], "broken_at": result["broken_at"], "events": checked}


# ── Inbox ─────────────────────────────────────────────────────────────────────


def _due_state(due_at: datetime | None) -> str:
    if due_at is None:
        return "none"
    now = datetime.now(timezone.utc)
    if due_at < now:
        return "overdue"
    return "soon" if due_at < now + timedelta(days=3) else "ok"


async def inbox(db: AsyncSession, user: User) -> list[dict]:
    items = await rows(
        db,
        """
        SELECT step_id, step_key, step_name, kind, status::text AS status, due_at, case_id, folio,
               title, case_type, titular
        FROM inbox_items
        WHERE org_id = :org AND (
          (status IN ('ready', 'in_progress', 'changes_requested') AND (
              assignee_user_id = :uid
              OR (assignee_type = 'manager' AND manager_user_id = :uid)
              OR assignee_role = ANY(:roles)))
          OR (status = 'in_review' AND (
              reviewer_role = ANY(:roles) OR manager_user_id = :uid OR assignee_role = ANY(:roles)))
        )
        ORDER BY due_at NULLS LAST, folio
        """,
        org=user.entity_id,
        uid=user.id,
        roles=list(user.roles or []),
    )
    for item in items:
        item["action"] = "review" if item["status"] == "in_review" else "execute"
        item["due_state"] = _due_state(item["due_at"])
    return items
