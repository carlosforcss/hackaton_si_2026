/** La Norteña demo data: a credit case at the committee decision, with a razón social conflict. */
import { buildChain, type Chained } from "../lib/chain";
import type {
  CaseDetail,
  CaseDocument,
  CaseEvent,
  CaseField,
  CaseStep,
  Candidate,
  Party,
  StepStatus,
} from "../lib/cases";
import type { Region } from "../lib/regions";
import { altaProveedor, creditoPyme, exampleFlows } from "./flows";

export { altaProveedor, creditoPyme, exampleFlows };

/** Folio shown by the foliado demo (a case about to be opened). */
export const SEED_NEW_FOLIO = "CPY-2026-000042";

export const seedPeople = {
  ana: { id: 1, full_name: "Ana Gestora" },
  luis: { id: 2, full_name: "Luis Analista" },
  sofia: { id: 3, full_name: "Sofía Comité" },
  diego: { id: 4, full_name: "Diego Comité" },
} as const;

export const seedParty: Party = {
  id: "00000000-0000-4000-8000-0000000000a1",
  kind: "legal_entity",
  legal_name: "Tortillería La Norteña S.A. de C.V.",
  tax_id: "TNO150301AB1",
  contacts: [
    { id: "00000000-0000-4000-8000-0000000000b1", full_name: "María López Chávez", email: "maria@lanortena.mx", phone: "+526140000000" },
  ],
};

export const seedRepresentative: Party = {
  id: "00000000-0000-4000-8000-0000000000a2",
  kind: "individual",
  legal_name: "María López Chávez",
  tax_id: "LOCM800101XX1",
  contacts: seedParty.contacts,
};

const box = (x: number, y: number, w: number, h: number): Region => ({ x, y, w, h });

type DocSeed = {
  key: string;
  status: CaseDocument["status"];
  party: string | null;
  issued: string | null;
  expires: string | null;
  sha: string | null;
  mime: string | null;
  files?: number;
  regions?: Record<string, Region>;
};

const DOCS: DocSeed[] = [
  {
    key: "acta_constitutiva", status: "valid", party: "Tortillería La Norteña S.A. de C.V.", issued: "2015-03-01", expires: null,
    sha: "e231bcad768025853abb8e18fac3dbc633c5101e8feeabdccaae8b6b69ae357c", mime: "application/pdf",
    regions: { razon_social: box(0.14, 0.22, 0.62, 0.04), fecha_constitucion: box(0.14, 0.36, 0.3, 0.04) },
  },
  {
    key: "poder_representante", status: "valid", party: "María López Chávez", issued: "2019-08-20", expires: null,
    sha: "99fd78df337bce011aaf745266ba20e5ece7f7aa1a2637aab211636a554bf8e6", mime: "application/pdf",
    regions: { representante_nombre: box(0.18, 0.3, 0.5, 0.04) },
  },
  {
    key: "ine_representante", status: "valid", party: "María López Chávez", issued: "2021-06-10", expires: "2031-12-31",
    sha: "e3102c37645a5f083b918226c5ff96bc925ed005a93c3ed03e6726f2166a269b", mime: "image/jpeg",
    regions: { representante_nombre: box(0.38, 0.28, 0.48, 0.07) },
  },
  {
    key: "csf_acreditado", status: "valid", party: "Tortillería La Norteña S.A. de C.V.", issued: "2026-11-23", expires: null,
    sha: "6e4bfccf17e55e5d24fab98a8b9c7f376a7ab7442007e32ff438e6ff359e6ab2", mime: "application/pdf",
    regions: {
      razon_social: box(0.16, 0.26, 0.58, 0.04),
      rfc: box(0.16, 0.2, 0.26, 0.035),
      regimen_fiscal: box(0.16, 0.56, 0.4, 0.035),
    },
  },
  {
    key: "estados_financieros", status: "valid", party: "Tortillería La Norteña S.A. de C.V.", issued: "2026-09-29", expires: null,
    sha: "f2f986dae8093526e7c3ccb2e778dc4b2bf705eb528e609cc118a0cc1d34f6f2", mime: "application/pdf", files: 2,
  },
  {
    key: "fotos_negocio", status: "valid", party: null, issued: "2026-11-28", expires: null,
    sha: "2b125b5493112f1dc04000ff7be24117ce7d29e7b76d27f33c53b73f3f72e133", mime: "image/jpeg", files: 3,
  },
  {
    key: "reporte_buro", status: "valid", party: null, issued: "2026-11-28", expires: null,
    sha: "46186b31c02200f03a1be54d549bd35829bd8c499bb035bab54c52c829fe8ef9", mime: "application/pdf",
    regions: { rfc: box(0.16, 0.18, 0.26, 0.035), score_buro: box(0.62, 0.44, 0.12, 0.05) },
  },
  { key: "contrato_credito", status: "pending", party: null, issued: null, expires: null, sha: null, mime: null },
];

