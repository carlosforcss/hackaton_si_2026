"""Step actions performed by internal users."""

from typing import Any
from uuid import UUID

from sqlalchemy.exc import DBAPIError
from sqlalchemy.ext.asyncio import AsyncSession

from app.casework.cases import coerce_attributes
from app.casework.engine import (
    Actor,
    apply_conditions,
    close_step,
    emit,
    fulfilled_requirements,
    load_case,
    requirements_satisfied,
    step_blockers,
    user_actor,
)
from app.casework.permissions import can_act_on_step, forbidden, is_case_owner
from app.casework.sql import execute, jdump, row, rows, scalar
from app.errors import ApiError
from app.models import User

ACTIONABLE = ("ready", "in_progress", "changes_requested", "in_review")


async def _step(db: AsyncSession, user: User, case_id: UUID, step_key: str) -> tuple[dict, dict]:
    case = await load_case(db, user, case_id)
    step = await row(
        db,
        "SELECT * FROM case_steps WHERE case_id = :c AND step_key = :k",
        c=case_id,
        k=step_key,
    )
    if step is None:
        raise ApiError(404, "case.step_not_found", "Step not found")
    if not can_act_on_step(user, case, step):
        raise forbidden()
    return case, step


def _actionable(step: dict) -> None:
    if step["status"] not in ACTIONABLE:
        raise ApiError(409, "case.step_not_actionable", "The step cannot be worked on right now")


async def _next_attempt(db: AsyncSession, step_id: UUID) -> int:
    return await scalar(
        db,
        "SELECT coalesce(max(attempt), 0) + 1 FROM step_submissions WHERE case_step_id = :s",
        s=step_id,
    )


async def _record_submission(
    db: AsyncSession, step: dict, actor: Actor, data: dict, review_status: str = "pending"
) -> UUID:
    return await scalar(
        db,
        """
        INSERT INTO step_submissions (case_step_id, attempt, data, submitted_by_type,
                                      submitted_by_user_id, submitted_by_participant_id,
                                      review_status)
        VALUES (:s, :a, CAST(:data AS jsonb), CAST(:atype AS actor_type),
                CAST(:uid AS integer), CAST(:pid AS uuid), CAST(:rs AS review_status))
        RETURNING id
        """,
        s=step["id"],
        a=await _next_attempt(db, step["id"]),
        data=jdump(data),
        atype=actor.kind,
        uid=int(actor.id) if actor.kind == "user" and actor.id else None,
        pid=actor.id if actor.kind == "participant" else None,
        rs=review_status,
    )


async def _confirm_manual(
    db: AsyncSession, case_id: UUID, step: dict, user: User, field_key: str, value: Any
) -> None:
    value_id = await scalar(
        db,
        """
        INSERT INTO case_field_values (case_id, field_key, value, source, case_step_id, status,
                                       created_by_type, created_by_id)
        VALUES (:c, :f, CAST(:v AS jsonb), 'manual', :s, 'suggested', 'user', :u) RETURNING id
        """,
        c=case_id,
        f=field_key,
        v=jdump(value),
        s=step["id"],
        u=str(user.id),
    )
    await scalar(db, "SELECT confirm_field_value(:v, :u)", v=value_id, u=user.id)


def _start(step: dict) -> str:
    return (
        "UPDATE case_steps SET status = CASE WHEN status IN ('ready', 'changes_requested') "
        "THEN 'in_progress' ELSE status END, started_at = coalesce(started_at, now()) "
        "WHERE id = :s"
    )


