from uuid import UUID

from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.casework import catalog
from app.casework.schemas import (
    CaseTypeCreate,
    ContactCreate,
    PartyCreate,
    VersionCreate,
)
from app.database import get_db
from app.models import User
from app.utils.security import get_current_user, require_admin

router = APIRouter(tags=["catalog"])


@router.get("/document-types")
async def document_types(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    return await catalog.list_document_types(db, user)


@router.get("/case-types")
async def case_types(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    return await catalog.list_case_types(db, user)


@router.post("/case-types", status_code=201)
async def create_case_type(
    body: CaseTypeCreate, admin: User = Depends(require_admin), db: AsyncSession = Depends(get_db)
):
    return await catalog.create_case_type(
        db,
        admin,
        key=body.key,
        folio_prefix=body.folio_prefix,
        definition=body.definition,
        changelog=body.changelog,
    )


@router.post("/case-types/{case_type_id}/versions", status_code=201)
async def create_version(
    case_type_id: UUID,
    body: VersionCreate,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    return await catalog.create_version(db, admin, case_type_id, body.definition, body.changelog)


@router.post("/case-type-versions/{version_id}/publish")
async def publish_version(
    version_id: UUID, admin: User = Depends(require_admin), db: AsyncSession = Depends(get_db)
):
    return await catalog.publish_version(db, admin, version_id)


@router.get("/parties")
async def parties(
    q: str | None = Query(None, max_length=100),
    limit: int = Query(20, ge=1, le=100),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await catalog.list_parties(db, user, q, limit)


@router.post("/parties", status_code=201)
async def create_party(
    body: PartyCreate, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)
):
    return await catalog.create_party(db, user, body.model_dump())


@router.post("/parties/{party_id}/contacts", status_code=201)
async def create_contact(
    party_id: UUID,
    body: ContactCreate,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await catalog.create_contact(db, user, party_id, body.model_dump())
