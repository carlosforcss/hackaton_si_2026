import { apiFetch } from "./api";

export type SandboxPhoto = { n: number; sha256: string; size: number; uploaded_at: string };

export type SandboxAcuse = {
  folio: string;
  hash: string;
  issued_at: string;
  files: { name: string; sha256: string }[];
};

export type SandboxState = {
  expires_at: string;
  photos: SandboxPhoto[];
  acuse: SandboxAcuse | null;
  /** Reserved for the future extraction worker; always null for now. */
  extraction: null;
};

/** Public demo expediente (Redis, one hour). Rate limited per IP: a 429 surfaces as `rate_limit.too_many_requests`. */
export function createSandbox(): Promise<{ id: string; expires_at: string }> {
  return apiFetch("/api/public/sandbox", { method: "POST" });
}

export function fetchSandbox(id: string): Promise<SandboxState> {
  return apiFetch(`/api/public/sandbox/${encodeURIComponent(id)}`);
}

export function sandboxPhotoUrl(id: string, n: number): string {
  return `/api/public/sandbox/${encodeURIComponent(id)}/photo/${n}`;
}
