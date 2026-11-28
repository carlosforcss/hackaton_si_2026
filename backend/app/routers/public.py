"""Unauthenticated endpoints: the landing-page sandbox and document verification.

The sandbox is a one-hour Redis scratch space keyed by an unguessable capability
id (the QR code carries it). It mutates nothing but its own keys, so there is no
session and no CSRF check; abuse is bounded by a per-IP creation limit, three
photos per sandbox and a hard TTL. Verification only reads, and exposes the
organization name, folio, event count and timestamps.
"""

import hashlib
import json
import re
import secrets
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, File, Request, Response, UploadFile
from pydantic import BaseModel, Field
from redis.exceptions import RedisError
from sqlalchemy.ext.asyncio import AsyncSession

from app.cache import redis_binary, redis_client
from app.casework.sql import row, scalar
from app.database import get_db
from app.errors import ApiError
from app.utils import rate_limit

router = APIRouter(prefix="/public", tags=["public"])

SANDBOX_TTL_SECONDS = 60 * 60
MAX_PHOTOS = 3
MAX_PHOTO_BYTES = 4 * 1024 * 1024
ID_PATTERN = re.compile(r"^[A-Za-z0-9_-]{16,64}$")
SHA256_PATTERN = re.compile(r"^[0-9a-f]{64}$")
DEMO_FOLIO_PREFIX = "DEM-"
ACUSE_FILE_NAMES = ("Identificación", "Comprobante")
ACUSE_EXTRA_NAME = "Anexo"
SIGNATURE_FILE_NAME = "Firma"
DEMO_ORGANIZATION = "Folio (demostración)"

# Store a photo atomically: the sandbox must still exist and be under the limit,
# and the photo inherits the sandbox's remaining lifetime. Returns the photo
# number, 0 when the limit is reached, -1 when the sandbox is gone.
_ADD_PHOTO = """
if redis.call('EXISTS', KEYS[1]) == 0 then return -1 end
local n = redis.call('HINCRBY', KEYS[1], 'photo_seq', 1)
if n > tonumber(ARGV[1]) then
  redis.call('HINCRBY', KEYS[1], 'photo_seq', -1)
  return 0
end
local ttl = math.max(redis.call('PTTL', KEYS[1]), 1)
redis.call('SET', KEYS[1] .. ':photo:' .. n, ARGV[3], 'PX', ttl)
redis.call('HSET', KEYS[1], 'photo:' .. n, ARGV[2])
return n
"""

# First writer wins and also indexes the acuse hash (for public verification)
# with the sandbox's remaining lifetime; a vanished sandbox returns false.
_SET_ACUSE = """
if redis.call('EXISTS', KEYS[1]) == 0 then return false end
if redis.call('HSETNX', KEYS[1], 'acuse', ARGV[1]) == 1 then
  redis.call('SET', KEYS[2], ARGV[2], 'PX', math.max(redis.call('PTTL', KEYS[1]), 1))
end
return redis.call('HGET', KEYS[1], 'acuse')
"""


@contextmanager
def _redis_guard():
    try:
        yield
    except RedisError as exc:
        raise ApiError(503, "service.unavailable", "Cache unavailable") from exc


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _iso(moment: datetime) -> str:
    return moment.isoformat().replace("+00:00", "Z")


def _sandbox_key(sandbox_id: str) -> str:
    return f"sandbox:{sandbox_id}"


def _acuse_index_key(digest: str) -> str:
    return f"sandbox-acuse:{digest}"


def _not_found() -> ApiError:
    return ApiError(404, "sandbox.not_found", "Sandbox not found or expired")


def _valid_id(sandbox_id: str) -> str:
    if not ID_PATTERN.match(sandbox_id):
        raise _not_found()
    return sandbox_id


async def _load_sandbox(sandbox_id: str) -> dict[str, str]:
    _valid_id(sandbox_id)
    with _redis_guard():
        data = await redis_client.hgetall(_sandbox_key(sandbox_id))
    if not data:
        raise _not_found()
    return data