type Requirement = { key: string; label: string; max_age_days?: number };
const requirements = (creditoPyme as unknown as { requirements: Requirement[] }).requirements;

export const seedDocuments: CaseDocument[] = DOCS.map((doc) => {
  const requirement = requirements.find((r) => r.key === doc.key);
  const fulfilledBy = (creditoPyme.steps as unknown as StepDef[])
    .filter((step) => step.config?.fulfills?.includes(doc.key))
    .map((step) => step.key);
  const regions = doc.regions;
  return {
    key: doc.key,
    label: requirement?.label ?? doc.key,
    status: doc.status,
    required: true,
    party_name: doc.party,
    issued_at: doc.issued,
    expires_at: doc.expires,
    max_age_days: requirement?.max_age_days ?? null,
    has_expiry: doc.expires !== null,
    reused_folio: null,
    evidence_id: doc.sha ? `ev-${doc.key}` : null,
    filename: doc.sha ? `${doc.key}.${doc.mime === "image/jpeg" ? "jpg" : "pdf"}` : null,
    sha256: doc.sha,
    mime_type: doc.mime,
    files_count: doc.files ?? (doc.sha ? 1 : 0),
    capture_meta: regions ? { regions } : null,
    fulfilled_by: fulfilledBy,
  };
});

// ── Fields ────────────────────────────────────────────────────────────────

const candidate = (
  id: string,
  value: unknown,
  document: string | null,
  confidence: number | null,
  status: Candidate["status"] = "suggested",
  source: Candidate["source"] = "extracted",
): Candidate => ({
  id,
  value,
  source,
  status,
  confidence,
  document,
  document_label: document ? (requirements.find((r) => r.key === document)?.label ?? document) : null,
});

type FieldSeed = { confirmed?: unknown; candidates?: Candidate[] };
const FIELD_SEEDS: Record<string, FieldSeed> = {
  monto: { confirmed: 850000, candidates: [candidate("v-monto", 850000, null, null, "confirmed", "manual")] },
  plazo_meses: { confirmed: 24, candidates: [candidate("v-plazo", 24, null, null, "confirmed", "manual")] },
  destino: { confirmed: "capital_trabajo", candidates: [candidate("v-destino", "capital_trabajo", null, null, "confirmed", "manual")] },
  sucursal: { confirmed: "Chihuahua Centro", candidates: [candidate("v-sucursal", "Chihuahua Centro", null, null, "confirmed", "manual")] },
  razon_social: {
    confirmed: null,
    candidates: [
      candidate("v-rs-acta", "TORTILLERIA LA NORTENA SA DE CV", "acta_constitutiva", 0.93),
      candidate("v-rs-csf", "LA NORTENA ALIMENTOS SA DE CV", "csf_acreditado", 0.96),
    ],
  },
  rfc: {
    confirmed: "TNO150301AB1",
    candidates: [
      candidate("v-rfc-csf", "TNO150301AB1", "csf_acreditado", 0.98, "confirmed"),
      candidate("v-rfc-buro", "TNO150301AB1", "reporte_buro", 0.95),
    ],
  },
  regimen_fiscal: { confirmed: "601", candidates: [candidate("v-reg", "601", "csf_acreditado", 0.94, "confirmed")] },
  fecha_constitucion: { confirmed: "2015-03-01", candidates: [candidate("v-fecha", "2015-03-01", "acta_constitutiva", 0.91, "confirmed")] },
  representante_nombre: {
    confirmed: "MARIA LOPEZ CHAVEZ",
    candidates: [
      candidate("v-rep-ine", "MARIA LOPEZ CHAVEZ", "ine_representante", 0.97, "confirmed"),
      candidate("v-rep-poder", "MARIA LOPEZ CHAVEZ", "poder_representante", 0.92),
    ],
  },
  score_buro: { confirmed: 712, candidates: [candidate("v-score", 712, "reporte_buro", 0.99, "confirmed")] },
  numero_contrato: { confirmed: null, candidates: [] },
};

