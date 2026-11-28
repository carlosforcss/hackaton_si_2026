/** Fixture data for the /sistema style guide (La Norteña and neighbors). Data, not copy. */
import type { CaseStatus } from "../lib/cases";
import { seedCase, seedParty } from "./seed";

export const SYSTEM_ORG_NAME = "Financiera del Norte";

export type SystemCaseRow = {
  id: string;
  folio: string;
  title: string;
  titular: string;
  status: CaseStatus;
  /** ISO date of the next step's due day. */
  due: string;
};

export const SYSTEM_CASE_ROWS: SystemCaseRow[] = [
  {
    id: seedCase.id,
    folio: seedCase.folio,
    title: seedCase.title,
    titular: seedParty.legal_name,
    status: "open",
    due: "2026-12-02",
  },
  {
    id: "00000000-0000-4000-8000-0000000000c2",
    folio: "CPY-2026-000002",
    title: "Crédito de equipamiento, Panadería San Isidro",
    titular: "Panadería San Isidro S.A. de C.V.",
    status: "on_hold",
    due: "2026-12-07",
  },
  {
    id: "00000000-0000-4000-8000-0000000000c3",
    folio: "PRV-2026-000014",
    title: "Alta de proveedor, Refrigeración del Valle",
    titular: "Refrigeración del Valle S. de R.L.",
    status: "completed",
    due: "2026-11-20",
  },
  {
    id: "00000000-0000-4000-8000-0000000000c4",
    folio: "CPY-2026-000003",
    title: "Crédito capital de trabajo, Abarrotes El Sol",
    titular: "Abarrotes El Sol S.A. de C.V.",
    status: "draft",
    due: "2026-12-14",
  },
];

/** Dates used by the DiasHabiles specimens, with a fixed reference Friday (13 nov 2026) so the skipped days are stable. */
export const DIAS_FROM = new Date(2026, 10, 13);
export const DIAS_SAMPLES = ["2026-11-10", "2026-11-13", "2026-11-17", "2026-11-18", "2026-11-30"] as const;
