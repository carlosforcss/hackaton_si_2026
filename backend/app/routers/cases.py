from datetime import date
from uuid import UUID

from fastapi import APIRouter, Depends, Query, Request, Response
from fastapi.responses import FileResponse
from sqlalchemy.ext.asyncio import AsyncSession

from app.casework import cases, portal, review, steps
from app.casework.schemas import (
    CaseOpen,
    DocumentReject,
    DocumentValidate,
    FieldConfirm,
    PortalInvite,
    StepAuthorize,
    StepChanges,
    StepSubmission,
)
from app.database import get_db
from app.models import User
from app.utils.security import get_current_user

router = APIRouter(tags=["cases"])

_RESERVED = {"type", "status", "manager", "party", "role", "stage", "due_before", "q", "limit", "offset"}


@router.get("/cases")
async def list_cases(
    request: Request,
    type: str | None = None,
    status: str | None = Query(None, pattern="^(draft|open|on_hold|completed|cancelled|rejected)$"),
    manager: int | None = None,
    party: str | None = Query(None, max_length=64),
    role: str | None = Query(None, max_length=64),
    stage: str | None = Query(None, max_length=64),
    due_before: date | None = None,
    q: str | None = Query(None, max_length=100),
    limit: int = Query(25, ge=1, le=100),
    offset: int = Query(0, ge=0),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    attrs = {
        key.removeprefix("attr."): value
        for key, value in request.query_params.items()
        if key.startswith("attr.") and key not in _RESERVED
    }
    return await cases.list_cases(
        db,
        user,
        type_key=type,
        status=status,
        manager=manager,
        party=party,
        role=role,
        stage=stage,
        due_before=due_before,
        q=q,
        attrs=attrs,
        limit=limit,
        offset=offset,
    )


@router.post("/cases", status_code=201)
async def open_case(
    body: CaseOpen, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)
):
    case_id = await cases.open_case(
        db,
        user,
        case_type_id=body.case_type_id,
        title=body.title,
        parties=[p.model_dump() for p in body.parties],
        attributes=body.attributes,
    )
    return await cases.case_detail(db, user, case_id)


@router.get("/cases/{case_id}")
async def case_detail(
    case_id: UUID, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)
):
    return await cases.case_detail(db, user, case_id)


@router.get("/cases/{case_id}/events")
async def case_events(
    case_id: UUID,
    after: int = Query(0, ge=0),
    limit: int = Query(200, ge=1, le=500),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await cases.list_events(db, user, case_id, after, limit)


@router.get("/cases/{case_id}/verify")
async def verify(
    case_id: UUID, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)
):
    return await cases.verify_chain(db, user, case_id)


@router.post("/cases/{case_id}/documents/{requirement}/validate")
async def validate_document(
    case_id: UUID,
    requirement: str,
    body: DocumentValidate,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await review.validate_document(
        db, user, case_id, requirement, body.issued_at, body.expires_at
    )


@router.post("/cases/{case_id}/documents/{requirement}/reject")
async def reject_document(
    case_id: UUID,
    requirement: str,
    body: DocumentReject,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await review.reject_document(db, user, case_id, requirement, body.note)


@router.post("/cases/{case_id}/fields/{field_key}/confirm")
async def confirm_field(
    case_id: UUID,
    field_key: str,
    body: FieldConfirm,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await review.confirm_field(
        db, user, case_id, field_key, value_id=body.value_id, value=body.value
    )


@router.post("/cases/{case_id}/steps/{step_key}/submissions", status_code=201)
async def submit_step(
    case_id: UUID,
    step_key: str,
    body: StepSubmission,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await steps.submit_step(
        db, user, case_id, step_key, data=body.data, decision=body.decision, note=body.note
    )


@router.post("/cases/{case_id}/steps/{step_key}/authorize")
async def authorize_step(
    case_id: UUID,
    step_key: str,
    body: StepAuthorize,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await steps.authorize_as_manager(db, user, case_id, step_key, body.note)


@router.post("/cases/{case_id}/steps/{step_key}/complete")
async def complete_step(
    case_id: UUID,
    step_key: str,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await steps.complete_step(db, user, case_id, step_key)


@router.post("/cases/{case_id}/steps/{step_key}/request-changes")
async def request_changes(
    case_id: UUID,
    step_key: str,
    body: StepChanges,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await steps.request_step_changes(db, user, case_id, step_key, body.note)


@router.get("/inbox")
async def inbox(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    return await cases.inbox(db, user)


@router.get("/cases/{case_id}/documents/{requirement}/file")
async def document_file(
    case_id: UUID,
    requirement: str,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    path, filename, mime_type = await portal.staff_file(db, user, case_id, requirement)
    return FileResponse(path, media_type=mime_type, filename=filename, content_disposition_type="inline")


@router.post("/cases/{case_id}/invitations", status_code=201)
async def invite(
    case_id: UUID,
    body: PortalInvite,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await portal.invite(db, user, case_id, body)


@router.get("/cases/{case_id}/invitations")
async def invitations(
    case_id: UUID, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)
):
    return await portal.list_invitations(db, user, case_id)


@router.delete("/cases/{case_id}/invitations/{participant_id}", status_code=204)
async def revoke_invitation(
    case_id: UUID,
    participant_id: UUID,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    await portal.revoke_invitation(db, user, case_id, participant_id)
    return Response(status_code=204)
