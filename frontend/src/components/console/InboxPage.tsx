import { useQuery } from "@tanstack/react-query";
import { t, type MessageKey } from "../../i18n";
import { fetchInbox, type InboxItem } from "../../lib/cases";
import { useHotkeys } from "../../lib/useHotkeys";
import { DiasHabiles } from "../moments/DiasHabiles";
import { SetupChecklist } from "../onboarding/SetupChecklist";
import { Providers } from "../Providers";
import { AppShell } from "../shell/AppShell";
import { PageHeader } from "../shell/PageHeader";
import { Button, EmptyState, Identifier, StatusBadge, Table, type TableColumn } from "../ui";

type GroupKey = "overdue" | "week" | "later";

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/** Atrasados first, then what is due within seven days, then everything else (including steps without a date). */
function groupItems(items: InboxItem[], now: number): { key: GroupKey; rows: InboxItem[] }[] {
  const groups: Record<GroupKey, InboxItem[]> = { overdue: [], week: [], later: [] };
  for (const item of items) {
    if (item.due_state === "overdue") groups.overdue.push(item);
    else if (item.due_at && new Date(item.due_at).getTime() - now <= WEEK_MS) groups.week.push(item);
    else groups.later.push(item);
  }
  return (["overdue", "week", "later"] as const).filter((key) => groups[key].length > 0).map((key) => ({ key, rows: groups[key] }));
}

export default function InboxPage() {
  return (
    <Providers>
      <AppShell width="list">
        <InboxContent />
      </AppShell>
    </Providers>
  );
}

const COLUMNS: TableColumn<InboxItem>[] = [
  {
    key: "case",
    header: t("inbox.col.case"),
    width: "minmax(0, 2fr)",
    mobile: "primary",
    cell: (item) => (
      <div className="con-stack">
        <Identifier value={item.folio} />
        <span className="con-primary">{item.title}</span>
      </div>
    ),
  },
  {
    key: "next",
    header: t("inbox.col.next"),
    width: "minmax(0, 2fr)",
    mobile: "identifier",
    cell: (item) => (
      <div className="con-stack">
        <span className="con-primary">{item.step_name}</span>
        <span className="con-sub">{t(item.action === "review" ? "inbox.action.review" : "inbox.action.execute")}</span>
        <span className="con-sub">{item.due_at ? <DiasHabiles due={item.due_at} /> : t("inbox.noDue")}</span>
      </div>
    ),
  },
  { key: "titular", header: t("inbox.col.titular"), cell: (item) => item.titular ?? t("common.dash") },
  { key: "status", header: t("inbox.col.status"), mobile: "status", cell: (item) => <StatusBadge kind="step" value={item.status} /> },
];

function openItem(item: InboxItem) {
  window.location.assign(`/expedientes/${item.case_id}#paso-${item.step_key}`);
}

function InboxContent() {
  const query = useQuery({ queryKey: ["inbox"], queryFn: fetchInbox });

  // J/K walk the rows across all groups; Enter on a focused row is handled by the table.
  useHotkeys({
    j: (event) => moveFocus(event, 1),
    k: (event) => moveFocus(event, -1),
  });

  const items = query.data ?? [];

  return (
    <div className="con-page">
      <PageHeader title={t("inbox.title")} description={t("inbox.description")} />
      <SetupChecklist />
      {query.isError ? (
        <EmptyState title={t("inbox.loadError")} action={<Button onClick={() => void query.refetch()}>{t("common.retry")}</Button>} />
      ) : query.isLoading ? (
        <Table label={t("inbox.table")} rows={[]} columns={COLUMNS} getRowId={(item) => item.step_id} loading />
      ) : items.length === 0 ? (
        <EmptyState title={t("inbox.empty")} action={<Button href="/expedientes">{t("inbox.empty.action")}</Button>} />
      ) : (
        groupItems(items, Date.now()).map((group) => (
          <section key={group.key} className="con-group" data-group={group.key} aria-labelledby={`inbox-${group.key}`}>
            <h2 id={`inbox-${group.key}`} className="t-h2 con-group-title">
              {t(`inbox.group.${group.key}` as MessageKey)}
              <span className="t-ui num con-group-count">{group.rows.length}</span>
            </h2>
            <Table
              label={t(`inbox.group.${group.key}` as MessageKey)}
              rows={group.rows}
              columns={COLUMNS}
              getRowId={(item) => item.step_id}
              onRowClick={openItem}
            />
          </section>
        ))
      )}
    </div>
  );
}

function moveFocus(event: KeyboardEvent, delta: 1 | -1) {
  const rows = Array.from(document.querySelectorAll<HTMLElement>(".con-page [data-row]"));
  if (rows.length === 0) return;
  const current = rows.indexOf((document.activeElement as HTMLElement | null)?.closest<HTMLElement>("[data-row]") as HTMLElement);
  const target = current === -1 ? (delta === 1 ? 0 : rows.length - 1) : Math.min(rows.length - 1, Math.max(0, current + delta));
  event.preventDefault();
  rows[target].focus();
  rows[target].scrollIntoView({ block: "nearest" });
}
