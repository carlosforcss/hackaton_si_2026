export const NUMERIC_FIELD_TYPES = ["integer", "number", "money"];

export const isNumericField = (spec: { type: string }): boolean => NUMERIC_FIELD_TYPES.includes(spec.type);

/** Converts raw input text to the API value for the field type (undefined = empty). */
export function parseFieldValue(spec: { type: string }, raw: string): unknown {
  if (raw.trim() === "") return undefined;
  if (isNumericField(spec)) return Number(raw);
  if (spec.type === "boolean") return raw === "true";
  return raw.trim();
}
