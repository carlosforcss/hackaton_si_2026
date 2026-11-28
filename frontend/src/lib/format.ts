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

// ── Folio UI formats (docs/UI_SPEC.md §5) ─────────────────────────────────

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
/** One display zone for timestamps: prerendered HTML (UTC server) must match the browser, and the users are in Mexico. */
const DISPLAY_ZONE = "America/Mexico_City";

function toDate(value: Date | string | number): { date: Date; timeZone?: string } {
  // Date-only strings are calendar dates: render them in UTC so they never shift a day.
  if (typeof value === "string" && DATE_ONLY.test(value)) return { date: new Date(value), timeZone: "UTC" };
  return { date: new Date(value), timeZone: DISPLAY_ZONE };
}

/** `$850,000.00 MXN` */
export function formatMoney(amount: number): string {
  return `${new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(amount)} MXN`;
}

/** `28 nov 2026` */
export function formatDateUi(value: Date | string | number | null | undefined): string {
  if (value === null || value === undefined || value === "") return "—";
  const { date, timeZone } = toDate(value);
  return new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short", year: "numeric", timeZone })
    .format(date)
    .replace(/\./g, "");
}

/** `28 de noviembre de 2026` */
export function formatDateLong(value: Date | string | number): string {
  const { date, timeZone } = toDate(value);
  return new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "long", year: "numeric", timeZone }).format(date);
}

/** `14:32` (24 h) */
export function formatTime(value: Date | string | number): string {
  return new Intl.DateTimeFormat("es-MX", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: DISPLAY_ZONE }).format(new Date(value));
}

/** `28 nov 2026, 14:32` */
export function formatDateTimeUi(value: Date | string | number | null | undefined): string {
  if (value === null || value === undefined || value === "") return "—";
  return `${formatDateUi(value)}, ${formatTime(value)}`;
}

/** `hace 3 min` plus the absolute time for the tooltip. */
export function formatRelative(value: Date | string | number, now: number = Date.now()): { text: string; title: string } {
  const then = new Date(value).getTime();
  const seconds = Math.max(0, Math.round((now - then) / 1000));
  let text: string;
  if (seconds < 5) text = t("time.now");
  else if (seconds < 60) text = t("time.seconds", { n: seconds });
  else if (seconds < 3600) text = t("time.minutes", { n: Math.floor(seconds / 60) });
  else if (seconds < 86400) text = t("time.hours", { n: Math.floor(seconds / 3600) });
  else text = t("time.days", { n: Math.floor(seconds / 86400) });
  return { text, title: formatDateTimeUi(value) };
}
