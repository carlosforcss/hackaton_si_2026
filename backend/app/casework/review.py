"""Analyst actions: validate / reject documents, resolve field values."""

from datetime import date, timedelta
from typing import Any
from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession

from app.casework.cases import coerce_attributes, field_definitions
from app.casework.engine import (
    apply_conditions,
    case_steps,
    close_step,
    emit,
    fulfilled_requirements,
    load_case,
    requirements_satisfied,
)
from app.casework.permissions import can_act_on_step, can_work_on_case, forbidden, is_case_owner
from app.casework.sql import execute, jdump, row, rows, scalar
from app.errors import ApiError
from app.models import User

_OPEN_STEP_STATES = ("in_review", "in_progress", "changes_requested")


async def _document(db: AsyncSession, case_id: UUID, requirement: str) -> dict:
    document = await row(
        db,
        """
        SELECT d.*, dt.has_expiry FROM case_documents d
        JOIN document_types dt ON dt.id = d.document_type_id
        WHERE d.case_id = :c AND d.requirement_key = :k
        """,
        c=case_id,
        k=requirement,
    )
    if document is None:
        raise ApiError(404, "case.document_not_found", "Document not found")
    return document


def _can_review_document(user: User, case: dict, steps: list[dict], requirement: str) -> bool:
    """Owners, holders of the fulfilling step's reviewer/assignee role, or -- when the
    step names no reviewer -- anyone holding a reviewer role used elsewhere in the case."""
    if is_case_owner(user, case):
        return True
    roles = set(user.roles or [])
    reviewer_roles = {s["reviewer_role"] for s in steps if s["reviewer_role"]}
    for step in steps:
        if requirement not in fulfilled_requirements(step):
            continue
        if can_act_on_step(user, case, step):
            return True
        if not step["reviewer_role"] and roles & reviewer_roles:
            return True
    return False


async def validate_document(
    db: AsyncSession,
    user: User,
    case_id: UUID,
    requirement: str,
    issued_at: date | None,
    expires_at: date | None,
) -> dict:
    case = await load_case(db, user, case_id)
    steps = await case_steps(db, case_id)
    if not _can_review_document(user, case, steps, requirement):
        raise forbidden()
    document = await _document(db, case_id, requirement)
    if document["status"] != "in_review":
        raise ApiError(409, "case.document_not_in_review", "The document is not awaiting review")

    today = date.today()
    if document["max_age_days"]:
        if issued_at is None:
            raise ApiError(422, "case.issued_at_required", "Issue date is required")
        if issued_at > today:
            raise ApiError(422, "case.invalid_date", "Issue date is in the future")
        if issued_at < today - timedelta(days=document["max_age_days"]):
            raise ApiError(422, "case.document_too_old", "The document is older than allowed")
    if document["has_expiry"]:
        if expires_at is None:
            raise ApiError(422, "case.expires_at_required", "Expiry date is required")
        if expires_at <= today:
            raise ApiError(422, "case.document_expired", "The document is expired")

    await execute(
        db,
        """
        UPDATE case_documents SET status = 'valid', issued_at = :i, expires_at = :e,
               validated_by = :u, validated_at = now()
        WHERE id = :d
        """,
        i=issued_at,
        e=expires_at,
        u=user.id,
        d=document["id"],
    )
    await emit(
        db,
        case_id,
        "document.validated",
        {
            "requirement": requirement,
            "issued_at": issued_at.isoformat() if issued_at else None,
            "expires_at": expires_at.isoformat() if expires_at else None,
        },
        user=user,
    )

    closed: list[str] = []
    for step in steps:
        keys = fulfilled_requirements(step)
        if requirement in keys and step["status"] in _OPEN_STEP_STATES:
            if await requirements_satisfied(db, case_id, keys):
                await close_step(db, case_id, step, user=user, reason="documents_valid")
                closed.append(step["step_key"])
    await db.commit()
    return {"requirement": requirement, "status": "valid", "closed_steps": closed}


async def reject_document(
    db: AsyncSession, user: User, case_id: UUID, requirement: str, note: str
) -> dict:
    case = await load_case(db, user, case_id)
    steps = await case_steps(db, case_id)
    if not _can_review_document(user, case, steps, requirement):
        raise forbidden()
    document = await _document(db, case_id, requirement)
    if document["status"] != "in_review":
        raise ApiError(409, "case.document_not_in_review", "The document is not awaiting review")

    await execute(
        db,
        "UPDATE case_documents SET status = 'rejected' WHERE id = :d",
        d=document["id"],
    )
    await emit(
        db, case_id, "document.rejected", {"requirement": requirement, "note": note}, user=user
    )
    for step in steps:
        if requirement in fulfilled_requirements(step) and step["status"] in _OPEN_STEP_STATES:
            await execute(
                db,
                "UPDATE case_steps SET status = 'changes_requested' WHERE id = :s",
                s=step["id"],
            )
            await execute(
                db,
                """
                UPDATE step_submissions SET review_status = 'changes_requested',
                       reviewed_by_user_id = :u, reviewed_at = now(), review_note = :n
                WHERE id = (SELECT id FROM step_submissions WHERE case_step_id = :s
                            ORDER BY attempt DESC LIMIT 1)
                """,
                u=user.id,
                n=note,
                s=step["id"],
            )
            await emit(
                db,
                case_id,
                "step.changes_requested",
                {"step": step["step_key"], "note": note},
                user=user,
                step_id=step["id"],
            )
    await db.commit()
    return {"requirement": requirement, "status": "rejected"}


async def confirm_field(
    db: AsyncSession,
    user: User,
    case_id: UUID,
    field_key: str,
    *,
    value_id: UUID | None,
    value: Any,
) -> dict:
    case = await load_case(db, user, case_id)
    steps = await case_steps(db, case_id)
    if not can_work_on_case(user, case, steps):
        raise forbidden()
    specs = field_definitions(case["definition"])
    if field_key not in specs:
        raise ApiError(404, "case.unknown_field", "Unknown field", details={"field": field_key})

    if value_id is not None:
        candidate = await row(
            db,
            "SELECT id, status::text AS status FROM case_field_values "
            "WHERE id = :id AND case_id = :c AND field_key = :f",
            id=value_id,
            c=case_id,
            f=field_key,
        )
        if candidate is None:
            raise ApiError(404, "case.value_not_found", "Value not found")
        if candidate["status"] not in ("suggested", "confirmed"):
            raise ApiError(409, "case.value_not_live", "The value is no longer a candidate")
        chosen = candidate["id"]
    else:
        clean = coerce_attributes(case["definition"], {field_key: value})[field_key]
        chosen = await scalar(
            db,
            """
            INSERT INTO case_field_values (case_id, field_key, value, source, status,
                                           created_by_type, created_by_id)
            VALUES (:c, :f, CAST(:v AS jsonb), 'manual', 'suggested', 'user', :u) RETURNING id
            """,
            c=case_id,
            f=field_key,
            v=jdump(clean),
            u=str(user.id),
        )
    await scalar(db, "SELECT confirm_field_value(:v, :u)", v=chosen, u=user.id)
    await apply_conditions(db, case_id)
    await db.commit()
    confirmed = await scalar(
        db, "SELECT attributes -> CAST(:k AS text) FROM cases WHERE id = :c", k=field_key, c=case_id
    )
    return {"field": field_key, "confirmed": confirmed}
