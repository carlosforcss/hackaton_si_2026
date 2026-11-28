"""External participants: a link instead of an account.

A manager shares a case with a contact of one of its parties. That issues an
unguessable token (only its SHA-256 is stored) in `case_access_grants` and hands
the party-role steps of the case to the contact. Whoever holds the link can see
the contact's own tasks, upload their documents and decide the approvals assigned
to them -- nothing else. Revoking or re-issuing a link kills the previous one.
"""

import hashlib
import secrets
from uuid import UUID

from fastapi import Request
from sqlalchemy.ext.asyncio import AsyncSession

from app import config
from app.casework import catalog, steps, storage
from app.casework.engine import Actor, case_steps, emit, load_case
from app.casework.ingest import record_upload
from app.casework.permissions import can_work_on_case, forbidden
from app.casework.sql import execute, row, rows, scalar
from app.errors import ApiError
from app.models import User
from app.utils import rate_limit

MAX_FILE_BYTES = 15 * 1024 * 1024
UPLOAD_KINDS = ("document_upload", "photo_capture")
# What the portal can run for a contact; forms, checklists and signatures stay with the manager.
PORTAL_KINDS = (*UPLOAD_KINDS, "approval")


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def detect_type(content: bytes) -> str | None:
    if content.startswith(b"%PDF-"):
        return "application/pdf"
    if content.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if content.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if content[:4] == b"RIFF" and content[8:12] == b"WEBP":
        return "image/webp"
    return None


# ── Issued by the staff ──────────────────────────────────────────────────────


async def _staff_case(db: AsyncSession, user: User, case_id: UUID) -> dict:
    case = await load_case(db, user, case_id)
    if not can_work_on_case(user, case, await case_steps(db, case_id)):
        raise forbidden()
    return case


async def staff_file(db: AsyncSession, user: User, case_id: UUID, requirement: str):
    await _staff_case(db, user, case_id)
    return await evidence_file(db, case_id, requirement)


async def invite(db: AsyncSession, user: User, case_id: UUID, body) -> dict:
    case = await _staff_case(db, user, case_id)
    if case["status"] != "open":
        raise ApiError(409, "portal.case_closed", "The case is not open")

    roles = [
        r["role"]
        for r in await rows(
            db,
            "SELECT role FROM case_parties WHERE case_id = :c AND party_id = :p",
            c=case_id,
            p=body.party_id,
        )
    ]
    if not roles:
        raise ApiError(404, "party.not_found", "The party does not take part in this case")

    if body.participant_id is not None:
        found = await row(
            db,
            "SELECT id, full_name, email, phone FROM participants "
            "WHERE id = :id AND party_id = :p AND org_id = :org",
            id=body.participant_id,
            p=body.party_id,
            org=user.entity_id,
        )
        if found is None:
            raise ApiError(404, "portal.contact_not_found", "Contact not found")
        participant = found
    else:
        participant = await catalog.create_contact(
            db, user, body.party_id, body.contact.model_dump()
        )

    # The case definition names which steps the party performs; the opening of the
    # case may have left them with the manager for lack of a contact.
    keys = [
        s["key"]
        for s in case["definition"]["steps"]
        if s["kind"] in PORTAL_KINDS
        and s.get("assignee", {}).get("type") == "party_role"
        and s["assignee"]["role"] in roles
    ]
    assigned = await rows(
        db,
        """
        UPDATE case_steps SET assignee_type = 'participant', assignee_participant_id = :p,
               assignee_user_id = NULL, assignee_role = NULL
        WHERE case_id = :c AND step_key = ANY(:keys) AND status NOT IN ('completed', 'skipped', 'cancelled')
        RETURNING name
        """,
        p=participant["id"],
        c=case_id,
        keys=keys,
    )
    if not assigned:
        await db.rollback()
        raise ApiError(409, "portal.no_steps", "This party has nothing left to do in this case")

    token = secrets.token_urlsafe(32)
    expires_at = await scalar(
        db,
        """
        INSERT INTO case_access_grants (case_id, participant_id, can_view_case, expires_at,
                                        created_by, token_hash)
        VALUES (:c, :p, false, now() + make_interval(days => :d), :u, :h)
        ON CONFLICT (case_id, participant_id) DO UPDATE
           SET token_hash = EXCLUDED.token_hash, expires_at = EXCLUDED.expires_at,
               revoked_at = NULL, last_used_at = NULL, created_by = EXCLUDED.created_by,
               created_at = now()
        RETURNING expires_at
        """,
        c=case_id,
        p=participant["id"],
        d=config.PORTAL_LINK_DAYS,
        u=user.id,
        h=hash_token(token),
    )
    await emit(
        db,
        case_id,
        "portal.invited",
        {"participant": participant["full_name"], "steps": [a["name"] for a in assigned]},
        user=user,
    )
    await db.commit()
    return {
        "token": token,
        "path": f"/p/{token}",
        "expires_at": expires_at,
        "participant": {"id": participant["id"], "full_name": participant["full_name"]},
        "steps": [a["name"] for a in assigned],
    }


