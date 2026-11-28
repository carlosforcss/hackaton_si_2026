import type { CaseDocument, CaseStep } from "../lib/cases";
import type { LecturaField } from "../components/moments/Lectura";
import type { CareoCandidate } from "../components/moments/Careo";
import { seedCase, seedDocuments, seedFields, seedPeople, seedSteps } from "./seed";

/** Data the landing hero replays: the La Norteña credit, its first documents and the razón social conflict. */

const doc = (key: string): CaseDocument => {
  const found = seedDocuments.find((d) => d.key === key);
  if (!found) throw new Error(`Seed document ${key} is missing`);
  return found;
};

const step = (key: string): CaseStep => {
  const found = seedSteps.find((s) => s.key === key);
  if (!found) throw new Error(`Seed step ${key} is missing`);
  return found;
};

export const HERO_CASE = seedCase;
export const HERO_REVIEWER = seedPeople.luis.full_name;

/** "Today" for the due-date count, fixed so the demo reads the same every time. */
export const HERO_TODAY = new Date("2026-11-28T12:00:00");

/** The CSF as it exists in the case. */
export const HERO_CSF = doc("csf_acreditado");

/** Documents already in the expediente when the sequence starts. */
export const HERO_BASE_DOCUMENTS: CaseDocument[] = [doc("acta_constitutiva"), doc("ine_representante")];

/** The CSF row before its file arrives. */
export const HERO_CSF_PENDING: CaseDocument = {
  ...HERO_CSF,
  status: "pending",
  evidence_id: null,
  filename: null,
  sha256: null,
  mime_type: null,
  files_count: 0,
  issued_at: null,
  capture_meta: null,
};

export const HERO_STEP_BEFORE = step("constancia_fiscal");
export const HERO_STEP_AFTER = step("firma_contrato");

const fieldOf = (key: string) => {
  const found = seedFields.find((f) => f.key === key);
  if (!found) throw new Error(`Seed field ${key} is missing`);
  return found;
};

/** What the reading extracts from the CSF, in order. */
export const HERO_READING: LecturaField[] = ["razon_social", "rfc", "regimen_fiscal"].map((key) => {
  const field = fieldOf(key);
  const candidate = field.candidates.find((c) => c.document === HERO_CSF.key);
  return {
    key,
    label: field.label,
    value: String(candidate?.value ?? ""),
    confidence: candidate?.confidence ?? 0,
    region: HERO_CSF.capture_meta?.regions?.[key],
  };
});

export const HERO_CONFLICT_FIELD = fieldOf("razon_social");

/** Candidates in the order the careo shows them; the acta wins. */
export const HERO_CONFLICT: CareoCandidate[] = HERO_CONFLICT_FIELD.candidates.map((c) => ({
  id: c.id,
  value: String(c.value),
  source: c.document_label ?? c.source,
  confidence: c.confidence ?? undefined,
}));

export const HERO_WINNER = HERO_CONFLICT_FIELD.candidates.find((c) => c.document === "acta_constitutiva") ?? HERO_CONFLICT_FIELD.candidates[0];
export const HERO_LOSER = HERO_CONFLICT_FIELD.candidates.find((c) => c.id !== HERO_WINNER.id) ?? HERO_CONFLICT_FIELD.candidates[0];
