import { describe, expect, it } from "vitest";
import { designerReducer, slugKey } from "./designerReducer";
import { normalizeDefinition, type FlowDefinition } from "./definition";

function base(): FlowDefinition {
  return normalizeDefinition({
    name: "Flujo",
    category: "otro",
    party_roles: [{ role: "titular", label: "Titular", kinds: ["individual"], primary: true }],
    requirements: [{ key: "ine", label: "INE", document_type: "ine" }],
    fields: [{ key: "puesto", label: "Puesto", type: "text" }],
    stages: [{ key: "a", name: "A" }, { key: "b", name: "B" }],
    steps: [
      { key: "uno", name: "Uno", kind: "document_upload", stage: "a", config: { fulfills: ["ine"] } },
      { key: "dos", name: "Dos", kind: "form", stage: "a", depends_on: ["uno"], config: { captures: ["puesto"] } },
      { key: "tres", name: "Tres", kind: "checklist", stage: "b", depends_on: ["uno", "dos"], config: { items: ["x"] } },
    ],
  });
}

describe("slugKey", () => {
  it("normalizes accents, spaces and leading digits", () => {
    expect(slugKey("Constancia de situación fiscal", [])).toBe("constancia_de_situacion_fiscal");
    expect(slugKey("3 pasos", [])).toBe("k_3_pasos");
    expect(slugKey("¡¡", [])).toBe("elemento");
    expect(slugKey("x", [])).toMatch(/^[a-z][a-z0-9_]{1,62}$/);
  });

  it("suffixes on collision", () => {
    expect(slugKey("Paso", ["paso"])).toBe("paso_2");
    expect(slugKey("Paso", ["paso", "paso_2"])).toBe("paso_3");
  });
});

describe("designerReducer", () => {
  it("adds a step at an index inside a stage", () => {
    const next = designerReducer(base(), { type: "addStep", kind: "form", name: "Nuevo", stage: "a", index: 1 });
    expect(next.steps.map((s) => s.key)).toEqual(["uno", "nuevo", "dos", "tres"]);
    expect(next.steps[1]).toMatchObject({ stage: "a", kind: "form", config: { captures: [] } });
  });

  it("moves a step across stages and clears the stage for the implicit column", () => {
    const moved = designerReducer(base(), { type: "moveStep", key: "uno", toStage: "b", toIndex: 0 });
    expect(moved.steps.map((s) => [s.key, s.stage])).toEqual([["dos", "a"], ["uno", "b"], ["tres", "b"]]);
    const loose = designerReducer(moved, { type: "moveStep", key: "tres", toIndex: 0 });
    expect(loose.steps.find((s) => s.key === "tres")?.stage).toBeUndefined();
  });

  it("removes a step and its references", () => {
    const next = designerReducer(base(), { type: "removeStep", key: "uno" });
    expect(next.steps.map((s) => s.key)).toEqual(["dos", "tres"]);
    expect(next.steps[0].depends_on).toEqual([]);
    expect(next.steps[1].depends_on).toEqual(["dos"]);
  });

  it("removes several steps at once and cleans dependencies on all of them", () => {
    const next = designerReducer(base(), { type: "removeSteps", keys: ["uno", "dos"] });
    expect(next.steps.map((s) => s.key)).toEqual(["tres"]);
    expect(next.steps[0].depends_on).toEqual([]);
  });

  it("removes a requirement from fulfills and sources", () => {
    const withSource = designerReducer(base(), {
      type: "updateField", key: "puesto", patch: { sources: [{ requirement: "ine" }] },
    });
    const next = designerReducer(withSource, { type: "removeRequirement", key: "ine" });
    expect(next.requirements).toEqual([]);
    expect(next.steps[0].config.fulfills).toEqual([]);
    expect(next.fields[0].sources).toEqual([]);
  });

  it("removes a field from captures", () => {
    const next = designerReducer(base(), { type: "removeField", key: "puesto" });
    expect(next.steps[1].config.captures).toEqual([]);
  });

  it("removing a stage keeps its steps without a stage", () => {
    const next = designerReducer(base(), { type: "removeStage", key: "a" });
    expect(next.stages.map((s) => s.key)).toEqual(["b"]);
    expect(next.steps[0].stage).toBeUndefined();
  });

  it("adds stages with unique keys and reorders them", () => {
    const added = designerReducer(base(), { type: "addStage", name: "A" });
    expect(added.stages.map((s) => s.key)).toEqual(["a", "b", "a_1"]);
    const moved = designerReducer(added, { type: "moveStage", key: "a_1", toIndex: 0 });
    expect(moved.stages.map((s) => s.key)).toEqual(["a_1", "a", "b"]);
  });
});