def _photos(data: dict[str, str]) -> list[dict]:
    photos = []
    for field, value in data.items():
        if field.startswith("photo:"):
            meta = json.loads(value)
            meta.pop("content_type", None)
            photos.append({"n": int(field.split(":", 1)[1]), **meta})
    return sorted(photos, key=lambda photo: photo["n"])


def _detect_image(content: bytes) -> str | None:
    if content.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if content.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if content[:4] == b"RIFF" and content[8:12] == b"WEBP":
        return "image/webp"
    return None


class SandboxCreated(BaseModel):
    id: str
    expires_at: str


class AcuseRequest(BaseModel):
    signature_sha256: str = Field(pattern=r"^[0-9a-fA-F]{64}$")


@router.post("/sandbox", response_model=SandboxCreated, status_code=201)
async def create_sandbox(request: Request):
    wait = await rate_limit.hit(
        "sandbox-ip", rate_limit.client_ip(request), rate_limit.SANDBOX_IP
    )
    if wait is not None:
        raise rate_limit.too_many(wait)

    sandbox_id = secrets.token_urlsafe(16)
    created = _now()
    expires = created + timedelta(seconds=SANDBOX_TTL_SECONDS)
    key = _sandbox_key(sandbox_id)
    with _redis_guard():
        async with redis_client.pipeline(transaction=True) as pipe:
            pipe.hset(key, mapping={"created_at": _iso(created), "expires_at": _iso(expires)})
            pipe.expire(key, SANDBOX_TTL_SECONDS)
            await pipe.execute()
    return SandboxCreated(id=sandbox_id, expires_at=_iso(expires))


@router.get("/sandbox/{sandbox_id}")
async def get_sandbox(sandbox_id: str):
    data = await _load_sandbox(sandbox_id)
    acuse = json.loads(data["acuse"]) if "acuse" in data else None
    return {
        "expires_at": data["expires_at"],
        "photos": _photos(data),
        "acuse": acuse,
        # Reserved for the extraction worker.
        "extraction": None,
    }


@router.post("/sandbox/{sandbox_id}/photo", status_code=201)
async def upload_photo(sandbox_id: str, file: UploadFile = File(...)):
    await _load_sandbox(sandbox_id)
    content = await file.read(MAX_PHOTO_BYTES + 1)
    if len(content) > MAX_PHOTO_BYTES:
        raise ApiError(413, "sandbox.photo_too_large", "Photo exceeds 4 MB")
    mime_type = _detect_image(content)
    if mime_type is None:
        raise ApiError(415, "sandbox.unsupported_type", "Only JPEG, PNG or WebP images")

    meta = {
        "sha256": hashlib.sha256(content).hexdigest(),
        "size": len(content),
        "uploaded_at": _iso(_now()),
        "content_type": mime_type,
    }
    with _redis_guard():
        number = await redis_client.eval(
            _ADD_PHOTO, 1, _sandbox_key(sandbox_id), MAX_PHOTOS, json.dumps(meta), content
        )
    if number == -1:
        raise _not_found()
    if number == 0:
        raise ApiError(409, "sandbox.photo_limit", "Photo limit reached")
    return {"n": number, **{k: v for k, v in meta.items() if k != "content_type"}}


@router.get("/sandbox/{sandbox_id}/photo/{n}")
async def get_photo(sandbox_id: str, n: int):
    data = await _load_sandbox(sandbox_id)
    meta = data.get(f"photo:{n}")
    if meta is None:
        raise _not_found()
    with _redis_guard():
        content = await redis_binary.get(f"{_sandbox_key(sandbox_id)}:photo:{n}")
    if content is None:
        raise _not_found()
    return Response(
        content=content,
        media_type=json.loads(meta)["content_type"],
        headers={"Cache-Control": "no-store"},
    )


