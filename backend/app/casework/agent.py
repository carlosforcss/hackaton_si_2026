"""Trámite-creation agent: interview, validated plan (kept in Redis), apply as DRAFT.

The model only ever proposes; `apply_plan` creates resources from the plan stored
server-side, so what the administrator reviewed is exactly what gets created."""

import json
import re
from uuid import uuid4

from pydantic import ValidationError
from redis.exceptions import RedisError
from sqlalchemy.ext.asyncio import AsyncSession

from app.cache import redis_client
from app.casework import catalog, llm
from app.casework.catalog import EXAMPLES_DIR
from app.casework.schemas import AgentMessage, CaseTypeCreate, DocumentTypeCreate
from app.casework.sql import rows
from app.errors import ApiError
from app.models import User
from app.utils import rate_limit
from tools.validate_definition import SCHEMA

PLAN_TTL_SECONDS = 3600
MAX_PLAN_ATTEMPTS = 3
_PREFIX = re.compile(r"^[A-Z]{2,6}$")
_KEY = re.compile(r"^[a-z][a-z0-9_]{1,62}$")

INTERVIEW_SYSTEM = (
    "You are Folio's process-design assistant. The administrator of a Mexican organization "
    "describes a trámite (a business process handled as an expediente). Interview them in "
    "Spanish (es-MX, formal usted, concise, no exclamation marks, no emojis) to learn: who the "
    "titular is (persona física or persona moral) and which other parties take part; which "
    "documents are required and from whom; the stages and steps in order and who performs each "
    "(the case manager, an internal role such as analista or comité, or the external party); "
    "what needs review or approval and how many approvers; deadlines in days; data to capture. "
    "Ask at most two questions per turn. Existing document catalog (reuse these where they "
    "fit):\n<<CATALOG>>\nWhen you know enough to draft a complete flow (titular, at least three "
    "documents or steps, who reviews, final approval or closing), set ready to true, summarize "
    "in the reply what you understood and tell them they can generate the plan. Respond ONLY "
    'with a JSON object: {"reply": string, "ready": boolean}.'
)

PLAN_SYSTEM = (
    "You design trámite flow definitions for Folio. From the conversation, produce ONE JSON "
    "object with exactly these members: summary (string, 1 to 2 sentences, Spanish, formal "
    "usted), narrative (array of 3 to 8 strings; each one sentence in Spanish describing, in "
    "order, what happens and who acts, in plain language for the administrator), key "
    "(snake_case ASCII matching ^[a-z][a-z0-9_]{1,62}$), folio_prefix (2 to 6 uppercase ASCII "
    "letters), new_document_types (array, max 8, of {key, name, description, applies_to (subset "
    'of ["individual","legal_entity"]), ownership ("party" or "case"), max_age_days (integer or '
    "null), has_expiry (boolean)}), definition (object that MUST validate against this JSON "
    "Schema:\n<<SCHEMA>>\n). Rules: schema_version is \"1.0\"; every name, label, description and "
    "instruction is Spanish (es-MX, usted); keys are lowercase ASCII snake_case; exactly one "
    "primary party role (the titular); every requirement.document_type must be a key from the "
    "catalog below or one you list in new_document_types; reuse catalog types whenever one fits "
    "and propose a new type only for a document absent from the catalog; a requirement whose "
    "document type has ownership party needs about_role; every requirement must be fulfilled by "
    "a step (document_upload or photo_capture config.fulfills, e_signature config.produces, or "
    "external_action config.fulfills); step assignee is {type: manager}, {type: role, role: "
    "<lowercase role>} for internal people, or {type: party_role, role: <party role key>} for "
    "the external party; approval steps need config.show; use stages to group steps; no "
    "dependency cycles; set sla_days when a total deadline is known. Catalog:\n<<CATALOG>>\n"
    "Example of a valid definition:\n<<EXAMPLE>>\nRespond ONLY with the JSON object."
)


def _fill(template: str, **values: str) -> str:
    # Not str.format: the prompts contain literal JSON braces.
    for name, value in values.items():
        template = template.replace(f"<<{name.upper()}>>", value)
    return template


def _transcript(messages: list[AgentMessage]) -> str:
    return "Conversación:\n" + "\n".join(
        f"[{'Administrador' if m.role == 'user' else 'Asistente'}] {m.content}" for m in messages
    )


