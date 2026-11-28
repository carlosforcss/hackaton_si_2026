import type { Region } from "../lib/regions";

/**
 * Canned reading of an INE-like card for the landing sandbox. The extraction worker does not exist yet, so every
 * photo "reads" the same way; the landing labels it as a demonstration. Labels come from the catalog (`field.key`).
 */
export type SandboxReadingField = { key: "nombre" | "curp" | "vigencia"; value: string; confidence: number; region: Region };

export const SANDBOX_READING: SandboxReadingField[] = [
  { key: "nombre", value: "MARIA FERNANDA RUIZ SOTO", confidence: 0.97, region: { x: 0.14, y: 0.34, w: 0.62, h: 0.045 } },
  { key: "curp", value: "RUSM900415MCHZTR08", confidence: 0.95, region: { x: 0.14, y: 0.46, w: 0.5, h: 0.04 } },
  { key: "vigencia", value: "31/12/2031", confidence: 0.92, region: { x: 0.14, y: 0.58, w: 0.26, h: 0.04 } },
];

/** Photos the demo expediente accepts (mirrors the backend limit). */
export const SANDBOX_MAX_PHOTOS = 3;
