from fastapi import APIRouter, Depends, Request, Response
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import ACCESS_COOKIE
from app.database import get_db
from app.errors import ApiError
from app.models import ShareLink
from app.schemas import GrantRead, RedeemRequest
from app.utils import rate_limit
from app.utils.access import (
    MAX_GRANTS,
    decode_access_cookie,
    find_live_link_by_token,
    get_access_grants,
    set_access_cookie,
)

router = APIRouter(prefix="/access", tags=["access"])


@router.post("/redeem", response_model=GrantRead)
async def redeem(
    body: RedeemRequest,
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db),
):
    # No CSRF check: anonymous, JSON-only (no CORS configured, so cross-site POSTs
    # are preflight-blocked), and it only grants a secret the caller already holds.
    wait = await rate_limit.hit(
        "redeem-ip", rate_limit.client_ip(request), rate_limit.REDEEM_IP
    )
    if wait is not None:
        raise rate_limit.too_many(wait)

    link = await find_live_link_by_token(db, body.token)
    if link is None:
        raise ApiError(404, "access.invalid_link", "Invalid or expired link")

    ids = [i for i in decode_access_cookie(request.cookies.get(ACCESS_COOKIE)) if i != link.id]
    ids.append(link.id)
    set_access_cookie(response, ids[-MAX_GRANTS:])
    return GrantRead(resource_type=link.resource_type, resource_id=link.resource_id)


@router.get("/grants", response_model=list[GrantRead])
async def grants(links: list[ShareLink] = Depends(get_access_grants)):
    return [
        GrantRead(resource_type=link.resource_type, resource_id=link.resource_id)
        for link in links
    ]