async def submit_step(
    db: AsyncSession,
    user: User,
    case_id: UUID,
    step_key: str,
    *,
    data: dict[str, Any],
    decision: str | None,
    note: str | None,
) -> dict:
    case, step = await _step(db, user, case_id, step_key)
    _actionable(step)
    kind = step["kind"]
    config = step["config"] or {}
    result: dict[str, Any]

    if kind == "form":
        captures = config.get("captures", [])
        unknown = [k for k in data if k not in captures]
        if unknown or not data:
            raise ApiError(
                422, "case.form_invalid", "Invalid form data", details={"fields": unknown}
            )
        clean = coerce_attributes(case["definition"], data)
        await _record_submission(db, step, user_actor(user), clean)
        for key, value in clean.items():
            await _confirm_manual(db, case_id, step, user, key, value)
        await emit(db, case_id, "step.submitted", {"step": step_key, "fields": clean},
                   user=user, step_id=step["id"])
        await apply_conditions(db, case_id)
        await close_step(db, case_id, step, user=user, reason="form_submitted")
        result = {"status": "completed"}

    elif kind == "checklist":
        items = config.get("items", [])
        checked = data.get("checked")
        valid = (
            isinstance(checked, list)
            and all(isinstance(i, int) and not isinstance(i, bool) and 0 <= i < len(items)
                    for i in checked)
        )
        if not valid:
            raise ApiError(422, "case.form_invalid", "Invalid checklist data")
        unique = sorted(set(checked))
        await _record_submission(db, step, user_actor(user), {"checked": unique})
        await emit(db, case_id, "step.submitted", {"step": step_key, "checked": unique},
                   user=user, step_id=step["id"])
        if len(unique) == len(items):
            await close_step(db, case_id, step, user=user, reason="checklist_complete")
            result = {"status": "completed"}
        else:
            await execute(db, _start(step), s=step["id"])
            result = {"status": "in_progress"}

    elif kind == "external_action":
        reference_field = config.get("reference_field")
        reference = data.get("reference")
        if reference_field:
            if reference is None:
                raise ApiError(422, "case.form_invalid", "A reference value is required")
            clean = coerce_attributes(case["definition"], {reference_field: reference})
            await _confirm_manual(db, case_id, step, user, reference_field, clean[reference_field])
            await _record_submission(db, step, user_actor(user), {"reference": clean[reference_field]})
            await emit(db, case_id, "step.submitted",
                       {"step": step_key, "reference": clean[reference_field]},
                       user=user, step_id=step["id"])
        else:
            await _record_submission(db, step, user_actor(user), {})
            await emit(db, case_id, "step.submitted", {"step": step_key}, user=user,
                       step_id=step["id"])
        if fulfilled_requirements(step) and not await requirements_satisfied(
            db, case_id, fulfilled_requirements(step)
        ):
            await execute(db, _start(step), s=step["id"])
            result = {"status": "awaiting_documents"}
        else:
            await close_step(db, case_id, step, user=user, reason="external_action_done")
            result = {"status": "completed"}

    elif kind == "approval":
        result = await decide(db, user_actor(user), case_id, step, config, decision, note)

    else:
        raise ApiError(
            409, "case.submission_not_supported", "This step is completed with a file upload"
        )

    await db.commit()
    return result


async def decide(
    db: AsyncSession,
    actor: Actor,
    case_id: UUID,
    step: dict,
    config: dict,
    decision: str | None,
    note: str | None,
) -> dict:
    """An approval decision by an internal user or an external participant. Distinct
    approvers are counted across both kinds; the caller commits."""
    options = config.get("options", ["approve", "reject", "request_changes"])
    if decision not in options:
        raise ApiError(422, "case.form_invalid", "Invalid decision")
    if decision in ("reject", "request_changes") and not (note and note.strip()):
        raise ApiError(422, "case.note_required", "A written reason is required")

    approver = "coalesce(submitted_by_user_id::text, submitted_by_participant_id::text)"
    since_changes = """
        submitted_at > coalesce((SELECT max(submitted_at) FROM step_submissions
            WHERE case_step_id = :s AND data->>'decision' = 'request_changes'), '-infinity')
    """

    if decision == "approve":
        blockers = await step_blockers(db, step["id"])
        if blockers:
            raise _blocked(blockers)
        already = await scalar(
            db,
            f"""
            SELECT count(*) FROM step_submissions
            WHERE case_step_id = :s AND {approver} = :a AND review_status = 'approved'
              AND {since_changes}
            """,
            s=step["id"],
            a=actor.id,
        )
        if already:
            raise ApiError(409, "case.already_decided", "You already approved this step")
        await _record_submission(
            db, step, actor, {"decision": "approve", "note": note}, review_status="approved"
        )
        approvals = await scalar(
            db,
            f"""
            SELECT count(DISTINCT {approver}) FROM step_submissions
            WHERE case_step_id = :s AND data->>'decision' = 'approve' AND {since_changes}
            """,
            s=step["id"],
        )
        quorum = int(config.get("quorum", 1))
        await emit(db, case_id, "step.approved",
                   {"step": step["step_key"], "approvals": approvals, "quorum": quorum},
                   actor=actor, step_id=step["id"])
        if approvals >= quorum:
            try:
                await close_step(db, case_id, step, actor=actor, reason="quorum_reached")
            except DBAPIError as exc:  # a concurrent change introduced a blocker
                await db.rollback()
                raise _blocked(await step_blockers(db, step["id"])) from exc
            return {"status": "completed", "approvals": approvals, "quorum": quorum}
        await execute(db, _start(step), s=step["id"])
        return {"status": "in_progress", "approvals": approvals, "quorum": quorum}

    if decision == "request_changes":
        await _record_submission(
            db, step, actor, {"decision": "request_changes", "note": note},
            review_status="changes_requested",
        )
        await execute(
            db, "UPDATE case_steps SET status = 'changes_requested' WHERE id = :s", s=step["id"]
        )
        await emit(db, case_id, "step.changes_requested", {"step": step["step_key"], "note": note},
                   actor=actor, step_id=step["id"])
        return {"status": "changes_requested"}

    # reject: the case ends
    await _record_submission(
        db, step, actor, {"decision": "reject", "note": note}, review_status="changes_requested"
    )
    await execute(db, "UPDATE case_steps SET status = 'cancelled' WHERE id = :s", s=step["id"])
    await execute(
        db,
        "UPDATE cases SET status = 'rejected', closed_at = now(), updated_at = now() WHERE id = :c",
        c=case_id,
    )
    await emit(db, case_id, "step.rejected", {"step": step["step_key"], "note": note},
               actor=actor, step_id=step["id"])
    await emit(db, case_id, "case.rejected", {"step": step["step_key"]}, actor=actor)
    return {"status": "rejected"}


