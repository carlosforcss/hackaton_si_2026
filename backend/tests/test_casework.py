import json
from datetime import date, timedelta
from pathlib import Path

import pytest
from sqlalchemy import text

from app.database import SessionLocal
from tests.casework_helpers import (
    case_type_id,
    contact_actor,
    make_org,
    open_provider,
    upload,
    walk_credit,
)
from tests.conftest import api_headers, create_user

pytestmark = pytest.mark.asyncio(loop_scope="session")

EXAMPLES = Path(__file__).resolve().parents[1] / "examples"


def step(detail: dict, key: str) -> dict:
    return next(s for s in detail["steps"] if s["key"] == key)


def document(detail: dict, key: str) -> dict:
    return next(d for d in detail["documents"] if d["key"] == key)


async def detail(client, org, case_id, who="ana") -> dict:
    response = await client.get(f"/api/cases/{case_id}", headers=org["headers"][who])
    assert response.status_code == 200, response.text
    return response.json()


async def test_definition_is_validated_and_versions_publish(client):
    org = await make_org()
    admin, member = org["headers"]["ana"], org["headers"]["luis"]
    definition = json.loads((EXAMPLES / "alta_proveedor.json").read_text())

    broken = {**definition, "steps": definition["steps"][:1]}
    rejected = await client.post(
        "/api/case-types",
        json={"key": "nuevo", "folio_prefix": "NVO", "definition": broken},
        headers=admin,
    )
    assert rejected.status_code == 422
    assert rejected.json()["error"]["code"] == "definition.invalid"
    assert any("ningún paso" in e for e in rejected.json()["error"]["errors"])

    forbidden = await client.post(
        "/api/case-types",
        json={"key": "nuevo", "folio_prefix": "NVO", "definition": definition},
        headers=member,
    )
    assert forbidden.status_code == 403
    assert forbidden.json()["error"]["code"] == "auth.admin_required"

    created = await client.post(
        "/api/case-types",
        json={"key": "nuevo", "folio_prefix": "NVO", "definition": definition},
        headers=admin,
    )
    assert created.status_code == 201
    type_id = created.json()["id"]
    first = created.json()["version"]["id"]
    assert (await client.post(f"/api/case-type-versions/{first}/publish", headers=admin)).status_code == 200
    again = await client.post(f"/api/case-type-versions/{first}/publish", headers=admin)
    assert again.status_code == 409 and again.json()["error"]["code"] == "version.not_draft"

    second = (
        await client.post(
            f"/api/case-types/{type_id}/versions", json={"definition": definition}, headers=admin
        )
    ).json()["id"]
    await client.post(f"/api/case-type-versions/{second}/publish", headers=admin)
    listed = [t for t in (await client.get("/api/case-types", headers=admin)).json() if t["id"] == type_id][0]
    statuses = {v["version"]: v["status"] for v in listed["versions"]}
    assert statuses == {1: "archived", 2: "published"}
    assert listed["current_version"]["version"] == 2


async def test_open_case_validates_parties_and_attributes(client):
    org, other = await make_org(), await make_org()
    ana = org["headers"]["ana"]
    type_id = str(await case_type_id(org, "credito_pyme"))
    empresa, maria = str(org["parties"]["empresa"]), str(org["parties"]["maria"])
    base = {
        "case_type_id": type_id,
        "title": "Crédito",
        "parties": [
            {"party_id": empresa, "role": "acreditado", "is_primary": True},
            {"party_id": maria, "role": "representante_legal"},
        ],
        "attributes": {"monto": 1000},
    }

    wrong_kind = {**base, "parties": [
        {"party_id": maria, "role": "acreditado", "is_primary": True},
        {"party_id": maria, "role": "representante_legal"},
    ]}
    response = await client.post("/api/cases", json=wrong_kind, headers=ana)
    assert (response.status_code, response.json()["error"]["code"]) == (422, "case.invalid_parties")
    assert response.json()["error"]["reason"] == "kind_mismatch"

    no_rep = {**base, "parties": base["parties"][:1]}
    response = await client.post("/api/cases", json=no_rep, headers=ana)
    assert response.json()["error"]["reason"] == "missing_role"

    response = await client.post("/api/cases", json={**base, "attributes": {"monto": "mucho"}}, headers=ana)
    assert (response.status_code, response.json()["error"]["code"]) == (422, "case.invalid_field_value")
    response = await client.post("/api/cases", json={**base, "attributes": {"inventado": 1}}, headers=ana)
    assert response.json()["error"]["code"] == "case.unknown_field"

    foreign = await client.post("/api/cases", json=base, headers=other["headers"]["ana"])
    assert (foreign.status_code, foreign.json()["error"]["code"]) == (404, "case_type.not_found")

    ok = await client.post("/api/cases", json=base, headers=ana)
    assert ok.status_code == 201
    body = ok.json()
    assert body["folio"].startswith("CPY-") and body["status"] == "open"
    assert body["manager"]["id"] == org["users"]["ana"]
    ready = {s["key"] for s in body["steps"] if s["status"] == "ready"}
    assert {"acta_y_poderes", "identificacion", "constancia_fiscal", "estados_financieros", "foto_domicilio"} == ready


