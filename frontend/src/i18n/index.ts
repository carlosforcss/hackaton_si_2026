import { es } from "./es";

export const LOCALES = ["es"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "es";

export type MessageKey = keyof typeof es;
export type Messages = Record<MessageKey, string>;

// A future `en.ts` must satisfy `Messages`, so a missing key fails `tsc`.
const catalogs: Record<Locale, Messages> = { es };

// The locale is fixed for now; selection (cookie/URL) is deliberately deferred.
const locale: Locale = DEFAULT_LOCALE;

export function t(key: MessageKey, params?: Record<string, string | number>): string {
  const template = catalogs[locale][key];
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (placeholder, name: string) =>
    name in params ? String(params[name]) : placeholder,
  );
}

/** Looks up `<prefix>.<value>` for server-provided enums (statuses, kinds, event types);
 * unknown values fall back to the raw value so a new backend value never renders blank. */
export function tEnum(
  prefix: string,
  value: string | null | undefined,
  params?: Record<string, string | number>,
): string {
  if (!value) return "—";
  const messages = catalogs[locale] as Record<string, string>;
  const template = messages[`${prefix}.${value}`];
  if (template === undefined) return value;
  return params
    ? template.replace(/\{(\w+)\}/g, (p, name: string) => (name in params ? String(params[name]) : p))
    : template;
}

/** Translates a backend `error.code` (or client-side `network`). */
export function tError(code: string | undefined): string {
  const key = `errors.${code}`;
  const messages = catalogs[locale] as Record<string, string>;
  return code !== undefined && key in messages ? messages[key] : catalogs[locale]["errors.unknown"];
}

export function formatDate(
  value: Date | string | number,
  options?: Intl.DateTimeFormatOptions,
): string {
  return new Intl.DateTimeFormat(DEFAULT_LOCALE, options).format(new Date(value));
}

export function formatNumber(value: number, options?: Intl.NumberFormatOptions): string {
  return new Intl.NumberFormat(DEFAULT_LOCALE, options).format(value);
}
