import { describe, expect, it } from "vitest";
import { completeStep, simulateCase } from "./simulateCase";
import { normalizeDefinition } from "./definition";

const definition = normalizeDefinition({
  name: "Flujo",
  party_roles: [{ role: "titular", label: "Titular", kinds: ["individual"], primary: true }],
  requirements: [{ key: "ine", label: "INE", document_type: "ine", about_role: "titular" }],
  steps: [
    { key: "uno", name: "Uno", kind: "document_upload", config: { fulfills: ["ine"] } },
    { key: "dos", name: "Dos", kind: "checklist", depends_on: ["uno"], config: { items: ["x"] } },
  ],
});

describe("simulateCase", () => {
  it("derives ready and blocked from depends_on", () => {
    const state = simulateCase(definition);
    expect(state.steps.map((s) => s.status)).toEqual(["ready", "blocked"]);
    expect(state.documents[0].status).toBe("pending");
  });

  it("completing a step unblocks dependents and validates fulfilled documents", () => {
    const first = completeStep(simulateCase(definition), definition, "uno");
    expect(first.steps.map((s) => s.status)).toEqual(["completed", "ready"]);
    expect(first.documents[0].status).toBe("valid");
    expect(first.progress).toBe(50);
    const done = completeStep(first, definition, "dos");
    expect(done.status).toBe("completed");
  });

  it("ignores steps that are not ready", () => {
    const state = simulateCase(definition);
    expect(completeStep(state, definition, "dos")).toBe(state);
  });
});
