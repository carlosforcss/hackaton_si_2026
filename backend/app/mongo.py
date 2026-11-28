from pymongo import AsyncMongoClient

from app.config import MONGO_DB, MONGO_URL

client: AsyncMongoClient = AsyncMongoClient(MONGO_URL)
db = client[MONGO_DB]


async def ping() -> None:
    await client.admin.command("ping")


async def close() -> None:
    await client.close()
