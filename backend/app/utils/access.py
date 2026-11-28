"""Per-link access: a secret link grants one resource to someone without an account.

Design: the link is ``PUBLIC_BASE_URL + "/acceso#" + token``. The token lives in
the URL *fragment*, so it is never sent to servers, proxies, logs, or via
``Referer``. The page POSTs it to ``/api/access/redeem``; the backend validates
it and sets an HttpOnly cookie holding a signed list of granted link ids. Later
requests are authorized by that cookie, and the listed links are re-read from the
database on every request, so revocation and expiry apply immediately.
"""

import secrets
from datetime import datetime, timedelta, timezone
from typing import Callable

import jwt
from fastapi import Depends, Request, Response
from sqlalchemy import func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import (
    ACCESS_AUDIENCE,
    ACCESS_COOKIE,
    ACCESS_GRANT_EXPIRE_MINUTES,
    ALGORITHM,
    COOKIE_SECURE,
    PUBLIC_BASE_URL,
    SECRET_KEY,
)
from app.database import get_db
from app.errors import ApiError
from app.models import ShareLink
from app.utils.security import sha256_hex

MAX_GRANTS = 20


async def create_share_link(
    db: AsyncSession,
    *,
    entity_id: int,
    resource_type: str,
    resource_id: str,
    created_by_id: int | None = None,
    expires_at: datetime | None = None,
) -> tuple[ShareLink, str]:
    """Stage a new link and return it with its raw token (shown once, never
    stored). The caller commits. Resource modules call this after authorizing the
    acting user for ``entity_id``."""
    raw = secrets.token_urlsafe(32)
    link = ShareLink(
        entity_id=entity_id,
        token_hash=sha256_hex(raw),
        resource_type=resource_type,
        resource_id=resource_id,
        created_by=created_by_id,
        expires_at=expires_at,
    )
    db.add(link)
    await db.flush()
    return link, raw


async def revoke_share_link(db: AsyncSession, link_id: int) -> None:
    await db.execute(
        update(ShareLink)
        .where(ShareLink.id == link_id, ShareLink.revoked_at.is_(None))
        .values(revoked_at=func.now())
    )


def _live(statement):
    return statement.where(
        ShareLink.revoked_at.is_(None),
        (ShareLink.expires_at.is_(None)) | (ShareLink.expires_at > func.now()),
    )


async def find_live_link_by_token(db: AsyncSession, token: str) -> ShareLink | None:
    return (
        await db.scalars(_live(select(ShareLink).where(ShareLink.token_hash == sha256_hex(token))))
    ).first()


def set_access_cookie(response: Response, link_ids: list[int]) -> None:
    now = datetime.now(timezone.utc)
    payload = {
        "iss": PUBLIC_BASE_URL,
        "aud": ACCESS_AUDIENCE,
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(minutes=ACCESS_GRANT_EXPIRE_MINUTES)).timestamp()),
        "links": link_ids[-MAX_GRANTS:],
    }
    response.set_cookie(
        ACCESS_COOKIE,
        jwt.encode(payload, SECRET_KEY, algorithm=ALGORITHM),
        max_age=ACCESS_GRANT_EXPIRE_MINUTES * 60,
        path="/",
        secure=COOKIE_SECURE,
        httponly=True,
        samesite="lax",
    )


def decode_access_cookie(value: str | None) -> list[int]:
    """Granted link ids; any stale, tampered, or malformed cookie means no grants."""
    if not value:
        return []
    try:
        payload = jwt.decode(
            value,
            SECRET_KEY,
            algorithms=[ALGORITHM],
            audience=ACCESS_AUDIENCE,
            issuer=PUBLIC_BASE_URL,
            options={"require": ["exp", "iat", "iss", "aud", "links"]},
        )
        links = payload["links"]
        if not isinstance(links, list) or not all(
            isinstance(i, int) and not isinstance(i, bool) for i in links
        ):
            return []
        return links
    except (jwt.PyJWTError, ValueError, TypeError):
        return []


async def get_access_grants(
    request: Request, db: AsyncSession = Depends(get_db)
) -> list[ShareLink]:
    """The live links named by the visitor's grant cookie. Revocation and expiry
    are enforced here on every request, not baked into the cookie."""
    ids = decode_access_cookie(request.cookies.get(ACCESS_COOKIE))
    if not ids:
        return []
    rows = (await db.scalars(_live(select(ShareLink).where(ShareLink.id.in_(ids))))).all()
    return list(rows)


def require_link_access(
    resource_type: str, resource_id_param: str
) -> Callable[..., object]:
    """Dependency factory: the visitor must hold a live grant for the resource
    named by the route's ``resource_id_param`` path parameter. Resource routers
    combine it with ownership checks as ``owner OR admin OR link``."""

    async def dependency(
        request: Request, grants: list[ShareLink] = Depends(get_access_grants)
    ) -> ShareLink:
        resource_id = str(request.path_params.get(resource_id_param, ""))
        for link in grants:
            if link.resource_type == resource_type and link.resource_id == resource_id:
                return link
        raise ApiError(403, "access.link_required", "A valid access link is required")

    return dependency
