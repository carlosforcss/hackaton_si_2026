import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { formatNumber, t, tEnum } from "../../i18n";
import { fetchCaseTypes, type CaseType } from "../../lib/cases";
import { useMe } from "../../lib/useMe";
import { Providers } from "../Providers";
import { AppShell } from "../shell/AppShell";
import { PageHeader } from "../shell/PageHeader";
import { Button, EmptyState, Input, Table, type TableColumn } from "../ui";

export default function FlowsPage() {
  return (
    <Providers>
      <AppShell>
        <FlowsContent />
      </AppShell>
    </Providers>
  );
}

/** The designer opens the draft version when there is one, otherwise the published one (read-only). */
function designerId(flow: CaseType): string | undefined {
  const draft = flow.versions.find((version) => version.status === "draft");
  return draft?.id ?? flow.current_version?.id ?? flow.versions[0]?.id;
}

function medianText(days: number | null): string {
  if (days === null) return t("flows.median.none");
  const rounded = Math.max(0.1, Math.round(days * 10) / 10);
  return rounded === 1 ? t("flows.median.one") : t("flows.median.days", { n: formatNumber(rounded, { maximumFractionDigits: 1 }) });
}

const columns: TableColumn<CaseType>[] = [
  { key: "name", header: t("flows.col.name"), width: "minmax(0, 2fr)", mobile: "primary", cell: (flow) => flow.name },
  { key: "category", header: t("flows.col.category"), cell: (flow) => tEnum("resources.category", flow.category) },
  {
    key: "published",
    header: t("flows.col.published"),
    mobile: "status",
    cell: (flow) =>
      flow.current_version ? t("flows.version", { n: flow.current_version.version }) : <span className="ink-3">{t("flows.unpublished")}</span>,
  },
  {
    key: "draft",
    header: t("flows.col.draft"),
    cell: (flow) => {
      const draft = flow.versions.find((version) => version.status === "draft");
      return draft ? t("flows.draftOf", { n: draft.version }) : <span className="ink-3">{t("common.dash")}</span>;
    },
  },
  { key: "open", header: t("flows.col.openCases"), cell: (flow) => <span className="num">{flow.open_cases}</span> },
  { key: "median", header: t("flows.col.median"), cell: (flow) => <span className="num">{medianText(flow.median_completion_days)}</span> },
];

function FlowsContent() {
  const me = useMe();
  const query = useQuery({ queryKey: ["case-types"], queryFn: fetchCaseTypes });
  const [search, setSearch] = useState("");
  const rows = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return (query.data ?? []).filter((flow) => !needle || `${flow.name} ${flow.key}`.toLowerCase().includes(needle));
  }, [query.data, search]);
  const create = (
    <Button variant="primary" href="/flujos/nuevo">
      {t("flows.create")}
    </Button>
  );

  return (
    <div className="res-page">
      <PageHeader title={t("flows.title")} description={t("flows.description")} primary={me.data?.is_admin ? create : undefined} />
      <div className="res-toolbar">
        <div className="res-search">
          <Input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t("flows.search")} aria-label={t("flows.search")} />
        </div>
      </div>
      {query.isError ? (
        <EmptyState title={t("resources.loadError")} action={<Button onClick={() => void query.refetch()}>{t("common.retry")}</Button>} />
      ) : (
        <Table
          label={t("flows.table")}
          rows={rows}
          columns={columns}
          getRowId={(flow) => flow.id}
          loading={query.isLoading}
          onRowClick={(flow) => {
            const id = designerId(flow);
            if (id) window.location.assign(`/flujos/${id}`);
          }}
          empty={
            search.trim() ? (
              <EmptyState title={t("flows.empty.filtered")} />
            ) : (
              <EmptyState title={t("flows.empty")} action={me.data?.is_admin ? create : undefined} />
            )
          }
        />
      )}
    </div>
  );
}
