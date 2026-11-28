import pytest
from sqlalchemy import text

from app import config
from app.database import SessionLocal
from tests.casework_helpers import make_org, open_provider

pytestmark = pytest.mark.asyncio(loop_scope="session")

PDF = b"%PDF-1.4\n1 0 obj<<>>endobj\n%%EOF"


@pytest.fixture(autouse=True)
def upload_dir(tmp_path, monkeypatch):
    monkeypatch.setattr(config, "UPLOAD_DIR", tmp_path)


async def shared_case(client):
    """A supplier case whose legal representative (María) received a link."""
    org = await make_org()
    ana = org["headers"]["ana"]
    case = (await open_provider(client, org)).json()
    maria = next(p for p in case["parties"] if p["role"] == "representante_legal")
    response = await client.post(
        f"/api/cases/{case['id']}/invitations",
        json={"party_id": maria["party_id"], "participant_id": maria["contacts"][0]["id"]},
        headers=ana,
    )
    assert response.status_code == 201, response.text
    return org, case, maria, response.json()


def upload(client, token, requirement="ine_representante", content=PDF, name="ine.pdf"):
    return client.post(
        f"/api/portal/{token}/documents/{requirement}",
        files={"file": (name, content, "application/octet-stream")},
    )


async def test_link_lets_a_contact_deliver_documents_without_an_account(client):
    org, case, _, invitation = await shared_case(client)
    token = invitation["token"]
    assert invitation["path"] == f"/p/{token}"
    assert invitation["steps"] == ["Identificación del representante"]
    ana = org["headers"]["ana"]

    view = (await client.get(f"/api/portal/{token}")).json()
    assert view["participant"] == "María López Chávez"
    assert [t["key"] for t in view["tasks"]] == ["identificacion"]
    ine = view["tasks"][0]["documents"][0]
    assert (ine["key"], ine["status"], ine["can_upload"]) == ("ine_representante", "pending", True)

    assert (await upload(client, token, content=b"not a document")).status_code == 415
    response = await upload(client, token)
    assert response.status_code == 201
    assert response.json() == {"requirement": "ine_representante", "status": "in_review"}

    detail = (await client.get(f"/api/cases/{case['id']}", headers=ana)).json()
    assert next(d for d in detail["documents"] if d["key"] == "ine_representante")["status"] == "in_review"
    served = await client.get(f"/api/cases/{case['id']}/documents/ine_representante/file", headers=ana)
    assert (served.status_code, served.content) == (200, PDF)
    assert (await client.get(f"/api/portal/{token}/documents/ine_representante/file")).content == PDF

    # Delivered documents are frozen until the analyst asks for another file.
    again = await upload(client, token)
    assert (again.status_code, again.json()["error"]["code"]) == (409, "portal.document_locked")
    reject = await client.post(
        f"/api/cases/{case['id']}/documents/ine_representante/reject",
        json={"note": "La imagen está borrosa"},
        headers=ana,
    )
    assert reject.status_code == 200
    ine = (await client.get(f"/api/portal/{token}")).json()["tasks"][0]["documents"][0]
    assert (ine["status"], ine["note"], ine["can_upload"]) == ("rejected", "La imagen está borrosa", True)
    assert (await upload(client, token)).status_code == 201

    events = (await client.get(f"/api/cases/{case['id']}/events", headers=ana)).json()
    actors = {(e["event_type"], e["actor_type"]) for e in events}
    assert ("document.uploaded", "participant") in actors and ("portal.invited", "user") in actors


