"""Shared building blocks: case loading, events, conditions, step closing."""

from dataclasses import dataclass
from typing import Any
from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession

from app.casework.logic import evaluate
from app.casework.sql import execute, jdump, row, rows, scalar
from app.errors import ApiError
from app.models import User


@dataclass(frozen=True)
class Actor:
    kind: str  # 'user' | 'participant' | 'system'
    id: str | None = None


def user_actor(user: User) -> Actor:
    return Actor("user", str(user.id))


def not_found() -> ApiError:
    return ApiError(404, "case.not_found", "Case not found")


async def load_case(db: AsyncSession, user: User, case_id: UUID) -> dict:
    """The case with its published definition, or 404 when it belongs to another entity."""
    case = await row(
        db,
        """
        SELECT c.*, v.definition, v.version AS definition_version, ct.key AS case_type_key,
               ct.name AS case_type_name
        FROM cases c
        JOIN case_type_versions v ON v.id = c.case_type_version_id
        JOIN case_types ct ON ct.id = c.case_type_id
        WHERE c.id = :id AND c.org_id = :org
        """,
        id=case_id,
        org=user.entity_id,
    )
    if case is None:
        raise not_found()
    return case


async def case_steps(db: AsyncSession, case_id: UUID) -> list[dict]:
    return await rows(
        db, "SELECT * FROM case_steps WHERE case_id = :id ORDER BY position", id=case_id
    )


async def emit(
    db: AsyncSession,
    case_id: UUID,
    event_type: str,
    payload: dict[str, Any],
    *,
    user: User | None = None,
    actor: Actor | None = None,
    step_id: UUID | None = None,
) -> None:
    """Append to the hash-chained audit log, in the caller's transaction. `actor`
    (a user or an external participant) wins over `user`; neither means the system."""
    if actor is None and user is not None:
        actor = user_actor(user)
    await execute(
        db,
        """
        INSERT INTO case_events (case_id, actor_type, actor_id, event_type, case_step_id, payload)
        VALUES (:case, CAST(:atype AS actor_type), :aid, :etype, :step, CAST(:payload AS jsonb))
        """,
        case=case_id,
        atype=actor.kind if actor else "system",
        aid=actor.id if actor else None,
        etype=event_type,
        step=step_id,
        payload=jdump(payload),
    )


async def apply_conditions(db: AsyncSession, case_id: UUID) -> None:
    """Evaluates `when` conditions against the confirmed attributes: steps become
    skipped (or are restored), requirements waived (or restored)."""
    case = await row(
        db,
        """
        SELECT c.attributes, v.definition FROM cases c
        JOIN case_type_versions v ON v.id = c.case_type_version_id WHERE c.id = :id
        """,
        id=case_id,
    )
    if case is None:
        return
    attributes, definition = case["attributes"], case["definition"]
    restored = False

    for step in definition.get("steps", []):
        if "when" not in step:
            continue
        if evaluate(step["when"], attributes):
            changed = await rows(
                db,
                """
                UPDATE case_steps SET status = 'blocked', completed_at = NULL
                WHERE case_id = :c AND step_key = :k AND status = 'skipped' RETURNING id
                """,
                c=case_id,
                k=step["key"],
            )
            for item in changed:
                restored = True
                await emit(db, case_id, "step.restored", {"step": step["key"]}, step_id=item["id"])
        else:
            changed = await rows(
                db,
                """
                UPDATE case_steps SET status = 'skipped', completed_at = now()
                WHERE case_id = :c AND step_key = :k AND status IN ('blocked', 'ready') RETURNING id
                """,
                c=case_id,
                k=step["key"],
            )
            for item in changed:
                await emit(
                    db,
                    case_id,
                    "step.skipped",
                    {"step": step["key"], "reason": "condition"},
                    step_id=item["id"],
                )

    for requirement in definition.get("requirements", []):
        if "when" not in requirement:
            continue
        key = requirement["key"]
        if evaluate(requirement["when"], attributes):
            updated = await execute(
                db,
                """
                UPDATE case_documents SET status = 'pending'
                WHERE case_id = :c AND requirement_key = :k AND status = 'waived'
                """,
                c=case_id,
                k=key,
            )
            if updated:
                await emit(db, case_id, "document.restored", {"requirement": key})
        else:
            updated = await execute(
                db,
                """
                UPDATE case_documents SET status = 'waived'
                WHERE case_id = :c AND requirement_key = :k AND status = 'pending'
                """,
                c=case_id,
                k=key,
            )
            if updated:
                await emit(db, case_id, "document.waived", {"requirement": key})

    if restored:
        await scalar(db, "SELECT refresh_case_progress(:c)", c=case_id)


async def close_step(
    db: AsyncSession,
    case_id: UUID,
    step: dict,
    *,
    user: User | None = None,
    reason: str,
    actor: Actor | None = None,
) -> None:
    """Completes a step: approves its pending submissions, then `completed`. The
    triggers release dependent steps and recompute progress."""
    if actor is None and user is not None:
        actor = user_actor(user)
    await execute(
        db,
        """
        UPDATE step_submissions SET review_status = 'approved', reviewed_by_user_id = :u,
               reviewed_at = now()
        WHERE case_step_id = :s AND review_status = 'pending'
        """,
        s=step["id"],
        u=int(actor.id) if actor and actor.kind == "user" and actor.id else None,
    )
    await execute(
        db,
        "UPDATE case_steps SET status = 'completed', completed_at = now() WHERE id = :s",
        s=step["id"],
    )
    await emit(
        db,
        case_id,
        "step.completed",
        {"step": step["step_key"], "reason": reason},
        actor=actor,
        step_id=step["id"],
    )


async def step_blockers(db: AsyncSession, step_id: UUID) -> list[dict]:
    return await rows(db, "SELECT kind, ref, detail FROM step_blockers(:s)", s=step_id)


def fulfilled_requirements(step: dict) -> list[str]:
    return list((step.get("config") or {}).get("fulfills", []))


async def requirements_satisfied(db: AsyncSession, case_id: UUID, keys: list[str]) -> bool:
    if not keys:
        return True
    pending = await scalar(
        db,
        """
        SELECT count(*) FROM case_documents
        WHERE case_id = :c AND requirement_key = ANY(:k) AND status NOT IN ('valid', 'waived')
        """,
        c=case_id,
        k=keys,
    )
    return pending == 0
