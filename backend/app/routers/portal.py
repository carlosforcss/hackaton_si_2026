"""Participant portal: public, authorized by the capability token in the path.

No session and no CSRF check: the link is the credential, there is no cookie to
ride on, and abuse is bounded by per-IP and per-link limits.
"""

import re
from typing import Annotated

from fastapi import APIRouter, Depends, File, Path, Request, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy.ext.asyncio import AsyncSession

from app.casework import portal
from app.casework.schemas import PortalDecision
from app.database import get_db

router = APIRouter(prefix="/portal", tags=["portal"])

Token = Annotated[str, Path(pattern=r"^[A-Za-z0-9_-]{20,100}$")]
Key = Annotated[str, Path(pattern=r"^[a-z][a-z0-9_]{1,62}$")]


def _filename(raw: str | None) -> str:
    name = re.sub(r"[\x00-\x1f\\/]", "", (raw or "").split("/")[-1]).strip()
    return name[:120] or "documento"


@router.get("/{token}")
async def get_portal(token: Token, request: Request, db: AsyncSession = Depends(get_db)):
    return await portal.view(db, await portal.grant(db, request, token))


@router.post("/{token}/documents/{requirement}", status_code=201)
async def upload_document(
    token: Token,
    requirement: Key,
    request: Request,
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
):
    access = await portal.grant(db, request, token)
    content = await file.read(portal.MAX_FILE_BYTES + 1)
    return await portal.upload(db, request, access, requirement, _filename(file.filename), content)


@router.get("/{token}/documents/{requirement}/file")
async def get_file(token: Token, requirement: Key, request: Request, db: AsyncSession = Depends(get_db)):
    path, filename, mime_type = await portal.file_path(
        db, await portal.grant(db, request, token), requirement
    )
    return FileResponse(path, media_type=mime_type, filename=filename, content_disposition_type="inline")


@router.post("/{token}/steps/{step_key}/decision")
async def decide(
    token: Token,
    step_key: Key,
    body: PortalDecision,
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    access = await portal.grant(db, request, token)
    return await portal.decide(db, access, step_key, body.decision, body.note)