async def _limit(user: User) -> None:
    retry = await rate_limit.hit("agent-user", str(user.id), rate_limit.AGENT_USER)
    if retry is not None:
        raise rate_limit.too_many(retry)


def _plan_key(entity_id: int, plan_id: str) -> str:
    return f"agent:plan:{entity_id}:{plan_id}"


async def _store_plan(entity_id: int, plan_id: str, plan: dict) -> None:
    try:
        await redis_client.setex(
            _plan_key(entity_id, plan_id), PLAN_TTL_SECONDS, json.dumps(plan, ensure_ascii=False)
        )
    except RedisError as exc:
        raise ApiError(503, "service.unavailable", "Cache unavailable") from exc


async def interview(db: AsyncSession, user: User, messages: list[AgentMessage]) -> dict:
    await _limit(user)
    active = [t for t in await catalog.list_document_types(db, user) if t["archived_at"] is None]
    system = _fill(
        INTERVIEW_SYSTEM, catalog="\n".join(f"- {t['key']}: {t['name']}" for t in active)
    )
    raw = await llm.complete_json(system, [{"role": "user", "content": _transcript(messages)}])
    reply = str(raw.get("reply") or "").strip()
    if not reply:
        raise ApiError(502, "agent.upstream_error", "Empty reply")
    return {"reply": reply, "ready": bool(raw.get("ready"))}


async def plan_errors(db: AsyncSession, entity_id: int, raw: object) -> list[str]:
    """Everything that must hold before a model proposal is shown to the administrator."""
    if not isinstance(raw, dict):
        return ["(raíz): the plan must be a JSON object"]
    errors = [
        f"{name}: missing"
        for name in ("summary", "narrative", "key", "folio_prefix", "definition")
        if name not in raw
    ]
    if "key" in raw and not (isinstance(raw["key"], str) and _KEY.match(raw["key"])):
        errors.append("key: must match ^[a-z][a-z0-9_]{1,62}$")
    if "folio_prefix" in raw and not (
        isinstance(raw["folio_prefix"], str) and _PREFIX.match(raw["folio_prefix"])
    ):
        errors.append("folio_prefix: must match ^[A-Z]{2,6}$")

    new_types = raw.get("new_document_types", [])
    if not isinstance(new_types, list) or len(new_types) > 8:
        errors.append("new_document_types: must be an array of at most 8 items")
        new_types = []
    taken = {
        r["key"]
        for r in await rows(db, "SELECT key FROM document_types WHERE org_id = :org", org=entity_id)
    }
    valid: list[dict] = []
    seen: set[str] = set()
    for index, entry in enumerate(new_types):
        try:
            parsed = DocumentTypeCreate.model_validate(entry).model_dump()
        except ValidationError as exc:
            errors.append(f"new_document_types/{index}: {exc.errors()[0]['msg']}")
            continue
        if parsed["key"] in seen:
            errors.append(f"new_document_types/{parsed['key']}: clave duplicada en la lista")
            continue
        seen.add(parsed["key"])
        if parsed["key"] in taken:
            errors.append(
                f"new_document_types/{parsed['key']}: la clave ya existe; "
                "use otra clave o reutilice el tipo existente"
            )
            continue
        valid.append(parsed)

    if isinstance(raw.get("definition"), dict):
        errors += await catalog.definition_errors(
            db,
            entity_id,
            raw["definition"],
            extra_catalog=[
                {"key": t["key"], "applies_to": t["applies_to"], "ownership": t["ownership"]}
                for t in valid
            ],
        )
    elif "definition" in raw:
        errors.append("definition: must be an object")
    return errors


async def _unique_case_key(db: AsyncSession, entity_id: int, key: str) -> str:
    taken = {
        r["key"]
        for r in await rows(db, "SELECT key FROM case_types WHERE org_id = :org", org=entity_id)
    }
    candidate, n = key, 1
    while candidate in taken:
        n += 1
        suffix = f"_{n}"
        candidate = key[: 63 - len(suffix)] + suffix
    return candidate


