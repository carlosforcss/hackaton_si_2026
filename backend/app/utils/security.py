"""Password hashing, access tokens, browser-session cookies, and auth dependencies.

A session token is a JWT carried only in the HttpOnly API cookie
(``aud=<origin>/api``). It must also have an unrevoked, unexpired
``auth_session`` row for its hashed ``jti`` and a ``ver`` equal to the user's
current ``token_version``. State-changing requests additionally need the CSRF
header to match the readable CSRF cookie.
"""

import hashlib
import secrets
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Optional

import jwt
from anyio import to_thread
from fastapi import Depends, Request, Response
from passlib.context import CryptContext
from sqlalchemy import delete, func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import (
    ACCESS_TOKEN_EXPIRE_MINUTES,
    ALGORITHM,
    API_AUDIENCE,
    API_COOKIE,
    COOKIE_SECURE,
    CSRF_COOKIE,
    PUBLIC_BASE_URL,
    SECRET_KEY,
)
from app.database import get_db
from app.errors import ApiError
from app.models import AuthSession, User

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
# Verified against when an account does not exist, so response time does not
# reveal whether an email is registered.
DUMMY_PASSWORD_HASH = pwd_context.hash(secrets.token_hex(16))

_REQUIRED_CLAIMS = ["exp", "iat", "iss", "aud", "sub", "jti", "ver"]
SAFE_METHODS = frozenset({"GET", "HEAD", "OPTIONS"})

# bcrypt only reads the first 72 bytes; refuse to silently truncate new passwords.
PASSWORD_MIN_BYTES = 8
PASSWORD_MAX_BYTES = 72


def validate_new_password(password: str) -> str:
    size = len(password.encode("utf-8"))
    if size < PASSWORD_MIN_BYTES:
        raise ValueError(f"Password must be at least {PASSWORD_MIN_BYTES} characters")
    if size > PASSWORD_MAX_BYTES:
        raise ValueError(f"Password must be at most {PASSWORD_MAX_BYTES} bytes")
    return password


def normalize_email(email: str) -> str:
    return email.strip().lower()


async def hash_password(password: str) -> str:
    return await to_thread.run_sync(pwd_context.hash, password)


async def verify_password(plain: str, hashed: str) -> bool:
    return await to_thread.run_sync(pwd_context.verify, plain, hashed)


def sha256_hex(value: str) -> str:
    return hashlib.sha256(value.encode("utf-8")).hexdigest()


# ── Tokens ────────────────────────────────────────────────────────────────────


@dataclass(frozen=True)
class TokenClaims:
    user_id: int
    jti: str
    version: int
    expires_at: datetime


def token_lifetime_seconds() -> int:
    return ACCESS_TOKEN_EXPIRE_MINUTES * 60


async def issue_token(db: AsyncSession, user: User) -> str:
    """Mint a token and stage its session row; the caller commits."""
    now = datetime.now(timezone.utc)
    expires = now + timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    jti = secrets.token_urlsafe(24)
    payload = {
        "iss": PUBLIC_BASE_URL,
        "aud": API_AUDIENCE,
        "sub": str(user.id),
        "iat": int(now.timestamp()),
        "exp": int(expires.timestamp()),
        "jti": jti,
        "ver": user.token_version,
    }
    db.add(AuthSession(jti_hash=sha256_hex(jti), user_id=user.id, expires_at=expires))
    await db.flush()
    return jwt.encode(payload, SECRET_KEY, algorithm=ALGORITHM)


def decode_token(token: str) -> Optional[TokenClaims]:
    """Strict signature/claim validation; revocation is checked separately."""
    try:
        payload = jwt.decode(
            token,
            SECRET_KEY,
            algorithms=[ALGORITHM],
            audience=API_AUDIENCE,
            issuer=PUBLIC_BASE_URL,
            options={"require": _REQUIRED_CLAIMS},
        )
        version = payload["ver"]
        jti = payload["jti"]
        if isinstance(version, bool) or not isinstance(version, int):
            return None
        if not isinstance(jti, str) or not jti:
            return None
        return TokenClaims(
            user_id=int(payload["sub"]),
            jti=jti,
            version=version,
            expires_at=datetime.fromtimestamp(payload["exp"], tz=timezone.utc),
        )
    except (jwt.PyJWTError, ValueError, TypeError):
        return None


