import { useEffect, useState } from "react";
import { t } from "../../i18n";
import { formatDue } from "../../lib/businessDays";
import { useOrgHolidays } from "../../mocks/holidays";
import { Tooltip } from "../ui/Tooltip";

type Props = {
  due: string | Date;
  /** Reference day; defaults to today. */
  from?: Date;
  /** ISO dates (`YYYY-MM-DD`) skipped on top of the federal and organization holidays. */
  extraHolidays?: string[];
};

/** Due date counted in días hábiles: "Vence en 3 días hábiles (miércoles 3 de diciembre)", skipped days in a tooltip. */
export function DiasHabiles({ due, from, extraHolidays }: Props) {
  const org = useOrgHolidays();
  // "Today" only exists on the client; pages are prerendered, so wait for mount to avoid a hydration mismatch.
  const [today, setToday] = useState<Date | undefined>(from);
  useEffect(() => setToday(from ?? new Date()), [from]);

  if (!today) return <span className="dias dias--pending">{t("common.dash")}</span>;

  const extra = [...org.map((h) => h.date), ...(extraHolidays ?? [])];
  const info = formatDue(due, today, extra);

  if (info.overdue) return <span className="dias dias--overdue">{info.text}</span>;
  if (info.skipped.length === 0) return <span className="dias num">{info.text}</span>;
  return (
    <Tooltip content={t("moments.dias.skipped", { days: info.skipped.join(", ") })}>
      <span className="dias dias--hint num" tabIndex={0}>
        {info.text}
      </span>
    </Tooltip>
  );
}