export const seedFields: CaseField[] = (creditoPyme.fields ?? []).map((spec) => {
  const seeded = FIELD_SEEDS[spec.key] ?? {};
  const candidates = seeded.candidates ?? [];
  const distinct = new Set(candidates.map((c) => JSON.stringify(c.value)));
  const extra = spec as unknown as { on_conflict?: "block" | "flag" };
  return {
    key: spec.key,
    label: spec.label,
    type: spec.type,
    options: spec.options ?? null,
    filterable: spec.filterable ?? false,
    on_conflict: extra.on_conflict ?? "flag",
    sources: (spec.sources ?? []).map((source) => ({ requirement: source.requirement, integration: source.integration })),
    confirmed: seeded.confirmed ?? null,
    candidates,
    conflict: distinct.size > 1 && seeded.confirmed === null,
  };
});

// ── Steps ─────────────────────────────────────────────────────────────────

const STEP_STATUS: Record<string, StepStatus> = {
  acta_y_poderes: "completed",
  identificacion: "completed",
  constancia_fiscal: "completed",
  estados_financieros: "completed",
  foto_domicilio: "completed",
  consulta_buro: "completed",
  dictamen_credito: "ready",
  firma_contrato: "blocked",
  alta_core_bancario: "blocked",
  checklist_dispersion: "blocked",
};

const STEP_DUE: Record<string, string> = {
  dictamen_credito: "2026-12-02T18:00:00Z",
  firma_contrato: "2026-12-04T18:00:00Z",
  alta_core_bancario: "2026-12-09T18:00:00Z",
  checklist_dispersion: "2026-12-11T18:00:00Z",
};

type StepDef = {
  key: string;
  name: string;
  kind: CaseStep["kind"];
  stage?: string;
  assignee?: { type: string; role?: string };
  review?: { required?: boolean; role?: string };
  config?: CaseStep["config"];
};

export const seedSteps: CaseStep[] = (creditoPyme.steps as unknown as StepDef[]).map((step) => {
  const assignee = step.assignee ?? { type: "manager" };
  const name =
    assignee.type === "party_role" ? seedRepresentative.legal_name : assignee.type === "manager" ? seedPeople.ana.full_name : null;
  return {
    id: `step-${step.key}`,
    key: step.key,
    name: step.name,
    description: null,
    kind: step.kind,
    stage: step.stage ?? null,
    status: STEP_STATUS[step.key] ?? "blocked",
    requires_review: step.review?.required ?? false,
    reviewer_role: step.review?.role ?? null,
    assignee: { type: assignee.type, role: assignee.role ?? null, name },
    config: step.config ?? {},
    due_at: STEP_DUE[step.key] ?? null,
    can_act: step.key === "dictamen_credito",
    latest_submission: null,
    blockers: step.key === "dictamen_credito" ? [{ kind: "conflict", ref: "razon_social" }] : [],
  };
});

// ── Case ──────────────────────────────────────────────────────────────────

