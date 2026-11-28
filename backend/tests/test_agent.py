import copy
import json
from pathlib import Path

import pytest

from app.casework import llm
from tests.casework_helpers import make_org

pytestmark = pytest.mark.asyncio(loop_scope="session")

EXAMPLES = Path(__file__).resolve().parents[1] / "examples"
MESSAGES = {"messages": [{"role": "user", "content": "Quiero crear el ingreso de colaboradores."}]}


def valid_plan() -> dict:
    definition = json.loads((EXAMPLES / "ingreso_colaborador.json").read_text())
    definition["requirements"].append(
        {
            "key": "carta",
            "label": "Carta de recomendación",
            "document_type": "carta_recomendacion",
            "about_role": "colaborador",
        }
    )
    definition["steps"][0]["config"]["fulfills"].append("carta")
    return {
        "summary": "Alta de colaboradores con revisión documental.",
        "narrative": ["El colaborador sube sus documentos.", "Un analista los revisa.", "Se cierra."],
        "key": "ingreso_demo",
        "folio_prefix": "IDM",
        "new_document_types": [
            {
                "key": "carta_recomendacion",
                "name": "Carta de recomendación",
                "description": "",
                "applies_to": ["individual"],
                "ownership": "party",
                "max_age_days": None,
                "has_expiry": False,
            }
        ],
        "definition": definition,
    }


@pytest.fixture
def fake_llm(monkeypatch):
    """Queue of canned model replies; `calls` records the systems/messages it received."""
    queue: list[dict] = []
    calls: list[tuple[str, list[dict]]] = []

    async def complete_json(system: str, messages: list[dict]) -> dict:
        calls.append((system, copy.deepcopy(messages)))
        return queue.pop(0)

    monkeypatch.setattr(llm, "complete_json", complete_json)
    return queue, calls


async def make_plan(client, headers, queue) -> dict:
    queue.append(valid_plan())
    response = await client.post("/api/agent/plan", json=MESSAGES, headers=headers)
    assert response.status_code == 200, response.text
    return response.json()


async def test_interview_is_admin_only(client, fake_llm):
    queue, _ = fake_llm
    org = await make_org()
    queue.append({"reply": "¿Quién es el titular?", "ready": False})

    ok = await client.post("/api/agent/interview", json=MESSAGES, headers=org["headers"]["ana"])
    assert ok.status_code == 200
    assert ok.json() == {"reply": "¿Quién es el titular?", "ready": False}

    denied = await client.post("/api/agent/interview", json=MESSAGES, headers=org["headers"]["luis"])
    assert (denied.status_code, denied.json()["error"]["code"]) == (403, "auth.admin_required")

    last_is_assistant = {"messages": [{"role": "assistant", "content": "Hola"}]}
    bad = await client.post(
        "/api/agent/interview", json=last_is_assistant, headers=org["headers"]["ana"]
    )
    assert (bad.status_code, bad.json()["error"]["code"]) == (422, "validation_error")


async def test_plan_is_validated_and_normalized(client, fake_llm):
    queue, _ = fake_llm
    org = await make_org()
    body = await make_plan(client, org["headers"]["ana"], queue)

    assert len(body["plan_id"]) == 32
    plan = body["plan"]
    assert plan["key"] == "ingreso_demo"
    assert [t["key"] for t in plan["new_document_types"]] == ["carta_recomendacion"]
    existing = {t["key"] for t in plan["existing_document_types"]}
    assert "ine" in existing and "carta_recomendacion" not in existing


async def test_plan_key_is_made_unique(client, fake_llm):
    queue, _ = fake_llm
    org = await make_org()
    raw = valid_plan()
    raw["key"] = "ingreso_colaborador"  # already published for every demo entity
    queue.append(raw)
    response = await client.post("/api/agent/plan", json=MESSAGES, headers=org["headers"]["ana"])
    assert response.json()["plan"]["key"] == "ingreso_colaborador_2"


