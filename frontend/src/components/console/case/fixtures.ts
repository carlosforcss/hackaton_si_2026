import type { CaseDetail } from "../../../lib/cases";

export function caseFixture(overrides: Partial<CaseDetail> = {}): CaseDetail {
  return {
    id: "case-1",
    folio: "CPY-2026-000001",
    title: "Crédito",
    status: "open",
    progress: 60,
    current_stage: "analisis",
    due_at: null,
    case_type: { key: "credito_pyme", name: "Crédito PyME" },
    manager: { id: 1, full_name: "Ana Gestora" },
    parties: [],
    stages: [{ key: "analisis", name: "Análisis y dictamen" }],
    documents: [
      {
        key: "acta_constitutiva", label: "Acta constitutiva", status: "valid", required: true,
        party_name: null, issued_at: null, expires_at: null, max_age_days: null, has_expiry: false,
        reused_folio: null, evidence_id: null, filename: null, sha256: null, capture_meta: null,
        fulfilled_by: [],
      },
    ],
    fields: [
      {
        key: "razon_social", label: "Razón social", type: "text", options: null, filterable: false,
        on_conflict: "block", sources: [{ requirement: "acta_constitutiva" }],
        confirmed: "TORTILLERIA LA NORTENA SA DE CV", conflict: true,
        candidates: [
          { id: "v1", value: "TORTILLERIA LA NORTENA SA DE CV", source: "extracted", status: "confirmed",
            confidence: 0.93, document: "acta_constitutiva", document_label: "Acta constitutiva" },
          { id: "v2", value: "LA NORTENA ALIMENTOS SA DE CV", source: "extracted", status: "suggested",
            confidence: 0.93, document: "csf_acreditado", document_label: "Constancia de situación fiscal" },
        ],
      },
    ],
    steps: [
      {
        id: "s1", key: "dictamen_credito", name: "Dictamen del comité de crédito", description: null,
        kind: "approval", stage: "analisis", status: "ready", requires_review: false,
        reviewer_role: null, assignee: { type: "role", role: "comite_credito" },
        config: { quorum: 2 }, due_at: null, can_act: true, latest_submission: null,
        blockers: [{ kind: "conflict", ref: "razon_social" }],
      },
    ],
    ...overrides,
  };
}
