// Turns the strings of POST /api/definitions/validate (`<path>: <message>`) into structured, Spanish observations.
import { t, tEnum } from "../i18n";
import type { FlowDefinition } from "./definition";

export type ElementRef =
  | { type: "step" | "requirement" | "field"; key: string }
  | { type: "party_roles" }
  | { type: "root" };

export type ParsedError = { path: string; elementRef: ElementRef; message: string };

const ROOT_PATH = "(raíz)";

function propName(path: string): string {
  const last = path.split("/").filter(Boolean).pop() ?? "";
  return /^\d+$/.test(last) ? (path.split("/").filter(Boolean).slice(-2)[0] ?? "") : last;
}

/** JSON-Schema (English) messages mapped to Spanish; anything else (the validator's own Spanish text) passes through. */
export function translateMessage(raw: string, path: string): string {
  const required = /^'([^']+)' is a required property$/.exec(raw);
  if (required) return t("validation.required", { field: tEnum("designer.prop", required[1]) });
  if (/does not match/.test(raw)) {
    return propName(path) === "document_from" ? t("validation.documentFrom") : t("validation.pattern");
  }
  if (/is too short|should be non-empty/.test(raw)) {
    return raw.startsWith("'") ? t("validation.tooShortText") : t("validation.tooShort");
  }
  if (/is not one of|was expected/.test(raw)) return t("validation.notAllowed");
  if (/non-unique/.test(raw)) return t("validation.unique");
  if (/is less than the minimum/.test(raw)) return t("validation.minimum");
  if (/Additional properties are not allowed/.test(raw)) return t("validation.additional");
  if (/is not of type/.test(raw)) return t("validation.type");
  if (/is not valid under any of the given schemas|is valid under each of/.test(raw)) return t("validation.invalid");
  return raw;
}

function resolveRef(segments: string[], definition?: FlowDefinition): ElementRef {
  const [head, second] = segments;
  const byIndex = (list: { key: string }[] | undefined): string | undefined => {
    if (second === undefined) return undefined;
    if (/^\d+$/.test(second)) return list?.[Number(second)]?.key;
    return second;
  };
  if (head === "party_roles") return { type: "party_roles" };
  const kinds = { steps: "step", requirements: "requirement", fields: "field" } as const;
  if (head === "steps" || head === "requirements" || head === "fields") {
    const key = byIndex(definition?.[head]);
    return key ? { type: kinds[head], key } : { type: "root" };
  }
  // `<key>/when: ...` comes without a collection prefix.
  if (head && definition) {
    if (definition.steps.some((step) => step.key === head)) return { type: "step", key: head };
    if (definition.requirements.some((requirement) => requirement.key === head)) return { type: "requirement", key: head };
  }
  return { type: "root" };
}

export function parseErrors(errors: string[], definition?: FlowDefinition): ParsedError[] {
  return errors.map((line) => {
    const split = line.indexOf(": ");
    const path = split < 0 ? ROOT_PATH : line.slice(0, split);
    const raw = split < 0 ? line : line.slice(split + 2);
    const segments = path === ROOT_PATH ? [] : path.split("/").filter(Boolean);
    return { path, elementRef: resolveRef(segments, definition), message: translateMessage(raw, path) };
  });
}

/** Keys with observations per element kind, for the red markers. */
export function errorKeys(errors: ParsedError[], type: "step" | "requirement" | "field"): Set<string> {
  const keys = new Set<string>();
  for (const error of errors) {
    const ref = error.elementRef;
    if (ref.type === type && "key" in ref) keys.add(ref.key);
  }
  return keys;
}
