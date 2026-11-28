// Offline simulator behind "Probar": builds a CaseDetail-shaped object from a definition and lets the
// designer complete steps to watch dependents unblock. Nothing persists and nothing calls the API.
import type { CaseDetail, CaseDocument, CaseStep } from "./cases";
import { stepRequirementKeys, type FlowDefinition, type FlowStep } from "./definition";

type StepConfig = CaseStep["config"];

function dependencies(step: FlowStep): string[] {
  return Array.isArray(step.depends_on) ? step.depends_on : [];
}

function toCaseStep(step: FlowStep, definition: FlowDefinition): CaseStep {
  const roleLabel = (role: string | undefined) => definition.party_roles.find((entry) => entry.role === role)?.label ?? role ?? null;
  const assignee = step.assignee ?? { type: "manager" as const };
  return {
    id: `sim-${step.key}`,
    key: step.key,
    name: step.name,
    description: step.description ?? null,
    kind: step.kind,
    stage: step.stage ?? null,
    status: "blocked",
    requires_review: step.review?.required === true,
    reviewer_role: step.review?.role ?? null,
    assignee: {
      type: assignee.type,
      role: "role" in assignee ? assignee.role : null,
      name: assignee.type === "party_role" ? roleLabel(assignee.role) : null,
    },
    // The simulator only reads these members; the full config stays in the definition.
    config: step.config as StepConfig,
    due_at: null,
    can_act: true,
    latest_submission: null,
    blockers: [],
  };
}

/** Statuses derive from the graph: no `depends_on` or all completed → ready, else blocked. */
function settle(steps: CaseStep[], definition: FlowDefinition): CaseStep[] {
  const deps = new Map(definition.steps.map((step) => [step.key, dependencies(step)]));
  const completed = new Set(steps.filter((step) => step.status === "completed").map((step) => step.key));
  return steps.map((step) => {
    if (step.status === "completed") return step;
    const ready = (deps.get(step.key) ?? []).every((dep) => completed.has(dep));
    return { ...step, status: ready ? "ready" : "blocked" };
  });
}

function progressOf(steps: CaseStep[]): number {
  if (!steps.length) return 0;
  return Math.round((steps.filter((step) => step.status === "completed").length / steps.length) * 100);
}

export function simulateCase(definition: FlowDefinition): CaseDetail {
  const steps = settle(definition.steps.map((step) => toCaseStep(step, definition)), definition);
  const documents: CaseDocument[] = definition.requirements.map((requirement) => ({
    key: requirement.key,
    label: requirement.label,
    status: "pending",
    required: requirement.required !== false,
    party_name: definition.party_roles.find((role) => role.role === requirement.about_role)?.label ?? null,
    issued_at: null,
    expires_at: null,
    max_age_days: requirement.max_age_days ?? null,
    has_expiry: false,
    reused_folio: null,
    evidence_id: null,
    filename: null,
    sha256: null,
    capture_meta: null,
    fulfilled_by: definition.steps.filter((step) => stepRequirementKeys(step).includes(requirement.key)).map((step) => step.key),
  }));
  return {
    id: "simulation",
    folio: "SIM-0000-000000",
    title: definition.name,
    status: steps.length && steps.every((step) => step.status === "completed") ? "completed" : "open",
    progress: progressOf(steps),
    current_stage: definition.stages[0]?.key ?? null,
    due_at: null,
    case_type: { key: "simulation", name: definition.name },
    manager: null,
    parties: definition.party_roles.map((role) => ({
      party_id: `sim-${role.role}`,
      role: role.role,
      role_label: role.label,
      is_primary: role.primary === true,
      legal_name: role.label,
      tax_id: null,
      contacts: [],
    })),
    stages: definition.stages,
    steps,
    documents,
    fields: [],
  };
}

/** Marks a ready step completed, unblocks its dependents and marks the documents it fulfills as valid. */
export function completeStep(state: CaseDetail, definition: FlowDefinition, key: string): CaseDetail {
  const target = state.steps.find((step) => step.key === key);
  if (!target || target.status !== "ready") return state;
  const source = definition.steps.find((step) => step.key === key);
  const fulfilled = new Set(source ? stepRequirementKeys(source) : []);
  const marked = state.steps.map((step) => (step.key === key ? { ...step, status: "completed" as const } : step));
  const steps = settle(marked, definition);
  const documents = state.documents.map((document) =>
    fulfilled.has(document.key) ? { ...document, status: "valid" as const } : document,
  );
  return {
    ...state,
    steps,
    documents,
    progress: progressOf(steps),
    status: steps.every((step) => step.status === "completed") ? "completed" : "open",
  };
}
