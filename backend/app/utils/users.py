from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Entity, User
from app.schemas import UserRead

# Constraint names that mean "this email is taken". Any other integrity error is a
# real bug and must not be reported as a duplicate email.
EMAIL_CONSTRAINTS = frozenset({"uq_users_email"})


def is_email_conflict(error: IntegrityError) -> bool:
    for source in (error.orig, getattr(error.orig, "__cause__", None)):
        if getattr(source, "constraint_name", None) in EMAIL_CONSTRAINTS:
            return True
    return False


async def find_user_by_email(db: AsyncSession, email: str) -> User | None:
    """`email` must already be normalized."""
    return (await db.scalars(select(User).where(User.email == email).limit(1))).first()


async def to_user_read(db: AsyncSession, user: User) -> UserRead:
    entity_name = (
        await db.scalars(select(Entity.name).where(Entity.id == user.entity_id))
    ).one()
    return UserRead(
        id=user.id,
        email=user.email,
        full_name=user.full_name,
        roles=list(user.roles or []),
        is_admin=user.is_admin,
        entity_id=user.entity_id,
        entity_name=entity_name,
    )