async def test_cases_are_isolated_between_entities(client):
    org, other = await make_org(), await make_org()
    case_id = await walk_credit(org)
    foreign = other["headers"]["ana"]
    response = await client.get(f"/api/cases/{case_id}", headers=foreign)
    assert (response.status_code, response.json()["error"]["code"]) == (404, "case.not_found")
    assert (await client.get(f"/api/cases/{case_id}/verify", headers=foreign)).status_code == 404
    assert (await client.get("/api/cases", headers=foreign)).json()["total"] == 0
    assert (await client.get("/api/inbox", headers=other["headers"]["sofia"])).json() == []


async def test_credit_conflict_blocks_committee_until_resolved(client):
    org = await make_org()
    case_id = await walk_credit(org)
    data = await detail(client, org, case_id)

    assert data["progress"] == 60 and data["current_stage"] == "analisis"
    dictamen = step(data, "dictamen_credito")
    assert dictamen["status"] == "ready"
    assert dictamen["blockers"] == [{"kind": "conflict", "ref": "razon_social"}]
    razon = next(f for f in data["fields"] if f["key"] == "razon_social")
    assert razon["conflict"] is True
    assert {c["document"] for c in razon["candidates"]} == {"acta_constitutiva", "csf_acreditado"}
    rfc = next(f for f in data["fields"] if f["key"] == "rfc")
    assert rfc["conflict"] is False and rfc["confirmed"] == "TNO150301AB1"

    sofia, diego = org["headers"]["sofia"], org["headers"]["diego"]
    url = f"/api/cases/{case_id}/steps/dictamen_credito/submissions"
    blocked = await client.post(url, json={"decision": "approve"}, headers=sofia)
    assert (blocked.status_code, blocked.json()["error"]["code"]) == (409, "case.step_blocked")
    assert blocked.json()["error"]["blockers"] == [{"kind": "conflict", "ref": "razon_social"}]

    # the analyst picks the acta's value
    acta_value = next(c for c in razon["candidates"] if c["document"] == "acta_constitutiva")
    confirm = await client.post(
        f"/api/cases/{case_id}/fields/razon_social/confirm",
        json={"value_id": acta_value["id"]},
        headers=org["headers"]["luis"],
    )
    assert confirm.status_code == 200
    assert confirm.json()["confirmed"] == "TORTILLERIA LA NORTENA SA DE CV"

    first = await client.post(url, json={"decision": "approve"}, headers=sofia)
    assert first.status_code == 201 and first.json() == {"status": "in_progress", "approvals": 1, "quorum": 2}
    repeat = await client.post(url, json={"decision": "approve"}, headers=sofia)
    assert repeat.json()["error"]["code"] == "case.already_decided"
    second = await client.post(url, json={"decision": "approve"}, headers=diego)
    assert second.json()["status"] == "completed"

    after = await detail(client, org, case_id)
    assert step(after, "dictamen_credito")["status"] == "completed"
    assert step(after, "firma_contrato")["status"] == "ready"
    assert after["progress"] == 70


async def test_documents_are_reused_across_cases(client):
    org = await make_org()
    await walk_credit(org)
    created = await open_provider(client, org)
    assert created.status_code == 201
    data = created.json()

    csf = document(data, "csf_proveedor")
    assert csf["status"] == "valid" and csf["reused_folio"].startswith("CPY-")
    assert document(data, "ine_representante")["status"] == "valid"
    assert document(data, "opinion_32d")["status"] == "pending"
    assert step(data, "identificacion")["status"] == "completed"
    assert step(data, "documentos_fiscales")["status"] == "ready"  # opinion 32-D still missing
    events = (await client.get(f"/api/cases/{data['id']}/events", headers=org["headers"]["ana"])).json()
    assert {"document.reused", "step.auto_completed"} <= {e["event_type"] for e in events}


