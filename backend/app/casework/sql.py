import json
from typing import Any

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession


def jdump(value: Any) -> str:
    return json.dumps(value, ensure_ascii=False, default=str)


async def rows(db: AsyncSession, sql: str, **params: Any) -> list[dict]:
    return [dict(r) for r in (await db.execute(text(sql), params)).mappings().all()]


async def row(db: AsyncSession, sql: str, **params: Any) -> dict | None:
    result = (await db.execute(text(sql), params)).mappings().first()
    return dict(result) if result is not None else None


async def scalar(db: AsyncSession, sql: str, **params: Any) -> Any:
    return (await db.execute(text(sql), params)).scalar()


async def execute(db: AsyncSession, sql: str, **params: Any) -> int:
    return (await db.execute(text(sql), params)).rowcount
