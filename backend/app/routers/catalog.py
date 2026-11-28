from uuid import UUID

from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.casework import catalog
from app.casework.schemas import (
    CaseTypeCreate,
    ContactCreate,
    DefinitionCheck,
    DocumentTypeCreate,
    DocumentTypeKey,
    DocumentTypeUpdate,
    PartyCreate,
    VersionCreate,
    VersionSave,
)
from app.database import get_db
from app.models import User
from app.utils.security import get_current_user, require_admin

router = APIRouter(tags=["catalog"])


@router.get("/document-types")
async def document_types(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    return await catalog.list_document_types(db, user)


@router.post("/document-types", status_code=201)
async def create_document_type(
    body: DocumentTypeCreate, admin: User = Depends(require_admin), db: AsyncSession = Depends(get_db)
):
    return await catalog.create_document_type(db, admin, body.model_dump())


@router.patch("/document-types/{key}")
async def update_document_type(
    key: DocumentTypeKey,
    body: DocumentTypeUpdate,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    changes = {
        name: value
        for name, value in body.model_dump(exclude_unset=True).items()
        if value is not None or name == "max_age_days"
    }
    return await catalog.update_document_type(db, admin, key, changes)


@router.post("/document-types/{key}/archive")
async def archive_document_type(
    key: DocumentTypeKey, admin: User = Depends(require_admin), db: AsyncSession = Depends(get_db)
):
    return await catalog.set_document_type_archived(db, admin, key, True)


@router.post("/document-types/{key}/restore")
async def restore_document_type(
    key: DocumentTypeKey, admin: User = Depends(require_admin), db: AsyncSession = Depends(get_db)
):
    return await catalog.set_document_type_archived(db, admin, key, False)


@router.delete("/document-types/{key}", status_code=204)
async def delete_document_type(
    key: DocumentTypeKey, admin: User = Depends(require_admin), db: AsyncSession = Depends(get_db)
):
    await catalog.delete_document_type(db, admin, key)


@router.get("/flow-templates")
async def flow_templates(_user: User = Depends(get_current_user)):
    return catalog.flow_templates()


@router.post("/definitions/validate")
async def validate_definition(
    body: DefinitionCheck, admin: User = Depends(require_admin), db: AsyncSession = Depends(get_db)
):
    return {"errors": await catalog.definition_errors(db, admin.entity_id, body.definition)}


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


@router.get("/case-type-versions/{version_id}")
async def get_version(
    version_id: UUID, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)
):
    return await catalog.get_version(db, user, version_id)


@router.put("/case-type-versions/{version_id}")
async def save_draft(
    version_id: UUID,
    body: VersionSave,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    return await catalog.save_draft(db, admin, version_id, body.definition, body.changelog)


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


@router.get("/parties/{party_id}")
async def party(
    party_id: UUID, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)
):
    return await catalog.party_detail(db, user, party_id)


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
