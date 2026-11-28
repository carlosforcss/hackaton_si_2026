"""Evidence intake and extraction results.

`record_upload` and `record_extraction` are what the upload endpoints and the
extraction worker write (reference: the former `demo_upload` / `demo_extract`).
They are exercised today by the demo walkthrough and the tests; file transfer to
object storage and the LLM call live outside this module.
"""

from dataclasses import dataclass
from typing import Any
from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession

from app.casework.cases import field_definitions
from app.casework.engine import emit
from app.casework.fields import InvalidFieldValue, coerce
from app.casework.sql import execute, jdump, row, rows, scalar
from app.errors import ApiError
from app.models import User

AUTO_CONFIRM_CONFIDENCE = 0.9


@dataclass(frozen=True)
class Actor:
    kind: str  # 'user' | 'participant' | 'system'
    id: str | None = None


async def record_upload(
    db: AsyncSession,
    case_id: UUID,
    step_key: str,
    requirement_key: str,
    *,
    filename: str,
    storage_key: str,
    mime_type: str,
    sha256: str,
    size_bytes: int | None,
    actor: Actor,
    capture_meta: dict[str, Any] | None = None,
) -> UUID:
    """A file arrives for a requirement: submission + evidence, document and step in review."""
    step = await row(
        db,
        "SELECT * FROM case_steps WHERE case_id = :c AND step_key = :k",
        c=case_id,
        k=step_key,
    )
    document = await row(
        db,
        "SELECT * FROM case_documents WHERE case_id = :c AND requirement_key = :k",
        c=case_id,
        k=requirement_key,
    )
    if step is None or document is None:
        raise ApiError(404, "case.document_not_found", "Step or document not found")
    if requirement_key not in (step["config"] or {}).get("fulfills", []):
        raise ApiError(409, "case.submission_not_supported", "The step does not fulfill this document")

    attempt = await scalar(
        db,
        "SELECT coalesce(max(attempt), 0) + 1 FROM step_submissions WHERE case_step_id = :s",
        s=step["id"],
    )
    submission_id = await scalar(
        db,
        """
        INSERT INTO step_submissions (case_step_id, attempt, data, submitted_by_type,
                                      submitted_by_user_id, submitted_by_participant_id)
        VALUES (:s, :a, CAST(:data AS jsonb), CAST(:atype AS actor_type),
                CAST(:uid AS integer), CAST(:pid AS uuid)) RETURNING id
        """,
        s=step["id"],
        a=attempt,
        data=jdump({"requirement": requirement_key, "file": filename}),
        atype=actor.kind,
        uid=int(actor.id) if actor.kind == "user" and actor.id else None,
        pid=actor.id if actor.kind == "participant" else None,
    )
    evidence_id = await scalar(
        db,
        """
        INSERT INTO evidences (case_id, case_step_id, submission_id, document_id, kind, storage_key,
                               filename, mime_type, size_bytes, sha256, capture_meta,
                               uploaded_by_type, uploaded_by_id)
        VALUES (:c, :s, :sub, :d, 'document', :key, :fn, :mime, :size, :sha,
                CAST(:meta AS jsonb), CAST(:atype AS actor_type), :aid) RETURNING id
        """,
        c=case_id,
        s=step["id"],
        sub=submission_id,
        d=document["id"],
        key=storage_key,
        fn=filename,
        mime=mime_type,
        size=size_bytes,
        sha=sha256,
        meta=jdump(capture_meta or {}),
        atype=actor.kind,
        aid=actor.id,
    )
    await execute(
        db,
        "UPDATE case_documents SET status = 'in_review', current_evidence_id = :e WHERE id = :d",
        e=evidence_id,
        d=document["id"],
    )
    await execute(
        db,
        """
        UPDATE case_steps SET status = 'in_review', started_at = coalesce(started_at, now())
        WHERE id = :s AND status IN ('ready', 'in_progress', 'changes_requested', 'in_review')
        """,
        s=step["id"],
    )
    await execute(
        db,
        """
        INSERT INTO case_events (case_id, actor_type, actor_id, event_type, case_step_id, payload)
        VALUES (:c, CAST(:atype AS actor_type), :aid, 'document.uploaded', :s,
                CAST(:payload AS jsonb))
        """,
        c=case_id,
        atype=actor.kind,
        aid=actor.id,
        s=step["id"],
        payload=jdump(
            {"requirement": requirement_key, "evidence": str(evidence_id), "file": filename}
        ),
    )
    return evidence_id


