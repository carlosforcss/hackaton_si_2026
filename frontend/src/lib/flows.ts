import { ApiRequestError, apiFetch } from "./api";
import type { FlowDefinition } from "./definition";

// ── Designer API (flow templates, drafts, validation, publishing) ─────────────

export type FlowTemplate = {
  key: string;
  name: string;
  category: string;
  folio_prefix: string;
  description: string | null;
  definition: FlowDefinition;
};

export type VersionStatus = "draft" | "published" | "archived";

export type VersionDetail = {
  id: string;
  case_type_id: string;
  key: string;
  name: string;
  version: number;
  status: VersionStatus;
  definition: unknown;
  definition_hash: string;
  changelog: string | null;
  published_at: string | null;
};

export type VersionSummary = {
  id: string;
  version: number;
  status: VersionStatus;
  definition_hash: string;
  published_at: string | null;
};

export const fetchFlowTemplates = () => apiFetch<FlowTemplate[]>("/api/flow-templates");

export const fetchVersion = (id: string) => apiFetch<VersionDetail>(`/api/case-type-versions/${id}`);

/** Saves a draft as is (no validation: drafts may be invalid). */
export const saveDraft = (id: string, definition: FlowDefinition, changelog?: string) =>
  apiFetch<VersionSummary>(`/api/case-type-versions/${id}`, {
    method: "PUT",
    body: JSON.stringify({ definition, changelog }),
  });

export const validateDefinition = (definition: FlowDefinition) =>
  apiFetch<{ errors: string[] }>("/api/definitions/validate", {
    method: "POST",
    body: JSON.stringify({ definition }),
  });

/** The new flow's first draft: redirect to `/flujos/${version.id}`. */
export const createCaseType = (body: { key: string; folio_prefix: string; definition: FlowDefinition; changelog?: string }) =>
  apiFetch<{ id: string; key: string; version: VersionSummary }>("/api/case-types", {
    method: "POST",
    body: JSON.stringify(body),
  });

/** 409 `version.draft_exists` carries `details.draft_id`: open that draft instead. */
export const createDraft = (caseTypeId: string, definition: FlowDefinition, changelog?: string) =>
  apiFetch<VersionSummary>(`/api/case-types/${caseTypeId}/versions`, {
    method: "POST",
    body: JSON.stringify({ definition, changelog }),
  });

export const publishVersion = (id: string) =>
  apiFetch<VersionSummary>(`/api/case-type-versions/${id}/publish`, { method: "POST" });

/** Id of the existing draft carried by a `version.draft_exists` error, when present. */
export function existingDraftId(error: unknown): string | null {
  if (!(error instanceof ApiRequestError) || error.code !== "version.draft_exists") return null;
  const id = error.details?.draft_id;
  return typeof id === "string" ? id : null;
}