def _blocked(blockers: list[dict]) -> ApiError:
    return ApiError(
        409,
        "case.step_blocked",
        "The step cannot be closed while blockers remain",
        details={"blockers": [{"kind": b["kind"], "ref": b["ref"]} for b in blockers]},
    )


async def complete_step(db: AsyncSession, user: User, case_id: UUID, step_key: str) -> dict:
    case, step = await _step(db, user, case_id, step_key)
    _actionable(step)
    if step["kind"] == "approval":
        raise ApiError(409, "case.quorum_pending", "Approval steps close when the quorum is reached")
    keys = fulfilled_requirements(step)
    if keys and not await requirements_satisfied(db, case_id, keys):
        raise ApiError(409, "case.step_documents_pending", "Required documents are not valid yet")
    if step["kind"] in ("document_upload", "photo_capture", "e_signature") and not keys:
        raise ApiError(409, "case.submission_not_supported", "Nothing to complete")
    await close_step(db, case_id, step, user=user, reason="manual")
    await db.commit()
    return {"status": "completed"}


async def request_step_changes(
    db: AsyncSession, user: User, case_id: UUID, step_key: str, note: str
) -> dict:
    case, step = await _step(db, user, case_id, step_key)
    if step["status"] not in ("in_review", "in_progress"):
        raise ApiError(409, "case.step_not_actionable", "The step cannot be worked on right now")
    await execute(
        db,
        """
        UPDATE step_submissions SET review_status = 'changes_requested', reviewed_by_user_id = :u,
               reviewed_at = now(), review_note = :n
        WHERE id = (SELECT id FROM step_submissions WHERE case_step_id = :s
                    ORDER BY attempt DESC LIMIT 1)
        """,
        u=user.id,
        n=note,
        s=step["id"],
    )
    await execute(
        db, "UPDATE case_steps SET status = 'changes_requested' WHERE id = :s", s=step["id"]
    )
    await emit(db, case_id, "step.changes_requested", {"step": step_key, "note": note},
               user=user, step_id=step["id"])
    await db.commit()
    return {"status": "changes_requested"}


async def authorize_as_manager(
    db: AsyncSession, user: User, case_id: UUID, step_key: str, note: str | None
) -> dict:
    """The case manager (or an entity admin) authorizes an approval step on the spot,
    whatever its state: dependencies are skipped, pending documents are waived and the
    quorum is overridden. Everything is written to the audit log under the manager."""
    case = await load_case(db, user, case_id)
    if not is_case_owner(user, case):
        raise forbidden()
    step = await row(
        db, "SELECT * FROM case_steps WHERE case_id = :c AND step_key = :k", c=case_id, k=step_key
    )
    if step is None:
        raise ApiError(404, "case.step_not_found", "Step not found")
    if step["kind"] != "approval" or step["status"] in ("completed", "skipped", "cancelled"):
        raise ApiError(409, "case.step_not_actionable", "The step cannot be worked on right now")

    shown = (step["config"] or {}).get("show", {}).get("documents", [])
    waived = [
        r["requirement_key"]
        for r in await rows(
            db,
            "UPDATE case_documents SET status = 'waived' WHERE case_id = :c "
            "AND requirement_key = ANY(:keys) AND status NOT IN ('valid', 'waived') "
            "RETURNING requirement_key",
            c=case_id,
            keys=list(shown),
        )
    ]
    for requirement in waived:
        await emit(db, case_id, "document.waived",
                   {"requirement": requirement, "reason": "manager_authorization"}, user=user)
    blockers = await step_blockers(db, step["id"])
    if blockers:
        await db.rollback()
        raise _blocked(blockers)

    await execute(
        db, "UPDATE case_steps SET status = 'in_progress', started_at = coalesce(started_at, now()) "
        "WHERE id = :s AND status = 'blocked'", s=step["id"],
    )
    await _record_submission(
        db, step, user_actor(user), {"decision": "approve", "note": note, "override": True},
        review_status="approved",
    )
    await emit(db, case_id, "step.authorized_by_manager",
               {"step": step_key, "waived_documents": waived, "note": note},
               user=user, step_id=step["id"])
    await close_step(db, case_id, step, user=user, reason="manager_authorization")
    await db.commit()
    return {"status": "completed", "waived_documents": waived}
