import { describe, expect, it } from "vitest";
import { errorKeys, parseErrors } from "./definitionErrors";
import { normalizeDefinition } from "./definition";

const definition = normalizeDefinition({
  steps: [{ key: "uno", name: "Uno", kind: "form", config: {} }],
  requirements: [{ key: "ine", label: "INE", document_type: "ine" }],
});

describe("parseErrors", () => {
  it("parses semantic paths and keeps the Spanish validator text", () => {
    const [error] = parseErrors(["steps/uno: depends_on 'x' no existe"]);
    expect(error.elementRef).toEqual({ type: "step", key: "uno" });
    expect(error.message).toBe("depends_on 'x' no existe");
  });

  it("maps schema indices to element keys and translates English messages", () => {
    const parsed = parseErrors(
      [
        "steps/0/config: 'captures' is a required property",
        "requirements/0/key: 'Ine' does not match '^[a-z][a-z0-9_]{1,62}$'",
        "party_roles: [] should be non-empty",
        "(raíz): 'name' is a required property",
        "steps/0/kind: 'x' is not one of ['form']",
      ],
      definition,
    );
    expect(parsed.map((e) => e.elementRef)).toEqual([
      { type: "step", key: "uno" },
      { type: "requirement", key: "ine" },
      { type: "party_roles" },
      { type: "root" },
      { type: "step", key: "uno" },
    ]);
    expect(parsed[0].message).toMatch(/^Falta el campo/);
    expect(parsed[1].message).toBe("Use minúsculas, números y guion bajo (empieza con letra)");
    expect(parsed[2].message).toBe("Debe tener al menos un elemento");
    expect(parsed[4].message).toBe("Valor no permitido");
    expect(errorKeys(parsed, "step")).toEqual(new Set(["uno"]));
  });

  it("resolves `<key>/when` errors and falls back to the raw message", () => {
    const [when, raw] = parseErrors(["uno/when: operador no soportado", "algo raro sin ruta"], definition);
    expect(when.elementRef).toEqual({ type: "step", key: "uno" });
    expect(raw.path).toBe("(raíz)");
    expect(raw.message).toBe("algo raro sin ruta");
  });
});
