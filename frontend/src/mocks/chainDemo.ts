import { seedPeople, seedRepresentative } from "./seed";

/** Eight bitácora rows of the La Norteña case for the landing chain demo; the hashes are computed with `lib/chain.ts`. */
export type ChainDemoRow = { seq: number; occurred_at: string; actor: string; text: string };

/** Row the visitor may alter (1-based, as in the bitácora). */
export const CHAIN_DEMO_ALTERABLE_SEQ = 5;

const ANA = seedPeople.ana.full_name;
const LUIS = seedPeople.luis.full_name;
const MARIA = seedRepresentative.legal_name;
const SISTEMA = "Sistema";

export const CHAIN_DEMO_ROWS: ChainDemoRow[] = [
  { seq: 1, occurred_at: "2026-11-20T15:10:00Z", actor: ANA, text: "Expediente abierto" },
  { seq: 2, occurred_at: "2026-11-21T16:02:00Z", actor: MARIA, text: "Documento recibido: INE del representante legal" },
  { seq: 3, occurred_at: "2026-11-21T17:20:00Z", actor: LUIS, text: "Documento validado: INE del representante legal" },
  { seq: 4, occurred_at: "2026-11-22T14:45:00Z", actor: MARIA, text: "Documento recibido: Acta constitutiva" },
  { seq: 5, occurred_at: "2026-11-22T18:05:00Z", actor: LUIS, text: "Documento validado: Acta constitutiva" },
  { seq: 6, occurred_at: "2026-11-22T18:30:00Z", actor: MARIA, text: "Documento recibido: Poder del representante legal" },
  { seq: 7, occurred_at: "2026-11-22T19:10:00Z", actor: LUIS, text: "Documento validado: Poder del representante legal" },
  { seq: 8, occurred_at: "2026-11-22T19:10:01Z", actor: SISTEMA, text: "Paso completado: Acta constitutiva y poderes" },
];
