// Full shape of a case-type definition (backend/contracts/definition.schema.json). The narrow `Definition`
// in cases.ts is what the console needs; the designer edits every member, so it has its own superset.
// Drafts may be invalid, so every optional member really is optional and values may be partial.
import type { FieldSpec, PartyRole, StepKind } from "./cases";

export const STEP_KINDS: StepKind[] = [
  "document_upload",
  "photo_capture",
  "form",
  "e_signature",
  "approval",
  "external_action",
  "checklist",
];

export const CATEGORIES = [
  "financiero",
  "proveedores_cumplimiento",
  "gobierno_regulatorio",
  "recursos_humanos",
  "inmobiliario_legal",
  "seguros",
  "educacion",
  "otro",
] as const;
export type Category = (typeof CATEGORIES)[number];

export const FIELD_TYPES = [
  "text", "number", "integer", "money", "date", "boolean", "enum", "rfc", "curp", "clabe", "email", "phone",
] as const;

export type Requirement = {
  key: string;
  label: string;
  document_type: string;
  about_role?: string;
  required?: boolean;
  max_age_days?: number;
  when?: Record<string, unknown>;
};

export type FlowField = FieldSpec & { on_conflict?: "block" | "flag" };

export type Assignee =
  | { type: "manager" }
  | { type: "role"; role: string }
  | { type: "party_role"; role: string };

export type FlowStep = {
  key: string;
  name: string;
  description?: string;
  kind: StepKind;
  stage?: string;
  depends_on?: string[];
  assignee?: Assignee;
  review?: { required?: boolean; role?: string };
  due_in_days?: number;
  when?: Record<string, unknown>;
  config: Record<string, unknown>;
};

export type FlowStage = { key: string; name: string };

export type FlowDefinition = {
  schema_version: "1.0";
  name: string;
  category: string;
  description?: string;
  sla_days?: number;
  party_roles: PartyRole[];
  requirements: Requirement[];
  fields: FlowField[];
  stages: FlowStage[];
  steps: FlowStep[];
};

const asArray = <T>(value: unknown): T[] => (Array.isArray(value) ? (value as T[]) : []);

/** Brings whatever the server stored (possibly an invalid draft) to a shape the designer can render. */
export function normalizeDefinition(raw: unknown): FlowDefinition {
  const source = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const steps = asArray<Partial<FlowStep>>(source.steps)
    .filter((step) => step && typeof step === "object")
    .map((step) => ({
      ...step,
      key: String(step.key ?? ""),
      name: String(step.name ?? ""),
      kind: (step.kind ?? "checklist") as StepKind,
      config: step.config && typeof step.config === "object" ? step.config : {},
    })) as FlowStep[];
  return {
    ...(source as object),
    schema_version: "1.0",
    name: typeof source.name === "string" ? source.name : "",
    category: typeof source.category === "string" ? source.category : "otro",
    party_roles: asArray<PartyRole>(source.party_roles),
    requirements: asArray<Requirement>(source.requirements),
    fields: asArray<FlowField>(source.fields),
    stages: asArray<FlowStage>(source.stages),
    steps,
  } as FlowDefinition;
}

/** Keys of the requirements a step fulfills or produces. */
export function stepRequirementKeys(step: FlowStep): string[] {
  const config = step.config;
  const fulfills = asArray<string>(config.fulfills);
  const produces = typeof config.produces === "string" ? [config.produces] : [];
  return [...fulfills, ...produces];
}

/** Steps that fulfill or produce a requirement. */
export function stepsFulfilling(definition: FlowDefinition, requirementKey: string): FlowStep[] {
  return definition.steps.filter((step) => stepRequirementKeys(step).includes(requirementKey));
}

/** Steps whose form captures a field. */
export function stepsCapturing(definition: FlowDefinition, fieldKey: string): FlowStep[] {
  return definition.steps.filter((step) => asArray<string>(step.config.captures).includes(fieldKey));
}

/** Steps grouped by stage in array order. `""` collects steps without a (known) stage. */
export function stepsByStage(definition: FlowDefinition): Map<string, FlowStep[]> {
  const known = new Set(definition.stages.map((stage) => stage.key));
  const groups = new Map<string, FlowStep[]>();
  groups.set("", []);
  for (const stage of definition.stages) groups.set(stage.key, []);
  for (const step of definition.steps) {
    const key = step.stage && known.has(step.stage) ? step.stage : "";
    groups.get(key)?.push(step);
  }
  return groups;
}
