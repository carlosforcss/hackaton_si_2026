import ipaddress
import os
from pathlib import Path
from urllib.parse import urlsplit


def _required(name: str) -> str:
    value = os.environ.get(name)
    if value is None or not value.strip():
        raise RuntimeError(f"{name} is required")
    return value


def _origin(value: str, *, name: str, require_https_remote: bool = False) -> str:
    if value != value.strip() or any(ord(char) < 32 for char in value):
        raise RuntimeError(f"{name} must be an absolute HTTP(S) origin")

    parsed = urlsplit(value)
    try:
        port = parsed.port
    except ValueError as exc:
        raise RuntimeError(f"{name} has an invalid port") from exc

    if (
        parsed.scheme not in {"http", "https"}
        or not parsed.hostname
        or parsed.username is not None
        or parsed.password is not None
        or parsed.path
        or parsed.query
        or parsed.fragment
        or value.endswith("/")
    ):
        raise RuntimeError(
            f"{name} must be an absolute HTTP(S) origin without path, query, "
            "fragment, userinfo, or trailing slash"
        )

    hostname = parsed.hostname.rstrip(".").lower()
    is_loopback = hostname == "localhost"
    try:
        is_loopback = is_loopback or ipaddress.ip_address(hostname).is_loopback
    except ValueError:
        pass
    if require_https_remote and parsed.scheme != "https" and not is_loopback:
        raise RuntimeError(f"{name} must use HTTPS outside loopback development")

    default_port = 80 if parsed.scheme == "http" else 443
    port_suffix = "" if port in (None, default_port) else f":{port}"
    host = f"[{hostname}]" if ":" in hostname else hostname
    canonical = f"{parsed.scheme}://{host}{port_suffix}"
    if value != canonical:
        raise RuntimeError(f"{name} must use its canonical origin form: {canonical}")
    return canonical


SECRET_KEY: str = _required("SECRET_KEY")
if len(SECRET_KEY.encode("utf-8")) < 32:
    raise RuntimeError("SECRET_KEY must contain at least 32 UTF-8 bytes")

ALGORITHM: str = "HS256"


def _positive_int(name: str, default: str) -> int:
    try:
        value = int(os.environ.get(name, default))
    except ValueError as exc:
        raise RuntimeError(f"{name} must be an integer") from exc
    if value <= 0:
        raise RuntimeError(f"{name} must be positive")
    return value


ACCESS_TOKEN_EXPIRE_MINUTES: int = _positive_int("ACCESS_TOKEN_EXPIRE_MINUTES", "10080")
ACCESS_GRANT_EXPIRE_MINUTES: int = _positive_int("ACCESS_GRANT_EXPIRE_MINUTES", "43200")

PUBLIC_BASE_URL: str = _origin(
    _required("PUBLIC_BASE_URL"),
    name="PUBLIC_BASE_URL",
    require_https_remote=True,
)

# Audiences keep each token class unusable at the other boundary: browser
# sessions are bound to the API, link-grant cookies to the access endpoints.
API_AUDIENCE: str = f"{PUBLIC_BASE_URL}/api"
ACCESS_AUDIENCE: str = f"{PUBLIC_BASE_URL}/access"

MONGO_URL: str = _required("MONGO_URL")
MONGO_DB: str = _required("MONGO_DB")
REDIS_URL: str = _required("REDIS_URL")

_public_host = urlsplit(PUBLIC_BASE_URL).hostname or ""
_loopback = _public_host == "localhost"
try:
    _loopback = _loopback or ipaddress.ip_address(_public_host).is_loopback
except ValueError:
    pass
# Secure cookies are mandatory everywhere except loopback development, where the
# `__Host-` prefix (which also requires Secure) cannot be used over plain HTTP.
COOKIE_SECURE: bool = not _loopback
_COOKIE_PREFIX = "__Host-" if COOKIE_SECURE else ""
API_COOKIE: str = f"{_COOKIE_PREFIX}tt_api"
CSRF_COOKIE: str = f"{_COOKIE_PREFIX}tt_csrf"
ACCESS_COOKIE: str = f"{_COOKIE_PREFIX}tt_grant"

# Number of trusted reverse-proxy addresses appended to X-Forwarded-For in front
# of the application. 0 means the socket peer is the client. Production sets
# this to the measured proxy depth; never trust the header's left-most value.
try:
    TRUSTED_PROXY_HOPS: int = int(os.environ.get("TRUSTED_PROXY_HOPS", "0"))
except ValueError as exc:
    raise RuntimeError("TRUSTED_PROXY_HOPS must be an integer") from exc
if TRUSTED_PROXY_HOPS < 0:
    raise RuntimeError("TRUSTED_PROXY_HOPS must not be negative")

# Optional: the agent endpoints answer 503 `agent.unavailable` while unset.
OPENAI_API_KEY: str | None = (os.environ.get("OPENAI_API_KEY") or "").strip() or None
OPENAI_MODEL: str = os.environ.get("OPENAI_MODEL", "gpt-4.1").strip() or "gpt-4.1"

# Files uploaded through the participant portal live on this directory (a Docker
# volume in production). It must be writable by the app user.
UPLOAD_DIR: Path = Path(os.environ.get("UPLOAD_DIR", "/data/uploads"))
# How long a participant link works before the manager has to issue a new one.
PORTAL_LINK_DAYS: int = 30