async def test_conditions_skip_and_restore_steps(client):
    org = await make_org()
    created = await open_provider(client, org, specialized=False)
    data = created.json()
    assert step(data, "repse")["status"] == "skipped"
    assert document(data, "constancia_repse")["status"] == "waived"

    response = await client.post(
        f"/api/cases/{data['id']}/fields/servicio_especializado/confirm",
        json={"value": True},
        headers=org["headers"]["ana"],
    )
    assert response.status_code == 200
    data = await detail(client, org, data["id"])
    assert step(data, "repse")["status"] == "ready"
    assert document(data, "constancia_repse")["status"] == "pending"


async def test_validation_rules_and_permissions(client):
    org = await make_org()
    created = await open_provider(client, org, specialized=False)
    case_id = created.json()["id"]
    from uuid import UUID

    cid = UUID(case_id)
    proveedor = await contact_actor(org["parties"]["maria"])
    luis = org["headers"]["luis"]
    base = f"/api/cases/{case_id}/documents"

    not_yet = await client.post(f"{base}/opinion_32d/validate", json={}, headers=luis)
    assert (not_yet.status_code, not_yet.json()["error"]["code"]) == (409, "case.document_not_in_review")

    await upload(cid, "documentos_fiscales", "csf_proveedor", proveedor, {"rfc": "TNO150301AB1"})
    old = await client.post(
        f"{base}/csf_proveedor/validate",
        json={"issued_at": str(date.today() - timedelta(days=40))},
        headers=luis,
    )
    assert (old.status_code, old.json()["error"]["code"]) == (422, "case.document_too_old")
    missing = await client.post(f"{base}/csf_proveedor/validate", json={}, headers=luis)
    assert missing.json()["error"]["code"] == "case.issued_at_required"

    outsider = await create_user(entity_id=org["entity_id"], roles=["tesoreria"])
    denied = await client.post(
        f"{base}/csf_proveedor/validate",
        json={"issued_at": str(date.today())},
        headers=await api_headers(outsider["id"]),
    )
    assert (denied.status_code, denied.json()["error"]["code"]) == (403, "case.forbidden")

    # reject -> changes requested -> new upload -> validate closes only when all documents are valid
    rejected = await client.post(
        f"{base}/csf_proveedor/reject", json={"note": "Ilegible"}, headers=luis
    )
    assert rejected.status_code == 200
    data = await detail(client, org, case_id)
    assert document(data, "csf_proveedor")["status"] == "rejected"
    assert step(data, "documentos_fiscales")["status"] == "changes_requested"
    assert step(data, "documentos_fiscales")["latest_submission"]["review_note"] == "Ilegible"

    await upload(cid, "documentos_fiscales", "csf_proveedor", proveedor, name="csf_nueva.pdf")
    await upload(cid, "documentos_fiscales", "opinion_32d", proveedor, {"sentido_opinion": "positiva"})
    ok = await client.post(
        f"{base}/csf_proveedor/validate", json={"issued_at": str(date.today())}, headers=luis
    )
    assert ok.json()["closed_steps"] == []  # opinion 32-D still in review
    ok = await client.post(
        f"{base}/opinion_32d/validate", json={"issued_at": str(date.today())}, headers=luis
    )
    assert ok.json()["closed_steps"] == ["documentos_fiscales"]


