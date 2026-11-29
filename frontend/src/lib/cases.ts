import { apiFetch } from "./api";
import type { Region } from "./regions";

export type CaseStatus = "draft" | "open" | "on_hold" | "completed" | "cancelled" | "rejected";
export type StepStatus =
  | "blocked" | "ready" | "in_progress" | "in_review" | "changes_requested"
  | "completed" | "skipped" | "cancelled";
export type DocStatus = "pending" | "in_review" | "valid" | "rejected" | "expired" | "waived";
export type StepKind =
  | "form" | "document_upload" | "photo_capture" | "e_signature" | "approval"
  | "external_action" | "checklist";

export type FieldSpec = {
  key: string;
  label: string;
  type: string;
  options?: string[];
  required?: boolean;
  filterable?: boolean;
  sources?: { requirement?: string; integration?: string; hint?: string }[];
};

export type PartyRole = {
  role: string;
  label: string;
  kinds: ("individual" | "legal_entity")[];
  primary?: boolean;
  min?: number;
  max?: number;
};

export type Definition = {
  name: string;
  party_roles: PartyRole[];
  fields?: FieldSpec[];
  stages?: { key: string; name: string }[];
  steps: { key: string; kind: StepKind; config?: { captures?: string[]; reference_field?: string } }[];
};

export type CaseTypeVersionSummary = {
  id: string;
  version: number;
  status: "draft" | "published" | "archived";
  definition_hash: string;
  published_at: string | null;
};

export type CaseType = {
  id: string;
  key: string;
  name: string;
  category: string;
  folio_prefix: string;
  description: string | null;
  open_cases: number;
  /** Median days from opening to completion over completed cases; null when none. */
  median_completion_days: number | null;
  current_version: { id: string; version: number; status: string; definition: Definition } | null;
  /** Newest first. */
  versions: CaseTypeVersionSummary[];
};

export type Contact = { id: string; full_name: string; email: string | null; phone: string | null };
export type Party = {
  id: string;
  kind: "individual" | "legal_entity";
  legal_name: string;
  tax_id: string | null;
  contacts: Contact[];
  /** Present on `GET /api/parties` items. */
  open_cases?: number;
  last_activity?: string | null;
};

/** Step a case is waiting on (`GET /api/cases`); null when no step is pending. */
export type NextStep = {
  key: string;
  name: string;
  due_at: string | null;
  assignee: { type: "manager" | "user" | "role" | "participant"; role: string | null; name: string | null };
};

export type CaseListItem = {
  id: string;
  folio: string;
  title: string;
  status: CaseStatus;
  progress: number;
  current_stage: string | null;
  due_at: string | null;
  case_type_key: string;
  case_type_name: string;
  titular: string | null;
  manager_id: number;
  manager_name: string;
  opened_at: string;
  next_step: NextStep | null;
};

export type InboxItem = {
  step_id: string;
  step_key: string;
  step_name: string;
  kind: StepKind;
  status: StepStatus;
  due_at: string | null;
  due_state: "overdue" | "soon" | "ok" | "none";
  action: "execute" | "review";
  case_id: string;
  folio: string;
  title: string;
  case_type: string;
  titular: string | null;
};

export type Candidate = {
  id: string;
  value: unknown;
  source: "manual" | "extracted" | "integration" | "reused";
  status: "suggested" | "confirmed";
  confidence: number | null;
  document: string | null;
  document_label: string | null;
};

export type CaseField = {
  key: string;
  label: string;
  type: string;
  options: string[] | null;
  filterable: boolean;
  on_conflict: "block" | "flag";
  sources: { requirement?: string; integration?: string }[];
  confirmed: unknown;
  candidates: Candidate[];
  conflict: boolean;
};

export type CaseDocument = {
  key: string;
  label: string;
  status: DocStatus;
  required: boolean;
  party_name: string | null;
  issued_at: string | null;
  expires_at: string | null;
  max_age_days: number | null;
  has_expiry: boolean;
  reused_folio: string | null;
  evidence_id: string | null;
  filename: string | null;
  /** The file is stored here and can be opened (`GET /api/cases/{id}/documents/{key}/file`). */
  has_file?: boolean;
  sha256: string | null;
  mime_type?: string | null;
  files_count?: number;
  capture_meta: {
    extracted_dates?: { issued_at?: string; expires_at?: string };
    /** Where each extracted field sits on the page, keyed by field key (0..1 coordinates). */
    regions?: Record<string, Region>;
  } | null;
  fulfilled_by: string[];
};

