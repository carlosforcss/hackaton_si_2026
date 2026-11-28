import { t } from "../i18n";

/** Calendar-day arithmetic in local time; ISO keys are `YYYY-MM-DD`. */

const ISO = /^(\d{4})-(\d{2})-(\d{2})/;

export function isoKey(date: Date): string {
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${m}-${d}`;
}

/** Local midnight of a Date or ISO string (date-only strings are calendar dates and never shift). */
export function startOfDay(value: Date | string): Date {
  if (typeof value === "string") {
    const match = ISO.exec(value);
    if (match && value.length === 10) return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    const parsed = new Date(value);
    return new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
  }
  return new Date(value.getFullYear(), value.getMonth(), value.getDate());
}

function nthMonday(year: number, month: number, n: number): Date {
  const first = new Date(year, month, 1);
  const offset = (8 - first.getDay()) % 7; // days until the first Monday
  return new Date(year, month, 1 + offset + (n - 1) * 7);
}

/** Mexican federal holidays (Ley Federal del Trabajo, art. 74) of `year`. */
export function federalHolidays(year: number): Date[] {
  const days = [
    new Date(year, 0, 1),
    nthMonday(year, 1, 1),
    nthMonday(year, 2, 3),
    new Date(year, 4, 1),
    new Date(year, 8, 16),
    nthMonday(year, 10, 3),
    new Date(year, 11, 25),
  ];
  // Transmisión del Poder Ejecutivo Federal: every sixth year from 2024.
  if ((year - 2024) % 6 === 0) days.push(new Date(year, 9, 1));
  return days.sort((a, b) => a.getTime() - b.getTime());
}

function holidaySet(from: Date, to: Date, extra: readonly string[]): Set<string> {
  const keys = new Set<string>(extra);
  const first = Math.min(from.getFullYear(), to.getFullYear());
  const last = Math.max(from.getFullYear(), to.getFullYear());
  for (let year = first; year <= last; year++) federalHolidays(year).forEach((d) => keys.add(isoKey(d)));
  return keys;
}

export type SkippedDay = { date: Date; kind: "weekend" | "holiday" };

function walk(low: Date, high: Date, extra: readonly string[], visit: (day: Date, skipped: SkippedDay["kind"] | null) => void) {
  const holidays = holidaySet(low, high, extra);
  for (let day = new Date(low.getFullYear(), low.getMonth(), low.getDate() + 1); day <= high; day = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1)) {
    const weekday = day.getDay();
    if (weekday === 0 || weekday === 6) visit(day, "weekend");
    else if (holidays.has(isoKey(day))) visit(day, "holiday");
    else visit(day, null);
  }
}

/** Business days in `(from, to]`. Negative when `to` is before `from` (days overdue). */
export function businessDaysUntil(from: Date | string, to: Date | string, extra: readonly string[] = []): number {
  const a = startOfDay(from);
  const b = startOfDay(to);
  if (a.getTime() === b.getTime()) return 0;
  const sign = b > a ? 1 : -1;
  const [low, high] = sign === 1 ? [a, b] : [b, a];
  let count = 0;
  walk(low, high, extra, (_day, skipped) => {
    if (!skipped) count++;
  });
  return sign * count;
}

/** Weekend days and holidays in `(from, to]`, chronological (empty when `to` is not after `from`). */
export function skippedDays(from: Date | string, to: Date | string, extra: readonly string[] = []): SkippedDay[] {
  const a = startOfDay(from);
  const b = startOfDay(to);
  const out: SkippedDay[] = [];
  if (b <= a) return out;
  walk(a, b, extra, (day, skipped) => {
    if (skipped) out.push({ date: day, kind: skipped });
  });
  return out;
}

const WEEKDAY = new Intl.DateTimeFormat("es-MX", { weekday: "long" });
const DAY = new Intl.DateTimeFormat("es-MX", { day: "numeric" });
const MONTH = new Intl.DateTimeFormat("es-MX", { month: "long" });

/** `miércoles 3 de diciembre` */
export function formatWeekdayDate(date: Date): string {
  return `${WEEKDAY.format(date)} ${DAY.format(date)} de ${MONTH.format(date)}`;
}

export type DueInfo = {
  /** Business days left (negative when overdue). */
  days: number;
  overdue: boolean;
  /** `Vence en 3 días hábiles (miércoles 3 de diciembre)`, or `Vencido`. */
  text: string;
  /** Skipped days as display strings: weekday names for weekends (deduplicated), full dates for holidays. */
  skipped: string[];
};

export function formatDue(due: Date | string, from: Date | string, extra: readonly string[] = []): DueInfo {
  const dueDay = startOfDay(due);
  const fromDay = startOfDay(from);
  const date = formatWeekdayDate(dueDay);
  const days = businessDaysUntil(fromDay, dueDay, extra);
  const overdue = dueDay < fromDay;
  const names: string[] = [];
  for (const { date: day, kind } of skippedDays(fromDay, dueDay, extra)) {
    const label = kind === "weekend" ? WEEKDAY.format(day) : formatWeekdayDate(day);
    if (!names.includes(label)) names.push(label);
  }
  let text: string;
  if (overdue) text = t("moments.dias.overdue");
  else if (dueDay.getTime() === fromDay.getTime()) text = t("moments.dias.today", { date });
  else if (days === 0) text = t("moments.dias.on", { date });
  else if (days === 1) text = t("moments.dias.inOne", { date });
  else text = t("moments.dias.in", { n: days, date });
  return { days, overdue, text, skipped: names };
}