async def test_step_submissions_for_forms_checklists_and_references(client):
    org = await make_org()
    case_id = await walk_credit(org)
    ana = org["headers"]["ana"]
    steps = f"/api/cases/{case_id}/steps"

    # unfinished approval cannot be completed by hand; blocked steps are not actionable
    assert (await client.post(f"{steps}/dictamen_credito/complete", headers=ana)).json()["error"]["code"] == "case.quorum_pending"
    not_ready = await client.post(f"{steps}/alta_core_bancario/submissions", json={"data": {"reference": "X1"}}, headers=ana)
    assert not_ready.json()["error"]["code"] == "case.step_not_actionable"

    # request changes needs a written reason, reject ends the case
    sofia = org["headers"]["sofia"]
    no_note = await client.post(f"{steps}/dictamen_credito/submissions", json={"decision": "request_changes"}, headers=sofia)
    assert no_note.json()["error"]["code"] == "case.note_required"
    rejected = await client.post(
        f"{steps}/dictamen_credito/submissions",
        json={"decision": "reject", "note": "Riesgo alto"},
        headers=sofia,
    )
    assert rejected.json() == {"status": "rejected"}
    assert (await detail(client, org, case_id))["status"] == "rejected"
    assert (await client.get("/api/inbox", headers=sofia)).json() == []

    # provider case: form -> checklist-style flow on a fresh case
    provider = (await open_provider(client, org)).json()
    pid = provider["id"]
    bad = await client.post(f"/api/cases/{pid}/steps/datos_generales/submissions", json={"data": {"monto": 1}}, headers=ana)
    assert bad.json()["error"]["code"] == "case.form_invalid"
    invalid = await client.post(f"/api/cases/{pid}/steps/datos_generales/submissions", json={"data": {"clabe": "123"}}, headers=ana)
    assert invalid.json()["error"]["code"] == "case.invalid_field_value"
    done = await client.post(
        f"/api/cases/{pid}/steps/datos_generales/submissions",
        json={"data": {"rfc": "tno150301ab1", "clabe": "012345678901234567", "correo_cobranza": "Pagos@Norte.com"}},
        headers=ana,
    )
    assert done.status_code == 201 and done.json() == {"status": "completed"}
    data = await detail(client, org, pid)
    assert data["attributes"]["rfc"] == "TNO150301AB1"
    assert data["attributes"]["correo_cobranza"] == "pagos@norte.com"
    assert step(data, "datos_generales")["status"] == "completed"


async def test_audit_chain_detects_tampering(client):
    org = await make_org()
    case_id = await walk_credit(org)
    ana = org["headers"]["ana"]
    verified = (await client.get(f"/api/cases/{case_id}/verify", headers=ana)).json()
    assert verified["ok"] is True and verified["broken_at"] is None and verified["events"] > 10

    async with SessionLocal() as db:
        await db.execute(text("ALTER TABLE case_events DISABLE TRIGGER case_events_no_update"))
        await db.execute(
            text("UPDATE case_events SET payload = jsonb_set(payload, '{requirement}', '\"x\"') "
                 "WHERE case_id = :c AND seq = 7"),
            {"c": case_id},
        )
        await db.execute(text("ALTER TABLE case_events ENABLE TRIGGER case_events_no_update"))
        await db.commit()
    broken = (await client.get(f"/api/cases/{case_id}/verify", headers=ana)).json()
    assert broken["ok"] is False and broken["broken_at"] == 7


async def test_list_filters_and_inbox(client):
    org = await make_org()
    case_id = await walk_credit(org)
    provider = (await open_provider(client, org)).json()
    ana = org["headers"]["ana"]

    async def listing(**params):
        response = await client.get("/api/cases", params=params, headers=ana)
        assert response.status_code == 200, response.text
        return {item["id"] for item in response.json()["items"]}

    assert await listing() == {str(case_id), provider["id"]}
    assert await listing(type="credito_pyme") == {str(case_id)}
    assert await listing(party="tno150301ab1", role="acreditado") == {str(case_id)}
    assert await listing(party="TNO150301AB1", role="proveedor") == {provider["id"]}
    assert await listing(**{"attr.monto.gte": 500000}) == {str(case_id)}
    assert await listing(**{"attr.monto.gte": 900000}) == set()
    assert await listing(**{"attr.destino": "capital_trabajo"}) == {str(case_id)}
    assert await listing(**{"attr.servicio_especializado": "true"}) == {provider["id"]}
    assert await listing(stage="analisis") == {str(case_id)}
    assert await listing(q="CPY-") == {str(case_id)}
    assert await listing(status="completed") == set()
    bad = await client.get("/api/cases", params={"attr.monto.gte": "abc"}, headers=ana)
    assert bad.status_code == 422

    # inbox: committee sees the decision, analyst the provider steps awaiting their role
    sofia_inbox = (await client.get("/api/inbox", headers=org["headers"]["sofia"])).json()
    assert [(i["step_key"], i["action"]) for i in sofia_inbox] == [("dictamen_credito", "execute")]
    luis_inbox = (await client.get("/api/inbox", headers=org["headers"]["luis"])).json()
    assert all(i["folio"] for i in luis_inbox)
    assert "dictamen_credito" not in {i["step_key"] for i in luis_inbox}