async def test_link_only_reaches_its_own_tasks_and_can_be_revoked(client):
    org, case, maria, invitation = await shared_case(client)
    token = invitation["token"]
    ana = org["headers"]["ana"]

    # csf_proveedor belongs to the supplier's steps, not to María's.
    other = await upload(client, token, requirement="csf_proveedor")
    assert (other.status_code, other.json()["error"]["code"]) == (404, "portal.document_not_found")
    missing = await client.get(f"/api/portal/{token}/documents/csf_proveedor/file")
    assert missing.status_code == 404

    unknown = await client.get("/api/portal/" + "x" * 43)
    assert (unknown.status_code, unknown.json()["error"]["code"]) == (404, "portal.invalid_link")

    listed = (await client.get(f"/api/cases/{case['id']}/invitations", headers=ana)).json()
    assert [(i["full_name"], i["revoked"]) for i in listed] == [("María López Chávez", False)]
    # Staff of another entity cannot see or revoke them.
    foreign = (await make_org())["headers"]["ana"]
    assert (await client.get(f"/api/cases/{case['id']}/invitations", headers=foreign)).status_code == 404

    revoked = await client.delete(
        f"/api/cases/{case['id']}/invitations/{maria['contacts'][0]['id']}", headers=ana
    )
    assert revoked.status_code == 204
    assert (await client.get(f"/api/portal/{token}")).json()["error"]["code"] == "portal.invalid_link"


async def test_new_link_replaces_the_old_one_and_new_contacts_can_be_invited(client):
    org, case, maria, first = await shared_case(client)
    ana = org["headers"]["ana"]
    second = await client.post(
        f"/api/cases/{case['id']}/invitations",
        json={"party_id": maria["party_id"], "participant_id": maria["contacts"][0]["id"]},
        headers=ana,
    )
    assert (await client.get(f"/api/portal/{first['token']}")).status_code == 404
    assert (await client.get(f"/api/portal/{second.json()['token']}")).status_code == 200

    new = await client.post(
        f"/api/cases/{case['id']}/invitations",
        json={"party_id": maria["party_id"], "contact": {"full_name": "Pedro Gómez", "phone": "+526141111111"}},
        headers=ana,
    )
    assert new.status_code == 201
    # The steps moved to the newest contact: the earlier link has nothing left to do.
    assert (await client.get(f"/api/portal/{second.json()['token']}")).json()["tasks"] == []
    assert (await client.get(f"/api/portal/{new.json()['token']}")).json()["tasks"][0]["key"] == "identificacion"

    supplier = await client.post(
        f"/api/cases/{case['id']}/invitations",
        json={"party_id": str(org["parties"]["empresa"]), "contact": {"full_name": "Ana Ruiz", "email": "ana@x.mx"}},
        headers=ana,
    )
    assert supplier.status_code == 201  # the supplier has steps too (datos_generales, documentos, ...)


async def test_participant_decides_an_approval_step(client):
    org, case, maria, invitation = await shared_case(client)
    token = invitation["token"]
    participant = maria["contacts"][0]["id"]
    async with SessionLocal() as db:
        await db.execute(
            text(
                "UPDATE case_steps SET assignee_type = 'participant', assignee_participant_id = :p, "
                "assignee_role = NULL, status = 'ready' WHERE case_id = :c AND step_key = 'autorizacion'"
            ),
            {"p": participant, "c": case["id"]},
        )
        await db.commit()

    task = next(t for t in (await client.get(f"/api/portal/{token}")).json()["tasks"] if t["key"] == "autorizacion")
    assert task["mode"] == "decision" and "approve" in task["options"]

    url = f"/api/portal/{token}/steps/autorizacion/decision"
    no_note = await client.post(url, json={"decision": "request_changes"})
    assert no_note.json()["error"]["code"] == "case.note_required"
    blocked = await client.post(url, json={"decision": "approve"})
    assert (blocked.status_code, blocked.json()["error"]["code"]) == (409, "case.step_blocked")

    async with SessionLocal() as db:
        await db.execute(
            text("UPDATE case_documents SET status = 'valid' WHERE case_id = :c"), {"c": case["id"]}
        )
        await db.commit()
    approved = await client.post(url, json={"decision": "approve"})
    assert (approved.status_code, approved.json()["status"]) == (200, "completed")
    again = await client.post(url, json={"decision": "approve"})
    assert again.json()["error"]["code"] == "case.step_not_actionable"
    events = (await client.get(f"/api/cases/{case['id']}/events", headers=org["headers"]["ana"])).json()
    assert ("step.approved", "participant") in {(e["event_type"], e["actor_type"]) for e in events}
