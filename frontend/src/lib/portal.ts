import { apiFetch } from "./api";

// ── Participant side: `/p/<token>`, authorized by the token alone ────────────

export type PortalDocument = {
  key: string;
  label: string;
  status: "pending" | "in_review" | "valid" | "rejected" | "expired" | "waived";
  /** Why the analyst asked for another file; only while `rejected`. */
  note: string | null;
  can_upload: boolean;
  has_file: boolean;
};

export type PortalTask = {
  key: string;
  name: string;
  status: string;
  /** The contact can act on it right now. */
  open: boolean;
  /** `upload`: deliver documents; `decision`: approve or not; `other`: handled by the manager. */
  mode: "upload" | "decision" | "other";
  documents: PortalDocument[];
  fields: { label: string; value: unknown }[];
  options: Decision[];
};

export type Decision = "approve" | "reject" | "request_changes";

export type PortalData = {
  organization: string;
  participant: string;
  case: { title: string; folio: string; status: string };
  expires_at: string;
  tasks: PortalTask[];
};

const base = (token: string) => `/api/portal/${encodeURIComponent(token)}`;

export const fetchPortal = (token: string) => apiFetch<PortalData>(base(token));

export function uploadPortalDocument(token: string, requirement: string, file: File) {
  const form = new FormData();
  form.append("file", file);
  return apiFetch<{ requirement: string; status: string }>(`${base(token)}/documents/${requirement}`, {
    method: "POST",
    body: form,
  });
}

export const portalFileUrl = (token: string, requirement: string) => `${base(token)}/documents/${requirement}/file`;

export function decidePortalStep(token: string, step: string, decision: Decision, note?: string) {
  return apiFetch<{ status: string }>(`${base(token)}/steps/${step}/decision`, {
    method: "POST",
    body: JSON.stringify({ decision, note: note || undefined }),
  });
}

// ── Staff side: links issued from a case ─────────────────────────────────────

export type InvitationInput = {
  party_id: string;
  participant_id?: string;
  contact?: { full_name: string; email?: string; phone?: string };
};

export type Invitation = {
  participant_id: string;
  full_name: string;
  expires_at: string;
  last_used_at: string | null;
  revoked: boolean;
  expired: boolean;
};

export type IssuedInvitation = {
  token: string;
  path: string;
  expires_at: string;
  participant: { id: string; full_name: string };
  /** Names of the steps handed to this person. */
  steps: string[];
};

export const issueInvitation = (caseId: string, body: InvitationInput) =>
  apiFetch<IssuedInvitation>(`/api/cases/${caseId}/invitations`, { method: "POST", body: JSON.stringify(body) });

export const fetchInvitations = (caseId: string) => apiFetch<Invitation[]>(`/api/cases/${caseId}/invitations`);

export const revokeInvitation = (caseId: string, participantId: string) =>
  apiFetch<void>(`/api/cases/${caseId}/invitations/${participantId}`, { method: "DELETE" });

export const documentFileUrl = (caseId: string, requirement: string) =>
  `/api/cases/${caseId}/documents/${requirement}/file`;
