from redis.asyncio import Redis

from app.config import REDIS_URL

redis_client: Redis = Redis.from_url(REDIS_URL, decode_responses=True)
# Raw bytes (public sandbox photos); the shared client decodes every reply as text.
redis_binary: Redis = Redis.from_url(REDIS_URL, decode_responses=False)


async def ping() -> None:
    await redis_client.ping()


async def close() -> None:
    await redis_client.aclose()
    await redis_binary.aclose()
