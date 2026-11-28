from fastapi import APIRouter, Depends, Request, Response
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.casework.catalog import seed_document_types
from app.database import get_db
from app.errors import ApiError
from app.models import Entity, User
from app.schemas import EntityRegister, UserLogin, UserRead
from app.utils import rate_limit
from app.utils.security import (
    DUMMY_PASSWORD_HASH,
    cleanup_sessions,
    clear_auth_cookies,
    get_current_session,
    get_current_user,
    hash_password,
    issue_token,
    revoke_all_sessions,
    revoke_session,
    set_auth_cookies,
    verify_password,
)
from app.utils.users import find_user_by_email, is_email_conflict, to_user_read

router = APIRouter(prefix="/auth", tags=["auth"])


def _email_taken() -> ApiError:
    return ApiError(409, "auth.email_taken", "Email already registered")


@router.post("/register-entity", response_model=UserRead, status_code=201)
async def register_entity(
    body: EntityRegister,
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db),
):
    """Public: creates an Entity (tenant) and its first user as administrator."""
    wait = await rate_limit.hit(
        "register-ip", rate_limit.client_ip(request), rate_limit.REGISTER_IP
    )
    if wait is not None:
        raise rate_limit.too_many(wait)

    if await find_user_by_email(db, body.email):
        raise _email_taken()
    password_hash = await hash_password(body.password)
    try:
        entity = Entity(name=body.entity_name)
        db.add(entity)
        await db.flush()
        await seed_document_types(db, entity.id)
        user = User(
            entity_id=entity.id,
            email=body.email,
            full_name=body.full_name or body.email.split("@")[0],
            hashed_password=password_hash,
            is_admin=True,
        )
        db.add(user)
        await db.flush()
        token = await issue_token(db, user)
        await cleanup_sessions(db)
        await db.commit()
    except IntegrityError as error:
        # Rolling back also discards the new entity.
        await db.rollback()
        if is_email_conflict(error):
            raise _email_taken()
        raise
    set_auth_cookies(response, token)
    return await to_user_read(db, user)


@router.post("/login", response_model=UserRead)
async def login(
    body: UserLogin,
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db),
):
    account_wait = await rate_limit.hit("login-account", body.email, rate_limit.LOGIN_ACCOUNT)
    ip_wait = await rate_limit.hit(
        "login-ip", rate_limit.client_ip(request), rate_limit.LOGIN_IP
    )
    waits = [w for w in (account_wait, ip_wait) if w is not None]
    if waits:
        raise rate_limit.too_many(max(waits))

    user = await find_user_by_email(db, body.email)
    password_ok = await verify_password(
        body.password, user.hashed_password if user else DUMMY_PASSWORD_HASH
    )
    if user is None or not password_ok:
        raise ApiError(401, "auth.invalid_credentials", "Invalid credentials")

    token = await issue_token(db, user)
    await cleanup_sessions(db)
    await db.commit()
    set_auth_cookies(response, token)
    return await to_user_read(db, user)


@router.post("/logout", status_code=204)
async def logout(
    response: Response,
    session=Depends(get_current_session),
    db: AsyncSession = Depends(get_db),
):
    await revoke_session(db, session[1].jti)
    await db.commit()
    clear_auth_cookies(response)


@router.post("/logout-all", status_code=204)
async def logout_all(
    response: Response,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    await revoke_all_sessions(db, user)
    await db.commit()
    clear_auth_cookies(response)


@router.get("/me", response_model=UserRead)
async def me(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    return await to_user_read(db, user)
