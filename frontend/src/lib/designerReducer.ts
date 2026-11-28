// Pure editing logic for the flow designer. Keys are generated once and never edited afterwards
// because other members reference them (depends_on, fulfills, captures, sources...).
import type { PartyRole, StepKind } from "./cases";
import type { FlowDefinition, FlowField, FlowStep, Requirement } from "./definition";

const KEY_PATTERN = /^[a-z][a-z0-9_]{1,62}$/;

/** `^[a-z][a-z0-9_]{1,62}$` from free text, suffixed `_2`, `_3`... on collision. */
export function slugKey(name: string, existing: Iterable<string>): string {
  let base = name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  if (!base) base = "elemento";
  if (!/^[a-z]/.test(base)) base = `k_${base}`;
  base = base.slice(0, 56).replace(/_+$/, "");
  if (base.length < 2) base = `${base}_1`;
  const taken = new Set(existing);
  if (!taken.has(base)) return base;
  for (let n = 2; ; n++) {
    const candidate = `${base}_${n}`;
    if (!taken.has(candidate)) return candidate;
  }
}

export const isValidKey = (key: string) => KEY_PATTERN.test(key);

export function defaultConfig(kind: StepKind): Record<string, unknown> {
  switch (kind) {
    case "document_upload":
      return { fulfills: [] };
    case "photo_capture":
      return { fulfills: [], min_photos: 1, camera_only: true };
    case "e_signature":
      return { method: "drawn", signers: [] };
    case "approval":
      return { show: { fields: true }, options: ["approve", "reject", "request_changes"], quorum: 1 };
    case "external_action":
      return { instructions: "" };
    case "form":
      return { captures: [] };
    case "checklist":
      return { items: [] };
  }
}

export type DesignerAction =
  | { type: "replaceDefinition"; definition: FlowDefinition }
  | { type: "setMeta"; meta: Partial<Pick<FlowDefinition, "name" | "category" | "description" | "sla_days">> }
  | { type: "addStage"; name: string }
  | { type: "renameStage"; key: string; name: string }
  | { type: "removeStage"; key: string }
  | { type: "moveStage"; key: string; toIndex: number }
  | { type: "addStep"; kind: StepKind; name: string; stage?: string; index?: number }
  | { type: "updateStep"; key: string; patch: Partial<Omit<FlowStep, "key">> }
  | { type: "removeStep"; key: string }
  | { type: "removeSteps"; keys: string[] }
  | { type: "moveStep"; key: string; toStage?: string; toIndex: number }
  | { type: "addRequirement"; requirement: Omit<Requirement, "key"> }
  | { type: "updateRequirement"; key: string; patch: Partial<Omit<Requirement, "key">> }
  | { type: "removeRequirement"; key: string }
  | { type: "addField"; field: Omit<FlowField, "key"> }
  | { type: "updateField"; key: string; patch: Partial<Omit<FlowField, "key">> }
  | { type: "removeField"; key: string }
  | { type: "setPartyRoles"; roles: PartyRole[] };

const strings = (value: unknown): string[] => (Array.isArray(value) ? (value as string[]) : []);

/** Removes `key` from the string arrays under `config[name]` and returns the new config (same object when untouched). */
function withoutFromConfig(config: Record<string, unknown>, names: string[], key: string): Record<string, unknown> {
  let next = config;
  for (const name of names) {
    const list = strings(next[name]);
    if (list.includes(key)) next = { ...next, [name]: list.filter((item) => item !== key) };
  }
  return next;
}

function insertAt<T>(list: T[], index: number, item: T): T[] {
  const at = Math.max(0, Math.min(index, list.length));
  return [...list.slice(0, at), item, ...list.slice(at)];
}

/** Places `step` inside the stage group at `toIndex` (index among the steps of that group, after removal). */
function placeStep(steps: FlowStep[], step: FlowStep, toStage: string | undefined, toIndex: number, known: Set<string>): FlowStep[] {
  const group = (candidate: FlowStep) =>
    candidate.stage && known.has(candidate.stage) ? candidate.stage : "";
  const target = toStage ?? "";
  const siblings = steps.filter((candidate) => group(candidate) === target);
  const placed: FlowStep = { ...step };
  if (target) placed.stage = target;
  else delete placed.stage;
  if (toIndex < siblings.length) {
    const before = steps.indexOf(siblings[Math.max(0, toIndex)]);
    return insertAt(steps, before, placed);
  }
  if (siblings.length) return insertAt(steps, steps.indexOf(siblings[siblings.length - 1]) + 1, placed);
  return [...steps, placed];
}