async def authenticate(
    db: AsyncSession, token: str
) -> Optional[tuple[User, TokenClaims]]:
    """Validate a token and its live session; returns the user it represents."""
    claims = decode_token(token)
    if claims is None:
        return None
    user = (
        await db.scalars(
            select(User)
            .join(AuthSession, AuthSession.user_id == User.id)
            .where(
                AuthSession.jti_hash == sha256_hex(claims.jti),
                AuthSession.revoked_at.is_(None),
                AuthSession.expires_at > func.now(),
                User.id == claims.user_id,
                User.token_version == claims.version,
            )
        )
    ).first()
    return (user, claims) if user is not None else None


async def revoke_session(db: AsyncSession, jti: str) -> None:
    await db.execute(
        update(AuthSession)
        .where(AuthSession.jti_hash == sha256_hex(jti), AuthSession.revoked_at.is_(None))
        .values(revoked_at=func.now())
    )


async def revoke_all_sessions(db: AsyncSession, user: User) -> None:
    """Invalidate every outstanding token for the user. Caller commits."""
    user.token_version = (user.token_version or 0) + 1
    await db.execute(
        update(AuthSession)
        .where(AuthSession.user_id == user.id, AuthSession.revoked_at.is_(None))
        .values(revoked_at=func.now())
    )


async def cleanup_sessions(db: AsyncSession, limit: int = 200) -> None:
    """Bounded purge of session rows that expired more than a day ago."""
    stale = (
        select(AuthSession.jti_hash)
        .where(AuthSession.expires_at < func.now() - timedelta(days=1))
        .limit(limit)
    )
    await db.execute(delete(AuthSession).where(AuthSession.jti_hash.in_(stale)))


# ── Cookies and CSRF ──────────────────────────────────────────────────────────


def set_auth_cookies(response: Response, token: str) -> None:
    max_age = token_lifetime_seconds()
    response.set_cookie(
        API_COOKIE,
        token,
        max_age=max_age,
        path="/",
        secure=COOKIE_SECURE,
        httponly=True,
        samesite="lax",
    )
    # Readable by the SPA so it can echo the value in X-CSRF-Token.
    response.set_cookie(
        CSRF_COOKIE,
        secrets.token_urlsafe(32),
        max_age=max_age,
        path="/",
        secure=COOKIE_SECURE,
        httponly=False,
        samesite="lax",
    )


def clear_auth_cookies(response: Response) -> None:
    for name, httponly in ((API_COOKIE, True), (CSRF_COOKIE, False)):
        response.delete_cookie(
            name, path="/", secure=COOKIE_SECURE, httponly=httponly, samesite="lax"
        )


def _check_csrf(request: Request) -> None:
    cookie = request.cookies.get(CSRF_COOKIE, "")
    header = request.headers.get("x-csrf-token", "")
    if not cookie or not secrets.compare_digest(cookie.encode(), header.encode()):
        raise ApiError(403, "auth.csrf_failed", "CSRF check failed")


async def _authenticate_request(
    request: Request, db: AsyncSession
) -> Optional[tuple[User, TokenClaims]]:
    token = request.cookies.get(API_COOKIE)
    if token is None:
        return None
    if request.method not in SAFE_METHODS:
        _check_csrf(request)
    authenticated = await authenticate(db, token)
    if authenticated is None:
        raise ApiError(401, "auth.session_invalid", "Invalid or expired session")
    return authenticated


async def get_current_session(
    request: Request, db: AsyncSession = Depends(get_db)
) -> tuple[User, TokenClaims]:
    authenticated = await _authenticate_request(request, db)
    if authenticated is None:
        raise ApiError(401, "auth.not_authenticated", "Not authenticated")
    return authenticated


async def get_current_user(session=Depends(get_current_session)) -> User:
    """Returns the authenticated User or raises 401."""
    return session[0]


async def get_current_user_optional(
    request: Request, db: AsyncSession = Depends(get_db)
) -> Optional[User]:
    """None for anonymous callers; 401 when a credential *was* supplied but is
    invalid, so private data never silently disappears behind a dead session."""
    authenticated = await _authenticate_request(request, db)
    return authenticated[0] if authenticated else None


async def require_admin(user: User = Depends(get_current_user)) -> User:
    """The authenticated administrator of the caller's own entity, else 403."""
    if not user.is_admin:
        raise ApiError(403, "auth.admin_required", "Administrator access required")
    return user