@router.post("/sandbox/{sandbox_id}/acuse")
async def issue_acuse(sandbox_id: str, body: AcuseRequest):
    data = await _load_sandbox(sandbox_id)
    if "acuse" in data:
        return json.loads(data["acuse"])

    photos = _photos(data)
    signature = body.signature_sha256.lower()
    issued = _now()
    issued_at = _iso(issued)
    folio = "{}{}-{:06d}".format(
        DEMO_FOLIO_PREFIX,
        issued.year,
        int(hashlib.sha256(sandbox_id.encode()).hexdigest(), 16) % 10**6,
    )
    digest = hashlib.sha256(
        "|".join([folio, ",".join(sorted(p["sha256"] for p in photos)), signature, issued_at]).encode()
    ).hexdigest()
    files = [
        {
            "name": ACUSE_FILE_NAMES[index] if index < len(ACUSE_FILE_NAMES) else ACUSE_EXTRA_NAME,
            "sha256": photo["sha256"],
        }
        for index, photo in enumerate(photos)
    ]
    files.append({"name": SIGNATURE_FILE_NAME, "sha256": signature})
    acuse = {"folio": folio, "hash": digest, "issued_at": issued_at, "files": files}

    with _redis_guard():
        stored = await redis_client.eval(
            _SET_ACUSE,
            2,
            _sandbox_key(sandbox_id),
            _acuse_index_key(digest),
            json.dumps(acuse),
            sandbox_id,
        )
    if not stored:
        raise _not_found()
    return json.loads(stored)


async def _verify_demo(folio: str, digest: str) -> dict | None:
    with _redis_guard():
        sandbox_id = await redis_client.get(_acuse_index_key(digest))
        stored = (
            await redis_client.hget(_sandbox_key(sandbox_id), "acuse") if sandbox_id else None
        )
    if stored is None:
        return None
    acuse = json.loads(stored)
    if acuse["folio"] != folio or acuse["hash"] != digest:
        return None
    return {
        "status": "authentic",
        "folio": folio,
        "organization": DEMO_ORGANIZATION,
        "anchored_seq": None,
        "anchored_at": acuse["issued_at"],
        "events": None,
        "broken_at": None,
    }


@router.get("/verify/{folio}/{digest}")
async def verify_document(
    folio: str, digest: str, request: Request, db: AsyncSession = Depends(get_db)
):
    wait = await rate_limit.hit(
        "verify-ip", rate_limit.client_ip(request), rate_limit.VERIFY_IP
    )
    if wait is not None:
        raise rate_limit.too_many(wait)

    digest = digest.lower()
    unknown = {
        "status": "unknown",
        "folio": folio,
        "organization": None,
        "anchored_seq": None,
        "anchored_at": None,
        "events": None,
        "broken_at": None,
    }
    if not SHA256_PATTERN.match(digest) or len(folio) > 64:
        return unknown

    if folio.startswith(DEMO_FOLIO_PREFIX):
        return await _verify_demo(folio, digest) or unknown

    anchor = await row(
        db,
        """
        SELECT c.id AS case_id, c.folio, en.name AS organization, e.seq, e.occurred_at
        FROM case_events e
        JOIN cases c ON c.id = e.case_id
        JOIN entity en ON en.id = c.org_id
        WHERE e.hash = :hash AND c.folio = :folio
        """,
        hash=digest,
        folio=folio,
    )
    if anchor is None:
        return unknown

    chain = await row(
        db, "SELECT ok, broken_at FROM verify_case_chain(:id)", id=anchor["case_id"]
    )
    assert chain is not None
    events = await scalar(
        db, "SELECT count(*) FROM case_events WHERE case_id = :id", id=anchor["case_id"]
    )
    return {
        "status": "authentic" if chain["ok"] else "tampered",
        "folio": anchor["folio"],
        "organization": anchor["organization"],
        "anchored_seq": anchor["seq"],
        "anchored_at": _iso(anchor["occurred_at"].astimezone(timezone.utc)),
        "events": events,
        "broken_at": chain["broken_at"],
    }
