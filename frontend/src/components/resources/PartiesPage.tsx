import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { t } from "../../i18n";
import type { Party } from "../../lib/cases";
import { fetchPartyList } from "../../lib/parties";
import { SAMPLE_PARTY } from "../../mocks/partySample";
import { Providers } from "../Providers";
import { AppShell } from "../shell/AppShell";
import { PageHeader } from "../shell/PageHeader";
import { Button, EmptyState, Identifier, Input, RelativeTime, Table, type TableColumn } from "../ui";
import { NewPartySheet, type PartyDraft } from "./NewPartySheet";
import { useDebounced } from "./useDebounced";

export default function PartiesPage() {
  return (
    <Providers>
      <AppShell>
        <PartiesContent />
      </AppShell>
    </Providers>
  );
}

function PartiesContent() {
  const [search, setSearch] = useState("");
  const q = useDebounced(search);
  const [sheet, setSheet] = useState<{ initial?: PartyDraft } | null>(null);
  const query = useQuery({ queryKey: ["parties", q], queryFn: () => fetchPartyList(q), placeholderData: (previous) => previous });

  const columns: TableColumn<Party>[] = [
    { key: "name", header: t("parties.col.name"), width: "minmax(0, 2fr)", mobile: "primary", cell: (party) => party.legal_name },
    {
      key: "taxId",
      header: t("parties.col.taxId"),
      mobile: "identifier",
      cell: (party) => (party.tax_id ? <Identifier value={party.tax_id} /> : <span className="ink-3">{t("common.dash")}</span>),
    },
    { key: "kind", header: t("parties.col.kind"), mobile: "status", cell: (party) => t(`resources.kind.${party.kind}`) },
    { key: "open", header: t("parties.col.openCases"), cell: (party) => <span className="num">{party.open_cases ?? 0}</span> },
    { key: "last", header: t("parties.col.lastActivity"), cell: (party) => <RelativeTime value={party.last_activity} /> },
  ];

  const items = query.data ?? [];
  const searching = q.trim() !== "";

  return (
    <div className="res-page">
      <PageHeader
        title={t("parties.title")}
        description={t("parties.description")}
        primary={
          <Button variant="primary" onClick={() => setSheet({})}>
            {t("parties.new")}
          </Button>
        }
      />
      <div className="res-toolbar">
        <div className="res-search">
          <Input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t("parties.search")} aria-label={t("parties.search")} />
        </div>
      </div>
      {query.isError ? (
        <EmptyState title={t("resources.loadError")} action={<Button onClick={() => void query.refetch()}>{t("common.retry")}</Button>} />
      ) : (
        <Table
          label={t("parties.table")}
          rows={items}
          columns={columns}
          getRowId={(party) => party.id}
          loading={query.isLoading}
          onRowClick={(party) => window.location.assign(`/partes/${party.id}`)}
          empty={
            searching ? (
              <EmptyState title={t("parties.empty.filtered")} />
            ) : (
              <EmptyState
                title={t("parties.empty")}
                action={
                  <Button variant="primary" onClick={() => setSheet({})}>
                    {t("parties.new")}
                  </Button>
                }
                secondary={
                  <Button variant="ghost" onClick={() => setSheet({ initial: SAMPLE_PARTY })}>
                    {t("parties.empty.sample")}
                  </Button>
                }
              />
            )
          }
        />
      )}
      <NewPartySheet open={sheet !== null} onOpenChange={(open) => !open && setSheet(null)} initial={sheet?.initial} />
    </div>
  );
}