export const seedCase: CaseDetail = {
  id: "00000000-0000-4000-8000-0000000000c1",
  folio: "CPY-2026-000001",
  title: "Crédito capital de trabajo, La Norteña",
  status: "open",
  progress: 60,
  current_stage: "analisis",
  due_at: "2026-12-11T18:00:00Z",
  opened_at: "2026-11-20T15:10:00Z",
  case_type: { key: "credito_pyme", name: "Crédito PyME", version: 1 },
  manager: seedPeople.ana,
  parties: [
    {
      party_id: seedParty.id, role: "acreditado", role_label: "Acreditado", is_primary: true,
      legal_name: seedParty.legal_name, tax_id: seedParty.tax_id, contacts: [],
    },
    {
      party_id: seedRepresentative.id, role: "representante_legal", role_label: "Representante legal", is_primary: false,
      legal_name: seedRepresentative.legal_name, tax_id: seedRepresentative.tax_id, contacts: seedRepresentative.contacts,
    },
  ],
  stages: creditoPyme.stages ?? [],
  steps: seedSteps,
  documents: seedDocuments,
  fields: seedFields,
};

// ── Bitácora (real SHA-256 chain, computed on first use) ──────────────────

type RawEvent = Omit<CaseEvent, "hash" | "prev_hash">;
let seq = 0;
const ev = (
  occurred_at: string,
  actor: { type: CaseEvent["actor_type"]; name: string | null },
  event_type: string,
  payload: Record<string, unknown> = {},
  step_key: string | null = null,
): RawEvent => ({ seq: ++seq, occurred_at, actor_type: actor.type, actor_name: actor.name, event_type, payload, step_key });

const ANA = { type: "user", name: seedPeople.ana.full_name } as const;
const LUIS = { type: "user", name: seedPeople.luis.full_name } as const;
const MARIA = { type: "participant", name: seedRepresentative.legal_name } as const;
const SYSTEM = { type: "system", name: null } as const;

export const seedRawEvents: RawEvent[] = [
  ev("2026-11-20T15:10:00Z", ANA, "case.opened"),
  ev("2026-11-21T16:02:00Z", MARIA, "document.uploaded", { requirement: "ine_representante" }, "identificacion"),
  ev("2026-11-21T16:02:05Z", SYSTEM, "fields.extracted", { requirement: "ine_representante" }),
  ev("2026-11-21T17:20:00Z", LUIS, "document.validated", { requirement: "ine_representante" }, "identificacion"),
  ev("2026-11-21T17:20:01Z", SYSTEM, "step.auto_completed", { step: "identificacion" }, "identificacion"),
  ev("2026-11-22T14:45:00Z", MARIA, "document.uploaded", { requirement: "acta_constitutiva" }, "acta_y_poderes"),
  ev("2026-11-22T14:45:06Z", SYSTEM, "fields.extracted", { requirement: "acta_constitutiva" }),
  ev("2026-11-22T18:05:00Z", LUIS, "document.validated", { requirement: "acta_constitutiva" }, "acta_y_poderes"),
  ev("2026-11-22T18:30:00Z", MARIA, "document.uploaded", { requirement: "poder_representante" }, "acta_y_poderes"),
  ev("2026-11-22T19:10:00Z", LUIS, "document.validated", { requirement: "poder_representante" }, "acta_y_poderes"),
  ev("2026-11-22T19:10:01Z", SYSTEM, "step.auto_completed", { step: "acta_y_poderes" }, "acta_y_poderes"),
  ev("2026-11-23T15:33:00Z", MARIA, "document.uploaded", { requirement: "csf_acreditado" }, "constancia_fiscal"),
  ev("2026-11-23T15:33:07Z", SYSTEM, "fields.extracted", { requirement: "csf_acreditado" }),
  ev("2026-11-23T16:40:00Z", LUIS, "document.validated", { requirement: "csf_acreditado" }, "constancia_fiscal"),
  ev("2026-11-25T20:12:00Z", LUIS, "document.uploaded", { requirement: "reporte_buro" }, "consulta_buro"),
  ev("2026-11-28T14:32:00Z", LUIS, "step.completed", { step: "consulta_buro" }, "consulta_buro"),
].map((event, index) => ({ ...event, seq: index + 1 }));

let chained: Promise<Chained<RawEvent>[]> | null = null;

/** The bitácora with real SHA-256 hashes; computed once with `crypto.subtle` and cached. */
export function loadSeedEvents(): Promise<CaseEvent[]> {
  chained ??= buildChain(seedRawEvents);
  return chained;
}
