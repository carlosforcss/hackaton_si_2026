import { describe, expect, it } from "vitest";
import { diffCount, diffDefinitions } from "./definitionDiff";
import { normalizeDefinition } from "./definition";

const a = normalizeDefinition({
  name: "Flujo",
  requirements: [{ key: "ine", label: "INE", document_type: "ine" }, { key: "curp", label: "CURP", document_type: "curp" }],
  steps: [
    { key: "uno", name: "Uno", kind: "checklist", config: { items: ["x"] } },
    { key: "dos", name: "Dos", kind: "checklist", config: { items: ["y"] } },
  ],
});

describe("diffDefinitions", () => {
  it("is empty for equal definitions regardless of key order", () => {
    const same = normalizeDefinition(JSON.parse(JSON.stringify(a)));
    same.steps[0] = { config: { items: ["x"] }, kind: "checklist", name: "Uno", key: "uno" };
    expect(diffCount(diffDefinitions(a, same))).toBe(0);
  });

  it("reports added, removed and modified by key", () => {
    const b = normalizeDefinition(JSON.parse(JSON.stringify(a)));
    b.steps[0].name = "Uno bis";
    b.steps.pop();
    b.steps.push({ key: "tres", name: "Tres", kind: "checklist", config: { items: ["z"] } });
    b.requirements.shift();
    const diff = diffDefinitions(a, b);
    expect(diff.steps.added.map((s) => s.key)).toEqual(["tres"]);
    expect(diff.steps.removed.map((s) => s.key)).toEqual(["dos"]);
    expect(diff.steps.modified.map((m) => m.key)).toEqual(["uno"]);
    expect(diff.requirements.removed.map((r) => r.key)).toEqual(["ine"]);
    expect(diffCount(diff)).toBe(4);
  });
});
