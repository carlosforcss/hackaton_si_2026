import { formatDate, t } from "../i18n";

export function dateOnly(value: string | null | undefined): string {
  return value ? formatDate(value, { dateStyle: "medium", timeZone: "UTC" }) : "—";
}

export function dateTime(value: string | null | undefined): string {
  return value ? formatDate(value, { dateStyle: "short", timeStyle: "short" }) : "—";
}

/** Renders a field value for display (booleans, enums keep their stored text). */
export function displayValue(value: unknown): string {
  if (value === null || value === undefined) return "—";
  if (typeof value === "boolean") return value ? t("common.yes") : t("common.no");
  return String(value);
}