async def list_invitations(db: AsyncSession, user: User, case_id: UUID) -> list[dict]:
    await _staff_case(db, user, case_id)
    return await rows(
        db,
        """
        SELECT g.participant_id, p.full_name, g.expires_at, g.last_used_at,
               (g.revoked_at IS NOT NULL) AS revoked, (g.expires_at < now()) AS expired
        FROM case_access_grants g JOIN participants p ON p.id = g.participant_id
        WHERE g.case_id = :c AND g.token_hash IS NOT NULL ORDER BY g.created_at DESC
        """,
        c=case_id,
    )


async def revoke_invitation(db: AsyncSession, user: User, case_id: UUID, participant_id: UUID) -> None:
    await _staff_case(db, user, case_id)
    updated = await execute(
        db,
        "UPDATE case_access_grants SET revoked_at = now() "
        "WHERE case_id = :c AND participant_id = :p AND revoked_at IS NULL",
        c=case_id,
        p=participant_id,
    )
    if not updated:
        raise ApiError(404, "portal.invitation_not_found", "No active link for this person")
    await emit(db, case_id, "portal.revoked", {"participant": str(participant_id)}, user=user)
    await db.commit()


# ── Used with the link ───────────────────────────────────────────────────────


async def grant(db: AsyncSession, request: Request, token: str) -> dict:
    """The live grant behind a link (with case and contact), or the matching error."""
    wait = await rate_limit.hit("portal-ip", rate_limit.client_ip(request), rate_limit.PORTAL_IP)
    if wait is not None:
        raise rate_limit.too_many(wait)
    found = await row(
        db,
        """
        SELECT g.id, g.case_id, g.participant_id, g.step_keys, g.revoked_at, g.expires_at,
               (g.expires_at < now()) AS expired, p.full_name, c.org_id, c.folio, c.title,
               c.status::text AS case_status, e.name AS organization
        FROM case_access_grants g
        JOIN participants p ON p.id = g.participant_id
        JOIN cases c ON c.id = g.case_id
        JOIN entity e ON e.id = c.org_id
        WHERE g.token_hash = :h
        """,
        h=hash_token(token),
    )
    if found is None or found["revoked_at"] is not None:
        raise ApiError(404, "portal.invalid_link", "Invalid link")
    if found["expired"]:
        raise ApiError(410, "portal.link_expired", "The link expired")
    await execute(
        db, "UPDATE case_access_grants SET last_used_at = now() WHERE id = :g", g=found["id"]
    )
    await db.commit()
    return found


def _own(step: dict, access: dict) -> bool:
    keys = access["step_keys"]
    return step["assignee_participant_id"] == access["participant_id"] and (
        keys is None or step["step_key"] in keys
    )


async def _own_steps(db: AsyncSession, access: dict) -> list[dict]:
    return [s for s in await case_steps(db, access["case_id"]) if _own(s, access)]


async def view(db: AsyncSession, access: dict) -> dict:
    case_id = access["case_id"]
    mine = await _own_steps(db, access)
    documents = {
        d["key"]: d
        for d in await rows(
            db,
            """
            SELECT d.requirement_key AS key, d.label, d.status::text AS status,
                   (e.storage_key LIKE 'files/%') AS has_file
            FROM case_documents d LEFT JOIN evidences e ON e.id = d.current_evidence_id
            WHERE d.case_id = :c
            """,
            c=case_id,
        )
    }
    notes = {
        r["requirement"]: r["note"]
        for r in await rows(
            db,
            """
            SELECT DISTINCT ON (payload->>'requirement') payload->>'requirement' AS requirement,
                   payload->>'note' AS note
            FROM case_events WHERE case_id = :c AND event_type = 'document.rejected'
            ORDER BY payload->>'requirement', seq DESC
            """,
            c=case_id,
        )
    }
    values = {
        r["field_key"]: r["value"]
        for r in await rows(
            db,
            """
            SELECT DISTINCT ON (field_key) field_key, value FROM case_field_values
            WHERE case_id = :c AND status = 'confirmed' ORDER BY field_key, created_at DESC
            """,
            c=case_id,
        )
    }
    definition = await scalar(
        db,
        "SELECT v.definition FROM cases c JOIN case_type_versions v ON v.id = c.case_type_version_id "
        "WHERE c.id = :c",
        c=case_id,
    )
    field_labels = {f["key"]: f["label"] for f in definition.get("fields", [])}

    def document(key: str, can_upload: bool) -> dict | None:
        found = documents.get(key)
        if found is None:
            return None
        return {
            "key": key,
            "label": found["label"],
            "status": found["status"],
            "note": notes.get(key) if found["status"] == "rejected" else None,
            "can_upload": can_upload and found["status"] in ("pending", "rejected"),
            "has_file": bool(found["has_file"]),
        }

    tasks = []
    for step in mine:
        config_ = step["config"] or {}
        is_open = step["status"] in steps.ACTIONABLE
        task = {
            "key": step["step_key"],
            "name": step["name"],
            "status": step["status"],
            "open": is_open,
            "mode": "other",
            "documents": [],
            "fields": [],
            "options": [],
        }
        if step["kind"] in UPLOAD_KINDS:
            task["mode"] = "upload"
            keys = config_.get("fulfills", [])
            task["documents"] = [d for k in keys if (d := document(k, is_open))]
        elif step["kind"] == "approval":
            task["mode"] = "decision"
            show = config_.get("show", {})
            task["documents"] = [d for k in show.get("documents", []) if (d := document(k, False))]
            wanted = show.get("fields")
            shown = list(values) if wanted is True else (wanted or [])
            task["fields"] = [
                {"label": field_labels.get(k, k), "value": values[k]} for k in shown if k in values
            ]
            task["options"] = config_.get("options", ["approve", "reject", "request_changes"])
        tasks.append(task)

    return {
        "organization": access["organization"],
        "participant": access["full_name"],
        "case": {"title": access["title"], "folio": access["folio"], "status": access["case_status"]},
        "expires_at": access["expires_at"],
        "tasks": tasks,
    }