async def record_extraction(
    db: AsyncSession,
    case_id: UUID,
    requirement_key: str,
    values: dict[str, Any],
    confidence: float = 0.93,
) -> list[str]:
    """Stores extracted values as suggestions, normalized by field type, and
    auto-confirms the unambiguous ones. Returns the keys that were auto-confirmed.

    `values` may also carry `issued_at` / `expires_at`, kept on the evidence as
    proposals for the analyst (the document dates are confirmed on validation).
    """
    document = await row(
        db,
        "SELECT * FROM case_documents WHERE case_id = :c AND requirement_key = :k",
        c=case_id,
        k=requirement_key,
    )
    if document is None:
        raise ApiError(404, "case.document_not_found", "Document not found")
    definition = await scalar(
        db,
        """
        SELECT v.definition FROM cases c JOIN case_type_versions v ON v.id = c.case_type_version_id
        WHERE c.id = :c
        """,
        c=case_id,
    )
    specs = field_definitions(definition)
    auto_confirmed: list[str] = []
    extracted: dict[str, Any] = {}
    dates = {k: values[k] for k in ("issued_at", "expires_at") if k in values}

    for key, raw in values.items():
        if key in ("issued_at", "expires_at"):
            continue
        spec = specs.get(key)
        if spec is None:
            continue
        try:
            value = coerce(spec, raw)
        except InvalidFieldValue:
            continue  # an unparsable extraction is dropped, never stored as a candidate
        extracted[key] = value

        value_id = await scalar(
            db,
            """
            INSERT INTO case_field_values (case_id, field_key, value, source, document_id, evidence_id,
                                           confidence, status, created_by_type)
            VALUES (:c, :f, CAST(:v AS jsonb), 'extracted', :d, :e, :conf, 'suggested', 'system')
            RETURNING id
            """,
            c=case_id,
            f=key,
            v=jdump(value),
            d=document["id"],
            e=document["current_evidence_id"],
            conf=confidence,
        )
        if confidence >= AUTO_CONFIRM_CONFIDENCE:
            others = await rows(
                db,
                """
                SELECT value, status::text AS status FROM case_field_values
                WHERE case_id = :c AND field_key = :f AND id <> :id
                  AND status IN ('suggested', 'confirmed')
                """,
                c=case_id,
                f=key,
                id=value_id,
            )
            confirmed = [o for o in others if o["status"] == "confirmed"]
            if not confirmed and not others:
                await scalar(db, "SELECT confirm_field_value(:v, NULL)", v=value_id)
                auto_confirmed.append(key)
            elif confirmed and all(o["value"] == value for o in others):
                # Corroborates the confirmed value: nothing for a human to decide.
                await execute(
                    db,
                    """
                    UPDATE case_field_values SET status = 'confirmed', confirmed_at = now()
                    WHERE id = :id
                    """,
                    id=value_id,
                )
                auto_confirmed.append(key)

    if dates and document["current_evidence_id"]:
        await execute(
            db,
            """
            UPDATE evidences SET capture_meta = capture_meta || CAST(:m AS jsonb) WHERE id = :e
            """,
            m=jdump({"extracted_dates": dates}),
            e=document["current_evidence_id"],
        )
    await emit(
        db,
        case_id,
        "fields.extracted",
        {"requirement": requirement_key, "fields": extracted, "auto_confirmed": auto_confirmed},
    )
    return auto_confirmed


# kept for callers that only have a user object
def user_actor(user: User) -> Actor:
    return Actor("user", str(user.id))
