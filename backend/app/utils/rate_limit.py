"""Redis fixed-window abuse limits.

Buckets are keyed by an HMAC of the kind and identifier, so neither raw emails
nor IP addresses are stored. Every attempt counts (no refund on success): a
refund `DECR` after the key expired would create a TTL-less negative key. When
Redis is unavailable the limiter fails closed.
"""

import hashlib
import hmac

from fastapi import Request
from redis.exceptions import RedisError

from app.cache import redis_client
from app.config import SECRET_KEY, TRUSTED_PROXY_HOPS
from app.errors import ApiError

# (limit, window_seconds)
AGENT_USER = (40, 60 * 60)
LOGIN_ACCOUNT = (10, 15 * 60)
LOGIN_IP = (50, 15 * 60)
PORTAL_IP = (300, 10 * 60)
PORTAL_UPLOAD_LINK = (40, 60 * 60)
REDEEM_IP = (30, 10 * 60)
REGISTER_IP = (5, 60 * 60)
SANDBOX_IP = (5, 60 * 60)
VERIFY_IP = (60, 10 * 60)


def client_ip(request: Request) -> str:
    """The client address as seen by the outermost trusted proxy. Only the
    right-most `TRUSTED_PROXY_HOPS` X-Forwarded-For entries are trusted; anything
    the client prepended to the header is ignored."""
    peer = request.client.host if request.client else "unknown"
    if TRUSTED_PROXY_HOPS == 0:
        return peer
    entries = [
        part.strip()
        for part in request.headers.get("x-forwarded-for", "").split(",")
        if part.strip()
    ]
    if len(entries) < TRUSTED_PROXY_HOPS:
        return peer
    return entries[-TRUSTED_PROXY_HOPS]


def bucket_key(kind: str, identifier: str) -> str:
    digest = hmac.new(
        SECRET_KEY.encode(), f"{kind}\0{identifier}".encode(), hashlib.sha256
    ).hexdigest()
    return f"rl:{digest}"


async def hit(kind: str, identifier: str, limit_window: tuple[int, int]) -> int | None:
    """Count one event. Returns None while within the limit, or the Retry-After
    seconds once the limit for this window has been exceeded."""
    limit, window = limit_window
    key = bucket_key(kind, identifier)
    try:
        async with redis_client.pipeline(transaction=True) as pipe:
            pipe.incr(key)
            pipe.expire(key, window, nx=True)
            pipe.ttl(key)
            count, _, ttl = await pipe.execute()
    except RedisError as exc:
        raise ApiError(503, "service.unavailable", "Cache unavailable") from exc
    return None if count <= limit else max(int(ttl), 1)


def too_many(retry_after: int) -> ApiError:
    return ApiError(
        429,
        "rate_limit.too_many_requests",
        "Too many requests",
        headers={"Retry-After": str(retry_after)},
    )