async def test_party_and_version_reads_are_entity_scoped(client):
    org, other = await make_org(), await make_org()
    case_id = await walk_credit(org)
    ana, foreign = org["headers"]["ana"], other["headers"]["ana"]
    party_id = str(org["parties"]["empresa"])

    own = await client.get(f"/api/parties/{party_id}", headers=ana)
    assert own.status_code == 200
    body = own.json()
    assert {c["id"] for c in body["cases"]} == {str(case_id)} and body["events"] and body["documents"]
    hidden = await client.get(f"/api/parties/{party_id}", headers=foreign)
    assert (hidden.status_code, hidden.json()["error"]["code"]) == (404, "party.not_found")

    listed = (await client.get("/api/parties", headers=ana)).json()
    assert next(p for p in listed if p["id"] == party_id)["open_cases"] == 1
    case = (await client.get("/api/cases", headers=ana)).json()["items"][0]
    assert case["next_step"]["key"] and case["next_step"]["assignee"]["type"]
    assert (await detail(client, org, case_id))["case_type"]["version"] == 1

    version_id = next(
        t for t in (await client.get("/api/case-types", headers=ana)).json() if t["key"] == "credito_pyme"
    )["current_version"]["id"]
    assert (await client.get(f"/api/case-type-versions/{version_id}", headers=ana)).status_code == 200
    hidden = await client.get(f"/api/case-type-versions/{version_id}", headers=foreign)
    assert (hidden.status_code, hidden.json()["error"]["code"]) == (404, "version.not_found")


async def test_drafts_templates_and_document_type_catalog(client):
    org = await make_org()
    admin = org["headers"]["ana"]
    definition = json.loads((EXAMPLES / "ingreso_colaborador.json").read_text())

    templates = (await client.get("/api/flow-templates", headers=org["headers"]["luis"])).json()
    assert {t["key"] for t in templates} >= {"ingreso_colaborador"}

    created = await client.post(
        "/api/case-types",
        json={"key": "otro_ingreso", "folio_prefix": "OTR", "definition": definition},
        headers=admin,
    )
    type_id, draft_id = created.json()["id"], created.json()["version"]["id"]
    again = await client.post(
        f"/api/case-types/{type_id}/versions", json={"definition": definition}, headers=admin
    )
    assert (again.status_code, again.json()["error"]["code"]) == (409, "version.draft_exists")

    invalid = {**definition, "steps": definition["steps"][:1]}
    saved = await client.put(
        f"/api/case-type-versions/{draft_id}", json={"definition": invalid}, headers=admin
    )
    assert saved.status_code == 200
    checked = await client.post("/api/definitions/validate", json={"definition": invalid}, headers=admin)
    assert checked.status_code == 200 and checked.json()["errors"]

    members = (await client.get("/api/users", headers=org["headers"]["luis"])).json()
    assert len(members) == 4 and "hashed_password" not in members[0]

    in_use = await client.delete("/api/document-types/ine", headers=admin)
    assert (in_use.status_code, in_use.json()["error"]["code"]) == (409, "document_type.in_use")
    spec = {"key": "carta", "name": "Carta", "applies_to": ["individual"], "ownership": "case"}
    assert (await client.post("/api/document-types", json=spec, headers=admin)).status_code == 201
    assert (await client.post("/api/document-types/carta/archive", headers=admin)).json()["archived_at"]
    assert (await client.delete("/api/document-types/carta", headers=admin)).status_code == 204


async def test_manager_authorizes_a_blocked_approval_on_the_spot(client):
    org = await make_org()
    created = await open_provider(client, org)
    case_id = created.json()["id"]
    url = f"/api/cases/{case_id}/steps/autorizacion/authorize"
    blocked = step(await detail(client, org, case_id), "autorizacion")
    assert blocked["status"] == "blocked" and blocked["can_override"] is True

    other = await client.post(url, json={}, headers=org["headers"]["luis"])
    assert (other.status_code, other.json()["error"]["code"]) == (403, "case.forbidden")
    assert step(await detail(client, org, case_id, "luis"), "autorizacion")["can_override"] is False

    done = await client.post(url, json={"note": "Demo"}, headers=org["headers"]["ana"])
    assert done.status_code == 200
    assert set(done.json()["waived_documents"]) >= {"csf_proveedor", "estado_cuenta"}
    after = await detail(client, org, case_id)
    assert step(after, "autorizacion")["status"] == "completed"
    assert document(after, "estado_cuenta")["status"] == "waived"
    events = (await client.get(f"/api/cases/{case_id}/events", headers=org["headers"]["ana"])).json()
    assert "step.authorized_by_manager" in {e["event_type"] for e in events}
    verify = (await client.get(f"/api/cases/{case_id}/verify", headers=org["headers"]["ana"])).json()
    assert verify["ok"] is True

    again = await client.post(url, json={}, headers=org["headers"]["ana"])
    assert again.json()["error"]["code"] == "case.step_not_actionable"
