import { apiFetch } from "./api";

export type PartyKind = "individual" | "legal_entity";

export type DocumentType = {
  id: string;
  key: string;
  name: string;
  description: string;
  applies_to: PartyKind[];
  ownership: "party" | "case";
  capture: string;
  accept: string[] | null;
  max_age_days: number | null;
  has_expiry: boolean;
  archived_at: string | null;
  used_in_case_types: number;
  used_in_cases: number;
};

export type DocumentTypeCreate = {
  key: string;
  name: string;
  description?: string;
  applies_to: PartyKind[];
  ownership: "party" | "case";
  max_age_days?: number | null;
  has_expiry: boolean;
};

export type DocumentTypeUpdate = {
  name: string;
  description: string;
  applies_to: PartyKind[];
  max_age_days: number | null;
  has_expiry: boolean;
};

const base = (key: string) => `/api/document-types/${encodeURIComponent(key)}`;

export const fetchDocumentTypes = () => apiFetch<DocumentType[]>("/api/document-types");

export const createDocumentType = (body: DocumentTypeCreate) =>
  apiFetch<DocumentType>("/api/document-types", { method: "POST", body: JSON.stringify(body) });

export const updateDocumentType = (key: string, body: DocumentTypeUpdate) =>
  apiFetch<DocumentType>(base(key), { method: "PATCH", body: JSON.stringify(body) });

export const archiveDocumentType = (key: string) => apiFetch<DocumentType>(`${base(key)}/archive`, { method: "POST" });
export const restoreDocumentType = (key: string) => apiFetch<DocumentType>(`${base(key)}/restore`, { method: "POST" });
export const deleteDocumentType = (key: string) => apiFetch<void>(base(key), { method: "DELETE" });

export function isDocumentTypeUnused(type: DocumentType): boolean {
  return type.used_in_case_types + type.used_in_cases === 0;
}
