import { apiFetch } from "./api";
import type { CaseStatus, Contact, DocStatus, Party } from "./cases";

export type PartyDocument = {
  requirement: string;
  label: string;
  document_type_name: string;
  status: DocStatus;
  issued_at: string | null;
  expires_at: string | null;
  case_id: string;
  folio: string;
  filename: string | null;
  sha256: string | null;
  files_count: number;
  reusable: boolean;
};

export type PartyCase = {
  id: string;
  folio: string;
  title: string;
  status: CaseStatus;
  progress: number;
  opened_at: string;
  role: string;
};

export type PartyEvent = {
  seq: number;
  occurred_at: string;
  event_type: string;
  actor_name: string | null;
  folio: string;
  case_id: string;
  payload: Record<string, unknown>;
};

export type PartyDetail = {
  id: string;
  kind: Party["kind"];
  legal_name: string;
  display_name: string | null;
  tax_id: string | null;
  email: string | null;
  phone: string | null;
  contacts: Contact[];
  documents: PartyDocument[];
  cases: PartyCase[];
  events: PartyEvent[];
};

export function fetchPartyList(q: string): Promise<Party[]> {
  const params = new URLSearchParams({ limit: "100" });
  if (q.trim()) params.set("q", q.trim());
  return apiFetch<Party[]>(`/api/parties?${params.toString()}`);
}

export const fetchPartyDetail = (id: string) => apiFetch<PartyDetail>(`/api/parties/${encodeURIComponent(id)}`);