export type CaseStep = {
  id: string;
  key: string;
  name: string;
  description: string | null;
  kind: StepKind;
  stage: string | null;
  status: StepStatus;
  requires_review: boolean;
  reviewer_role: string | null;
  assignee: { type: string; role: string | null; name?: string | null };
  config: {
    fulfills?: string[];
    captures?: string[];
    items?: string[];
    instructions?: string;
    platform?: string;
    reference_field?: string;
    quorum?: number;
  };
  due_at: string | null;
  can_act: boolean;
  /** The manager or an admin may authorize this approval right now, whatever its state. */
  can_override?: boolean;
  latest_submission: { review_status: string; review_note: string | null } | null;
  blockers: { kind: "document" | "conflict"; ref: string }[];
};

export type CasePartyView = {
  party_id: string;
  role: string;
  role_label: string;
  is_primary: boolean;
  legal_name: string;
  tax_id: string | null;
  contacts: Contact[];
};

export type CaseDetail = {
  id: string;
  folio: string;
  title: string;
  status: CaseStatus;
  progress: number;
  current_stage: string | null;
  due_at: string | null;
  opened_at?: string;
  case_type: { key: string; name: string; version?: number };
  manager: { id: number; full_name: string } | null;
  parties: CasePartyView[];
  stages: { key: string; name: string }[];
  steps: CaseStep[];
  documents: CaseDocument[];
  fields: CaseField[];
};

export type CaseEvent = {
  seq: number;
  occurred_at: string;
  actor_type: "user" | "participant" | "system" | "agent";
  actor_name: string | null;
  event_type: string;
  payload: Record<string, unknown>;
  step_key: string | null;
  hash?: string;
  prev_hash?: string | null;
};

const json = (body: unknown) => JSON.stringify(body);
const post = <T>(path: string, body?: unknown) =>
  apiFetch<T>(path, { method: "POST", body: body === undefined ? undefined : json(body) });

export const fetchInbox = () => apiFetch<InboxItem[]>("/api/inbox");
export const fetchCaseTypes = () => apiFetch<CaseType[]>("/api/case-types");

export function fetchCases(params: URLSearchParams) {
  return apiFetch<{ items: CaseListItem[]; total: number }>(`/api/cases?${params.toString()}`);
}

export const fetchCase = (id: string) => apiFetch<CaseDetail>(`/api/cases/${id}`);
export const fetchEvents = (id: string) => apiFetch<CaseEvent[]>(`/api/cases/${id}/events`);
export const verifyCase = (id: string) =>
  apiFetch<{ ok: boolean; broken_at: number | null; events: number }>(`/api/cases/${id}/verify`);

export const fetchParties = () => apiFetch<Party[]>("/api/parties?limit=100");

export function createParty(body: {
  kind: string;
  legal_name: string;
  tax_id?: string;
}): Promise<Party> {
  return post("/api/parties", body);
}

export function createContact(
  partyId: string,
  body: { full_name: string; email?: string; phone?: string },
): Promise<Contact> {
  return post(`/api/parties/${partyId}/contacts`, body);
}

export function openCase(body: {
  case_type_id: string;
  title: string;
  parties: { party_id: string; role: string; is_primary: boolean }[];
  attributes: Record<string, unknown>;
}): Promise<CaseDetail> {
  return post("/api/cases", body);
}

export const validateDocument = (
  id: string,
  requirement: string,
  body: { issued_at?: string | null; expires_at?: string | null },
) => post<{ closed_steps: string[] }>(`/api/cases/${id}/documents/${requirement}/validate`, body);

export const rejectDocument = (id: string, requirement: string, note: string) =>
  post(`/api/cases/${id}/documents/${requirement}/reject`, { note });

export const confirmField = (
  id: string,
  key: string,
  body: { value_id: string } | { value: unknown },
) => post(`/api/cases/${id}/fields/${key}/confirm`, body);

export const authorizeStep = (id: string, step: string, note?: string) =>
  post<{ status: string; waived_documents: string[] }>(`/api/cases/${id}/steps/${step}/authorize`, { note });

export const submitStep = (
  id: string,
  step: string,
  body: { data?: Record<string, unknown>; decision?: string; note?: string },
) =>
  post<{ status: string; approvals?: number; quorum?: number }>(
    `/api/cases/${id}/steps/${step}/submissions`,
    body,
  );