async def test_plan_repairs_then_gives_up(client, fake_llm):
    queue, calls = fake_llm
    org = await make_org()
    headers = org["headers"]["ana"]

    broken = valid_plan()
    broken["definition"]["requirements"][0]["document_type"] = "no_existe"
    queue += [broken, valid_plan()]
    repaired = await client.post("/api/agent/plan", json=MESSAGES, headers=headers)
    assert repaired.status_code == 200
    assert len(calls) == 2
    assert "no_existe" in calls[1][1][-1]["content"]

    calls.clear()
    queue += [broken, broken, broken]
    failed = await client.post("/api/agent/plan", json=MESSAGES, headers=headers)
    assert (failed.status_code, failed.json()["error"]["code"]) == (422, "agent.plan_failed")
    assert failed.json()["error"]["errors"]
    assert len(calls) == 3


async def test_plan_rejects_existing_document_type_key(client, fake_llm):
    queue, _ = fake_llm
    org = await make_org()
    clash = valid_plan()
    clash["new_document_types"][0]["key"] = "ine"
    clash["definition"]["requirements"][-1]["document_type"] = "ine"
    queue += [clash, clash, clash]
    response = await client.post("/api/agent/plan", json=MESSAGES, headers=org["headers"]["ana"])
    assert response.status_code == 422
    assert any("ya existe" in e for e in response.json()["error"]["errors"])


async def test_apply_creates_draft_once_and_only_for_its_entity(client, fake_llm):
    queue, _ = fake_llm
    org, other = await make_org(), await make_org()
    headers = org["headers"]["ana"]
    plan_id = (await make_plan(client, headers, queue))["plan_id"]

    foreign = await client.post(f"/api/agent/plan/{plan_id}/apply", headers=other["headers"]["ana"])
    assert (foreign.status_code, foreign.json()["error"]["code"]) == (404, "agent.plan_not_found")

    applied = await client.post(f"/api/agent/plan/{plan_id}/apply", headers=headers)
    assert applied.status_code == 200, applied.text
    result = applied.json()
    assert result["created_document_types"] == ["carta_recomendacion"]
    assert "ine" in result["reused_document_types"]

    types = (await client.get("/api/document-types", headers=headers)).json()
    assert "carta_recomendacion" in {t["key"] for t in types}
    version = (await client.get(f"/api/case-type-versions/{result['version_id']}", headers=headers)).json()
    assert version["status"] == "draft"

    again = await client.post(f"/api/agent/plan/{plan_id}/apply", headers=headers)
    assert (again.status_code, again.json()["error"]["code"]) == (404, "agent.plan_not_found")


async def test_apply_failure_keeps_plan_for_retry(client, fake_llm):
    queue, _ = fake_llm
    org = await make_org()
    headers = org["headers"]["ana"]
    plan_id = (await make_plan(client, headers, queue))["plan_id"]
    # The key gets taken between review and apply.
    taken = await client.post(
        "/api/case-types",
        json={
            "key": "ingreso_demo",
            "folio_prefix": "XXX",
            "definition": json.loads((EXAMPLES / "ingreso_colaborador.json").read_text()),
        },
        headers=headers,
    )
    assert taken.status_code == 201

    failed = await client.post(f"/api/agent/plan/{plan_id}/apply", headers=headers)
    assert (failed.status_code, failed.json()["error"]["code"]) == (409, "case_type.key_taken")
    retry = await client.post(f"/api/agent/plan/{plan_id}/apply", headers=headers)
    assert retry.json()["error"]["code"] == "case_type.key_taken"  # plan was re-stored, not lost


async def test_agent_unavailable_without_key(client, monkeypatch):
    org = await make_org()
    monkeypatch.setattr(llm.config, "OPENAI_API_KEY", None)
    response = await client.post("/api/agent/interview", json=MESSAGES, headers=org["headers"]["ana"])
    assert (response.status_code, response.json()["error"]["code"]) == (503, "agent.unavailable")
