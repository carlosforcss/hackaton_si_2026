import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { t } from "../../../i18n";
import { verifyCase, type CaseDetail, type CaseEvent } from "../../../lib/cases";
import { actorName, describeEvent } from "../../../lib/describeEvent";
import { formatDateTimeUi } from "../../../lib/format";
import { errorText } from "../../errorMessage";
import { Button, EmptyState, Identifier, Sheet, Skeleton, StatusBadge, Table, type TableColumn } from "../../ui";
import { ConstanciaView, integritySentence } from "./ConstanciaView";

type Props = {
  detail: CaseDetail;
  events: CaseEvent[];
  /** Seqs of rows to flash after the reader applied "N cambios nuevos". */
  flash: number[];
};

function eventColumns(detail: CaseDetail): TableColumn<CaseEvent>[] {
  return [
    { key: "seq", header: t("cd.log.col.seq"), width: "72px", cell: (event) => <span className="num">{event.seq}</span> },
    { key: "date", header: t("cd.log.col.date"), width: "minmax(0, 1fr)", cell: (event) => <span className="num">{formatDateTimeUi(event.occurred_at)}</span> },
    { key: "actor", header: t("cd.log.col.actor"), width: "minmax(0, 1fr)", cell: (event) => actorName(event) },
    { key: "event", header: t("cd.log.col.event"), width: "minmax(0, 2fr)", mobile: "primary", cell: (event) => describeEvent(event, detail) },
    {
      key: "hash",
      header: t("cd.log.col.hash"),
      width: "minmax(0, 1fr)",
      mobile: "identifier",
      cell: (event) => (event.hash ? <Identifier value={event.hash} hash /> : <span className="ink-3">{t("common.dash")}</span>),
    },
  ];
}

/** Chronological record of the case, newest first, with the integrity check. */
export default function BitacoraTab({ detail, events, flash }: Props) {
  const [open, setOpen] = useState(false);
  const columns = useMemo(() => eventColumns(detail), [detail]);
  const rows = useMemo(() => [...events].reverse(), [events]);
  const flashing = useMemo(() => new Set(flash), [flash]);

  return (
    <div className="case-log">
      <div className="case-log-head">
        <p className="t-small ink-2">{t("cd.log.live")}</p>
        <Button onClick={() => setOpen(true)}>{t("cd.log.verify")}</Button>
      </div>
      <Table
        label={t("cd.log.table")}
        rows={rows}
        columns={columns}
        getRowId={(event) => String(event.seq)}
        rowClassName={(event) => (flashing.has(event.seq) ? "case-flash" : undefined)}
        empty={<EmptyState title={t("cd.log.empty")} />}
      />
      {open && <IntegritySheet open={open} onOpenChange={setOpen} detail={detail} events={events} />}
    </div>
  );
}

function IntegritySheet({
  open,
  onOpenChange,
  detail,
  events,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  detail: CaseDetail;
  events: CaseEvent[];
}) {
  const [report, setReport] = useState(false);
  const query = useQuery({
    queryKey: ["case-verify", detail.id],
    queryFn: () => verifyCase(detail.id),
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: false,
  });
  const columns = useMemo(() => eventColumns(detail).filter((column) => ["seq", "event", "hash"].includes(column.key)), [detail]);
  const rows = useMemo(() => [...events].reverse(), [events]);
  const result = query.data;

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      width={report ? "full" : 640}
      title={report ? t("cd.integrity.reportTitle") : t("cd.integrity.title")}
      description={report ? undefined : t("cd.integrity.description")}
    >
      {report && result ? (
        <ConstanciaView kind="integrity" detail={detail} events={events} integrity={result} onBack={() => setReport(false)} />
      ) : (
        <div className="stack-5">
          <div className="case-integrity" role="status" aria-live="polite">
            {query.isPending && (
              <>
                <p className="t-ui ink-2">{t("cd.integrity.checking")}</p>
                <Skeleton height={20} />
              </>
            )}
            {query.isError && (
              <>
                <p className="t-ui case-danger">{errorText(query.error)}</p>
                <div>
                  <Button size="compact" onClick={() => void query.refetch()}>
                    {t("cd.integrity.retry")}
                  </Button>
                </div>
              </>
            )}
            {result && (
              <>
                <p className={`case-integrity-sentence ${result.ok ? "" : "case-danger"}`}>{integritySentence(result)}</p>
                <div>
                  <StatusBadge
                    kind="case"
                    value={result.ok ? "completed" : "rejected"}
                    tone={result.ok ? "success" : "danger"}
                    label={t(result.ok ? "cd.integrity.badge.ok" : "cd.integrity.badge.broken")}
                  />
                </div>
              </>
            )}
          </div>
          <Table
            label={t("cd.integrity.table")}
            rows={rows}
            columns={columns}
            getRowId={(event) => String(event.seq)}
            rowClassName={(event) => (result && !result.ok && result.broken_at === event.seq ? "case-broken" : undefined)}
          />
          <div>
            <Button variant="primary" disabled={!result} onClick={() => setReport(true)}>
              {t("cd.integrity.download")}
            </Button>
          </div>
        </div>
      )}
    </Sheet>
  );
}
