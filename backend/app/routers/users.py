from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.errors import ApiError
from app.models import User
from app.schemas import UserCreate, UserRead
from app.utils.security import get_current_user, hash_password, require_admin
from app.utils.users import find_user_by_email, is_email_conflict, to_user_read

router = APIRouter(prefix="/users", tags=["users"])


def _email_taken() -> ApiError:
    return ApiError(409, "auth.email_taken", "Email already registered")


@router.get("")
async def list_users(
    user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)
) -> list[dict]:
    """Members of the caller's own entity."""
    members = await db.scalars(
        select(User).where(User.entity_id == user.entity_id).order_by(User.full_name, User.id)
    )
    return [
        {
            "id": member.id,
            "email": member.email,
            "full_name": member.full_name,
            "roles": list(member.roles or []),
            "is_admin": member.is_admin,
            "created_at": member.created_at,
        }
        for member in members
    ]


@router.post("", response_model=UserRead, status_code=201)
async def create_user(
    body: UserCreate,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """The only way to add internal users over HTTP: an administrator creates
    users inside their own entity."""
    if await find_user_by_email(db, body.email):
        raise _email_taken()
    user = User(
        entity_id=admin.entity_id,
        email=body.email,
        full_name=body.full_name or body.email.split("@")[0],
        roles=sorted(set(body.roles)),
        hashed_password=await hash_password(body.password),
        is_admin=body.is_admin,
    )
    db.add(user)
    try:
        await db.commit()
    except IntegrityError as error:
        await db.rollback()
        if is_email_conflict(error):
            raise _email_taken()
        raise
    return await to_user_read(db, user)
