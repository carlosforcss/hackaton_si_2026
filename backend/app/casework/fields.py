"""Validation and normalization of field values by declared field type."""

import re
import unicodedata
from datetime import date
from typing import Any

RFC_RE = re.compile(r"^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$")
CURP_RE = re.compile(r"^[A-Z]{4}\d{6}[HM][A-Z]{5}[A-Z0-9]\d$")
CLABE_RE = re.compile(r"^\d{18}$")
EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
PHONE_RE = re.compile(r"^\+?\d{8,15}$")


class InvalidFieldValue(ValueError):
    pass


def normalize_name(value: str) -> str:
    """Uppercase, no accents or punctuation, single spaces (company names)."""
    decomposed = unicodedata.normalize("NFKD", value)
    stripped = "".join(c for c in decomposed if not unicodedata.combining(c))
    cleaned = re.sub(r"[^\w\s]", "", stripped.upper())
    return re.sub(r"\s+", " ", cleaned).strip()


def coerce(field: dict, value: Any) -> Any:
    """Returns the normalized value or raises InvalidFieldValue."""
    kind = field["type"]
    if value is None or (isinstance(value, str) and not value.strip()):
        raise InvalidFieldValue("empty")
    if kind == "text":
        if not isinstance(value, str):
            raise InvalidFieldValue("text")
        return value.strip()
    if kind in ("number", "money"):
        if isinstance(value, bool) or not isinstance(value, (int, float)):
            raise InvalidFieldValue("number")
        return value
    if kind == "integer":
        if isinstance(value, bool) or not isinstance(value, int):
            raise InvalidFieldValue("integer")
        return value
    if kind == "boolean":
        if not isinstance(value, bool):
            raise InvalidFieldValue("boolean")
        return value
    if kind == "enum":
        if value not in field.get("options", []):
            raise InvalidFieldValue("enum")
        return value
    if kind == "date":
        try:
            return date.fromisoformat(str(value)).isoformat()
        except ValueError as exc:
            raise InvalidFieldValue("date") from exc
    if not isinstance(value, str):
        raise InvalidFieldValue(kind)
    compact = re.sub(r"\s+", "", value).upper()
    if kind == "rfc":
        if not RFC_RE.match(compact):
            raise InvalidFieldValue("rfc")
        return compact
    if kind == "curp":
        if not CURP_RE.match(compact):
            raise InvalidFieldValue("curp")
        return compact
    if kind == "clabe":
        if not CLABE_RE.match(compact):
            raise InvalidFieldValue("clabe")
        return compact
    if kind == "email":
        if not EMAIL_RE.match(value.strip()):
            raise InvalidFieldValue("email")
        return value.strip().lower()
    if kind == "phone":
        if not PHONE_RE.match(compact):
            raise InvalidFieldValue("phone")
        return compact
    raise InvalidFieldValue("type")