async def upload(
    db: AsyncSession,
    request: Request,
    access: dict,
    requirement: str,
    filename: str,
    content: bytes,
) -> dict:
    if len(content) > MAX_FILE_BYTES:
        raise ApiError(413, "portal.file_too_large", "File exceeds 15 MB")
    mime_type = detect_type(content)
    if mime_type is None:
        raise ApiError(415, "portal.unsupported_type", "Only PDF, JPEG, PNG or WebP files")
    wait = await rate_limit.hit(
        "portal-upload", str(access["id"]), rate_limit.PORTAL_UPLOAD_LINK
    )
    if wait is not None:
        raise rate_limit.too_many(wait)

    case_id = access["case_id"]
    step = next(
        (
            s
            for s in await _own_steps(db, access)
            if s["kind"] in UPLOAD_KINDS and requirement in (s["config"] or {}).get("fulfills", [])
        ),
        None,
    )
    if step is None:
        raise ApiError(404, "portal.document_not_found", "That document is not yours to provide")
    if step["status"] not in steps.ACTIONABLE:
        raise ApiError(409, "case.step_not_actionable", "The step cannot be worked on right now")
    status = await scalar(
        db,
        "SELECT status::text FROM case_documents WHERE case_id = :c AND requirement_key = :k",
        c=case_id,
        k=requirement,
    )
    if status not in ("pending", "rejected"):
        raise ApiError(409, "portal.document_locked", "The document is already delivered")

    key = await storage.save(access["org_id"], case_id, content)
    await record_upload(
        db,
        case_id,
        step["step_key"],
        requirement,
        filename=filename,
        storage_key=key,
        mime_type=mime_type,
        sha256=hashlib.sha256(content).hexdigest(),
        size_bytes=len(content),
        actor=Actor("participant", str(access["participant_id"])),
        capture_meta={
            "ip": rate_limit.client_ip(request),
            "user_agent": request.headers.get("user-agent", "")[:300],
        },
    )
    await db.commit()
    return {"requirement": requirement, "status": "in_review"}


async def decide(db: AsyncSession, access: dict, step_key: str, decision: str, note: str | None) -> dict:
    step = next((s for s in await _own_steps(db, access) if s["step_key"] == step_key), None)
    if step is None or step["kind"] != "approval":
        raise ApiError(404, "case.step_not_found", "Step not found")
    if step["status"] not in steps.ACTIONABLE:
        raise ApiError(409, "case.step_not_actionable", "The step cannot be worked on right now")
    result = await steps.decide(
        db,
        Actor("participant", str(access["participant_id"])),
        access["case_id"],
        step,
        step["config"] or {},
        decision,
        note,
    )
    await db.commit()
    return result


async def file_path(db: AsyncSession, access: dict, requirement: str):
    """The current file of a document the contact uploaded or is asked to approve."""
    wanted: set[str] = set()
    for step in await _own_steps(db, access):
        config_ = step["config"] or {}
        if step["kind"] in UPLOAD_KINDS:
            wanted |= set(config_.get("fulfills", []))
        elif step["kind"] == "approval":
            wanted |= set(config_.get("show", {}).get("documents", []))
    if requirement not in wanted:
        raise ApiError(404, "case.file_unavailable", "The file is not available")
    return await evidence_file(db, access["case_id"], requirement)


async def evidence_file(db: AsyncSession, case_id: UUID, requirement: str):
    found = await row(
        db,
        """
        SELECT e.storage_key, e.filename, e.mime_type FROM case_documents d
        JOIN evidences e ON e.id = d.current_evidence_id
        WHERE d.case_id = :c AND d.requirement_key = :k
        """,
        c=case_id,
        k=requirement,
    )
    if found is None:
        raise ApiError(404, "case.file_unavailable", "The file is not available")
    return storage.path_of(found["storage_key"]), found["filename"], found["mime_type"]
