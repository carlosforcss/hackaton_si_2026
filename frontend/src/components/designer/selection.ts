export type RailTab = "steps" | "documents" | "fields" | "roles";

/** What the inspector edits; `null` edits the flow itself. */
export type Selection = { type: "step" | "requirement" | "field" | "role"; key: string } | null;

/** Group key of steps that have no (known) stage. */
export const NO_STAGE = "";

/** Id of a step card in the DOM (focus targets, connector geometry). */
export const stepElementId = (key: string) => `designer-step-${key}`;
