"""Evidence files on the local upload directory.

A storage key is `files/<org>/<case>/<uuid>`: built here, never from user input, so
a key read back from the database cannot escape `UPLOAD_DIR`. Keys of the demo and
test fixtures (`demo://`, `test://`) have no file behind them.
"""

import asyncio
from pathlib import Path
from uuid import UUID, uuid4

from app import config
from app.errors import ApiError

_PREFIX = "files/"


def _root() -> Path:
    return config.UPLOAD_DIR.resolve()


async def save(org_id: int, case_id: UUID, content: bytes) -> str:
    key = f"{_PREFIX}{org_id}/{case_id}/{uuid4().hex}"
    path = _root() / key

    def write() -> None:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(content)

    await asyncio.to_thread(write)
    return key


def path_of(key: str | None) -> Path:
    """The file behind a storage key, or 404 when there is none."""
    if not key or not key.startswith(_PREFIX):
        raise ApiError(404, "case.file_unavailable", "The file is not available")
    path = (_root() / key).resolve()
    if not path.is_relative_to(_root()) or not path.is_file():
        raise ApiError(404, "case.file_unavailable", "The file is not available")
    return path
