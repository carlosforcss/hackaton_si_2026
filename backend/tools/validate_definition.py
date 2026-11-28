"""Valida una definición de trámite: JSON Schema + reglas de referencias y de grafo.

Es el mismo validador que usa el agente en su loop:
  LLM propone JSON -> validate() -> si hay errores, se los regresa al LLM -> reintenta.

Uso: python tools/validate_definition.py examples/credito_pyme.json [catalog/document_types.json]
"""
import json
import sys
from pathlib import Path

from jsonschema import Draft202012Validator

ROOT = Path(__file__).resolve().parent.parent
SCHEMA = json.loads((ROOT / "contracts" / "definition.schema.json").read_text())
DEFAULT_CATALOG = ROOT / "catalog" / "document_types.json"


def validate(defn: dict, catalog: list[dict] | None = None) -> list[str]:
    errors = [
        f"{'/'.join(map(str, e.absolute_path)) or '(raíz)'}: {e.message}"
        for e in Draft202012Validator(SCHEMA).iter_errors(defn)
    ]
    if errors:
        return errors  # sin estructura válida no tiene caso revisar referencias

    if catalog is None:
        catalog = json.loads(DEFAULT_CATALOG.read_text())
    doc_types = {d["key"]: d for d in catalog}

    steps = defn["steps"]
    step_keys = [s["key"] for s in steps]
    steps_by_key = {s["key"]: s for s in steps}
    stages = {s["key"] for s in defn.get("stages", [])}
    roles = {r["role"]: r for r in defn["party_roles"]}
    reqs = defn.get("requirements", [])
    req_keys = [r["key"] for r in reqs]
    fields = defn.get("fields", [])
    field_keys = [f["key"] for f in fields]

    def dupes(name: str, keys: list[str]) -> None:
        d = sorted({k for k in keys if keys.count(k) > 1})
        if d:
            errors.append(f"{name}: claves duplicadas {d}")

    dupes("steps", step_keys)
    dupes("requirements", req_keys)
    dupes("fields", field_keys)
    if sum(1 for r in roles.values() if r.get("primary")) != 1:
        errors.append("party_roles: debe haber exactamente un rol primary (el titular)")

    # Requisitos ↔ catálogo y roles
    for r in reqs:
        where = f"requirements/{r['key']}"
        dt = doc_types.get(r["document_type"])
        if not dt:
            errors.append(f"{where}: document_type '{r['document_type']}' no existe en el catálogo")
            continue
        role = r.get("about_role")
        if role and role not in roles:
            errors.append(f"{where}: about_role '{role}' no está en party_roles")
        elif role and not set(roles[role]["kinds"]) & set(dt.get("applies_to", [])):
            errors.append(f"{where}: '{dt['key']}' aplica a {dt['applies_to']} y el rol '{role}' es {roles[role]['kinds']}")
        if dt.get("ownership") == "party" and not role:
            errors.append(f"{where}: '{dt['key']}' es un documento de la parte; indica about_role")

    # Campos → fuentes
    for f in fields:
        for src in f.get("sources", []):
            if "requirement" in src and src["requirement"] not in req_keys:
                errors.append(f"fields/{f['key']}: source requirement '{src['requirement']}' no existe")

    # Pasos → referencias
    producers: dict[str, list[str]] = {k: [] for k in req_keys}
    for s in steps:
        where = f"steps/{s['key']}"
        cfg = s.get("config", {})
        for d in s.get("depends_on", []):
            if d not in steps_by_key:
                errors.append(f"{where}: depends_on '{d}' no existe")
            if d == s["key"]:
                errors.append(f"{where}: no puede depender de sí mismo")
        if "stage" in s and s["stage"] not in stages:
            errors.append(f"{where}: stage '{s['stage']}' no está en stages")
        a = s.get("assignee", {})
        if a.get("type") == "party_role" and a["role"] not in roles:
            errors.append(f"{where}: assignee.role '{a['role']}' no está en party_roles")

        for req in cfg.get("fulfills", []) + ([cfg["produces"]] if "produces" in cfg else []):
            if req not in producers:
                errors.append(f"{where}: requisito '{req}' no existe")
            else:
                producers[req].append(s["key"])
        src = cfg.get("document_from", "")
        if src.startswith("doc:") and src[4:] not in req_keys:
            errors.append(f"{where}: document_from '{src}' no existe")
        for signer in cfg.get("signers", []):
            if signer not in roles:
                errors.append(f"{where}: signer '{signer}' no está en party_roles")
        for fk in cfg.get("captures", []) + ([cfg["reference_field"]] if "reference_field" in cfg else []):
            if fk not in field_keys:
                errors.append(f"{where}: campo '{fk}' no está en fields")
        show = cfg.get("show", {})
        for d in show.get("documents", []):
            if d not in req_keys:
                errors.append(f"{where}: show.documents '{d}' no existe")
        for st in show.get("steps", []):
            if st not in steps_by_key:
                errors.append(f"{where}: show.steps '{st}' no existe")
        if isinstance(show.get("fields"), list):
            for fk in show["fields"]:
                if fk not in field_keys:
                    errors.append(f"{where}: show.fields '{fk}' no existe")

    for r in reqs:
        if r.get("required", True) and not producers.get(r["key"]):
            errors.append(f"requirements/{r['key']}: ningún paso lo cumple (fulfills/produces)")

    # Ciclos (DFS)
    state: dict[str, int] = {}

    def visit(k: str, path: list[str]) -> None:
        if state.get(k) == 1:
            errors.append(f"steps: ciclo {' -> '.join(path + [k])}")
            return
        if state.get(k) == 2 or k not in steps_by_key:
            return
        state[k] = 1
        for d in steps_by_key[k].get("depends_on", []):
            visit(d, path + [k])
        state[k] = 2

    for k in steps_by_key:
        visit(k, [])
    if any(e.startswith("steps: ciclo") for e in errors):
        return errors

    # Una autorización debe depender (directa o indirectamente) de los pasos que
    # producen los documentos que muestra; si no, podría abrirse antes de que existan.
    def ancestors(k: str) -> set[str]:
        out: set[str] = set()
        stack = list(steps_by_key[k].get("depends_on", []))
        while stack:
            d = stack.pop()
            if d in out or d not in steps_by_key:
                continue
            out.add(d)
            stack.extend(steps_by_key[d].get("depends_on", []))
        return out

    for s in steps:
        if s["kind"] != "approval":
            continue
        anc = ancestors(s["key"])
        for d in s["config"]["show"].get("documents", []):
            if producers.get(d) and not set(producers[d]) & anc:
                errors.append(f"steps/{s['key']}: muestra '{d}' pero no depende de {producers[d]}")
    return errors


if __name__ == "__main__":
    catalog = json.loads(Path(sys.argv[2]).read_text()) if len(sys.argv) > 2 else None
    errs = validate(json.loads(Path(sys.argv[1]).read_text()), catalog)
    print("OK" if not errs else "\n".join(errs))
    sys.exit(1 if errs else 0)