async def build_plan(
    db: AsyncSession,
    user: User,
    messages: list[AgentMessage],
    previous_plan_id: str | None,
    feedback: str | None,
) -> dict:
    await _limit(user)
    previous: dict | None = None
    if previous_plan_id is not None:
        try:
            stored = await redis_client.get(_plan_key(user.entity_id, previous_plan_id))
        except RedisError as exc:
            raise ApiError(503, "service.unavailable", "Cache unavailable") from exc
        if stored is None:
            raise ApiError(404, "agent.plan_not_found", "Plan expired or already applied")
        previous = json.loads(stored)

    active = [t for t in await catalog.list_document_types(db, user) if t["archived_at"] is None]
    system = _fill(
        PLAN_SYSTEM,
        schema=json.dumps(SCHEMA, ensure_ascii=False),
        catalog="\n".join(
            f"- {t['key']}: {t['name']} (applies_to={','.join(t['applies_to'])}, "
            f"ownership={t['ownership']})"
            for t in active
        ),
        example=(EXAMPLES_DIR / "ingreso_colaborador.json").read_text(),
    )
    text = _transcript(messages)
    if previous is not None:
        text += (
            "\n\nPlan anterior (JSON):\n"
            + json.dumps(previous, ensure_ascii=False)
            + "\n\nCambios solicitados por el administrador:\n"
            + (feedback or "Ninguno; mejore el plan con base en la conversación.")
            + "\n\nDevuelva el plan completo corregido."
        )
    convo: list[dict] = [{"role": "user", "content": text}]

    errors: list[str] = []
    raw: dict = {}
    for _ in range(MAX_PLAN_ATTEMPTS):
        raw = await llm.complete_json(system, convo)
        errors = await plan_errors(db, user.entity_id, raw)
        if not errors:
            break
        convo += [
            {"role": "assistant", "content": json.dumps(raw, ensure_ascii=False)},
            {
                "role": "user",
                "content": "Validation errors, return the full corrected JSON:\n" + "\n".join(errors),
            },
        ]
    else:
        raise ApiError(
            422, "agent.plan_failed", "Plan did not validate", details={"errors": errors}
        )

    new_types = [DocumentTypeCreate.model_validate(t).model_dump() for t in raw.get("new_document_types", [])]
    new_keys = {t["key"] for t in new_types}
    names = {t["key"]: t["name"] for t in active}
    referenced = {r["document_type"] for r in raw["definition"].get("requirements", [])}
    narrative = raw["narrative"] if isinstance(raw["narrative"], list) else [raw["narrative"]]
    plan = {
        "summary": str(raw["summary"]),
        "narrative": [str(line) for line in narrative],
        "key": await _unique_case_key(db, user.entity_id, raw["key"]),
        "folio_prefix": raw["folio_prefix"],
        "new_document_types": new_types,
        "existing_document_types": [
            {"key": key, "name": names[key]}
            for key in sorted(referenced - new_keys)
            if key in names
        ],
        "definition": raw["definition"],
    }
    plan_id = uuid4().hex
    await _store_plan(user.entity_id, plan_id, plan)
    return {"plan_id": plan_id, "plan": plan}


async def apply_plan(db: AsyncSession, user: User, plan_id: str) -> dict:
    # Read before any DB rollback: that expires the ORM user and a lazy reload would fail.
    entity_id = user.entity_id
    try:
        stored = await redis_client.getdel(_plan_key(entity_id, plan_id))
    except RedisError as exc:
        raise ApiError(503, "service.unavailable", "Cache unavailable") from exc
    if stored is None:
        raise ApiError(404, "agent.plan_not_found", "Plan expired or already applied")
    plan = json.loads(stored)

    created_types: list[str] = []
    try:
        for entry in plan["new_document_types"]:
            try:
                await catalog.create_document_type(db, user, entry)
            except ApiError as exc:
                if exc.code != "document_type.key_taken":
                    raise
                await db.refresh(user)  # the rollback expired it
                continue
            created_types.append(entry["key"])
        created = await catalog.create_case_type(
            db,
            user,
            key=plan["key"],
            folio_prefix=plan["folio_prefix"],
            definition=plan["definition"],
            changelog="Creado con el asistente",
            authored_by="agent",
        )
    except Exception:
        # Let the administrator retry the same reviewed plan (e.g. after a taken key).
        await _store_plan(entity_id, plan_id, plan)
        raise
    return {
        "case_type_id": created["id"],
        "key": created["key"],
        "version_id": created["version"]["id"],
        "created_document_types": created_types,
        "reused_document_types": [t["key"] for t in plan["existing_document_types"]],
    }