export function designerReducer(state: FlowDefinition, action: DesignerAction): FlowDefinition {
  switch (action.type) {
    case "replaceDefinition":
      return action.definition;
    case "setMeta":
      return { ...state, ...action.meta };

    case "addStage": {
      const key = slugKey(action.name, state.stages.map((stage) => stage.key));
      return { ...state, stages: [...state.stages, { key, name: action.name }] };
    }
    case "renameStage":
      return {
        ...state,
        stages: state.stages.map((stage) => (stage.key === action.key ? { ...stage, name: action.name } : stage)),
      };
    case "removeStage":
      return {
        ...state,
        stages: state.stages.filter((stage) => stage.key !== action.key),
        steps: state.steps.map((step) => {
          if (step.stage !== action.key) return step;
          const { stage: _removed, ...rest } = step;
          return rest;
        }),
      };
    case "moveStage": {
      const from = state.stages.findIndex((stage) => stage.key === action.key);
      if (from < 0) return state;
      const rest = state.stages.filter((stage) => stage.key !== action.key);
      return { ...state, stages: insertAt(rest, action.toIndex, state.stages[from]) };
    }

    case "addStep": {
      const key = slugKey(action.name, state.steps.map((step) => step.key));
      const step: FlowStep = { key, name: action.name, kind: action.kind, config: defaultConfig(action.kind) };
      const known = new Set(state.stages.map((stage) => stage.key));
      const stage = action.stage && known.has(action.stage) ? action.stage : undefined;
      const index = action.index ?? Number.MAX_SAFE_INTEGER;
      return { ...state, steps: placeStep(state.steps, step, stage, index, known) };
    }
    case "updateStep":
      return {
        ...state,
        steps: state.steps.map((step) => (step.key === action.key ? { ...step, ...action.patch } : step)),
      };
    case "removeSteps":
      return action.keys.reduce((current, key) => designerReducer(current, { type: "removeStep", key }), state);
    case "removeStep":
      return {
        ...state,
        steps: state.steps
          .filter((step) => step.key !== action.key)
          .map((step) => {
            let next = step;
            if (strings(step.depends_on).includes(action.key)) {
              next = { ...next, depends_on: strings(step.depends_on).filter((dep) => dep !== action.key) };
            }
            const show = next.config.show as { steps?: unknown } | undefined;
            if (show && strings(show.steps).includes(action.key)) {
              next = {
                ...next,
                config: { ...next.config, show: { ...show, steps: strings(show.steps).filter((s) => s !== action.key) } },
              };
            }
            return next;
          }),
      };
    case "moveStep": {
      const moving = state.steps.find((step) => step.key === action.key);
      if (!moving) return state;
      const known = new Set(state.stages.map((stage) => stage.key));
      const rest = state.steps.filter((step) => step.key !== action.key);
      return { ...state, steps: placeStep(rest, moving, action.toStage, action.toIndex, known) };
    }

    case "addRequirement": {
      const key = slugKey(action.requirement.label || action.requirement.document_type, state.requirements.map((r) => r.key));
      return { ...state, requirements: [...state.requirements, { ...action.requirement, key }] };
    }
    case "updateRequirement":
      return {
        ...state,
        requirements: state.requirements.map((r) => (r.key === action.key ? { ...r, ...action.patch } : r)),
      };
    case "removeRequirement": {
      const key = action.key;
      return {
        ...state,
        requirements: state.requirements.filter((r) => r.key !== key),
        fields: state.fields.map((field) =>
          field.sources?.some((source) => source.requirement === key)
            ? { ...field, sources: field.sources.filter((source) => source.requirement !== key) }
            : field,
        ),
        steps: state.steps.map((step) => {
          let config = withoutFromConfig(step.config, ["fulfills"], key);
          if (config.produces === key) {
            const { produces: _produces, ...rest } = config;
            config = rest;
          }
          if (config.document_from === `doc:${key}`) {
            const { document_from: _from, ...rest } = config;
            config = rest;
          }
          const show = config.show as { documents?: unknown } | undefined;
          if (show && strings(show.documents).includes(key)) {
            config = { ...config, show: { ...show, documents: strings(show.documents).filter((d) => d !== key) } };
          }
          return config === step.config ? step : { ...step, config };
        }),
      };
    }

    case "addField": {
      const key = slugKey(action.field.label, state.fields.map((f) => f.key));
      return { ...state, fields: [...state.fields, { ...action.field, key }] };
    }
    case "updateField":
      return {
        ...state,
        fields: state.fields.map((field) => (field.key === action.key ? { ...field, ...action.patch } : field)),
      };
    case "removeField": {
      const key = action.key;
      return {
        ...state,
        fields: state.fields.filter((field) => field.key !== key),
        steps: state.steps.map((step) => {
          let config = withoutFromConfig(step.config, ["captures"], key);
          if (config.reference_field === key) {
            const { reference_field: _ref, ...rest } = config;
            config = rest;
          }
          const show = config.show as { fields?: unknown } | undefined;
          if (show && Array.isArray(show.fields) && show.fields.includes(key)) {
            config = { ...config, show: { ...show, fields: strings(show.fields).filter((f) => f !== key) } };
          }
          return config === step.config ? step : { ...step, config };
        }),
      };
    }

    case "setPartyRoles":
      return { ...state, party_roles: action.roles };
  }
}
