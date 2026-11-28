import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Archive, ArchiveRestore, Pencil, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { t, tError } from "../../i18n";
import { ApiRequestError } from "../../lib/api";
import {
  archiveDocumentType,
  deleteDocumentType,
  fetchDocumentTypes,
  isDocumentTypeUnused,
  restoreDocumentType,
  type DocumentType,
} from "../../lib/documentTypes";
import { toast } from "../../lib/toast";
import { useMe } from "../../lib/useMe";
import { Providers } from "../Providers";
import { AppShell } from "../shell/AppShell";
import { PageHeader } from "../shell/PageHeader";
import { Button, Dialog, EmptyState, IconButton, Input, SegmentedControl, StatusBadge, Table, type TableColumn } from "../ui";
import { DocumentTypeSheet } from "./DocumentTypeSheet";

type Filter = "all" | "active" | "archived";
type Confirm = { action: "archive" | "delete"; item: DocumentType };

function validityText(item: DocumentType): string[] {
  const lines: string[] = [];
  if (item.max_age_days) lines.push(t("documents.validity.maxAge", { days: item.max_age_days }));
  if (item.has_expiry) lines.push(t("documents.validity.expiry"));
  return lines.length > 0 ? lines : [t("documents.validity.none")];
}

function appliesToText(item: DocumentType): string {
  return item.applies_to.length > 1 ? t("documents.appliesTo.both") : t(`resources.kind.${item.applies_to[0] ?? "individual"}`);
}

function usageText(item: DocumentType): string {
  if (item.used_in_case_types > 0) {
    return item.used_in_case_types === 1 ? t("documents.usage.flowsOne") : t("documents.usage.flowsMany", { n: item.used_in_case_types });
  }
  if (item.used_in_cases > 0) {
    return item.used_in_cases === 1 ? t("documents.usage.casesOne") : t("documents.usage.casesMany", { n: item.used_in_cases });
  }
  return t("documents.usage.none");
}

function archiveBody(item: DocumentType): string {
  if (item.used_in_case_types > 0) {
    return item.used_in_case_types === 1
      ? t("documents.archive.usedFlowsOne")
      : t("documents.archive.usedFlows", { n: item.used_in_case_types });
  }
  return item.used_in_cases > 0 ? t("documents.archive.usedCases") : t("documents.archive.unused");
}

export default function DocumentsPage() {
  return (
    <Providers>
      <AppShell>
        <DocumentsContent />
      </AppShell>
    </Providers>
  );
}

function DocumentsContent() {
  const client = useQueryClient();
  const me = useMe();
  const isAdmin = me.data?.is_admin === true;
  const query = useQuery({ queryKey: ["document-types"], queryFn: fetchDocumentTypes });
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("active");
  const [sheet, setSheet] = useState<{ editing: DocumentType | null } | null>(null);
  const [confirm, setConfirm] = useState<Confirm | null>(null);

  const rows = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return (query.data ?? []).filter((item) => {
      if (filter === "active" && item.archived_at) return false;
      if (filter === "archived" && !item.archived_at) return false;
      return !needle || `${item.name} ${item.key} ${item.description}`.toLowerCase().includes(needle);
    });
  }, [query.data, search, filter]);

  const change = useMutation({
    mutationFn: async ({ action, item }: Confirm | { action: "restore"; item: DocumentType }) => {
      if (action === "archive") await archiveDocumentType(item.key);
      else if (action === "restore") await restoreDocumentType(item.key);
      else await deleteDocumentType(item.key);
      return action;
    },
    onSuccess: async (action) => {
      await client.invalidateQueries({ queryKey: ["document-types"] });
      toast({ title: t(`documents.toast.${action === "archive" ? "archived" : action === "restore" ? "restored" : "deleted"}`) });
      setConfirm(null);
    },
    onError: (error) => {
      toast({ title: tError(error instanceof ApiRequestError ? error.code : undefined) });
      setConfirm(null);
    },
  });

  const columns: TableColumn<DocumentType>[] = [
    {
      key: "name",
      header: t("documents.col.name"),
      width: "minmax(0, 2fr)",
      mobile: "primary",
      cell: (item) => (
        <span className="res-name">
          <span>{item.name}</span>
          {item.description && <span className="res-name-sub">{item.description}</span>}
        </span>
      ),
    },
    { key: "applies", header: t("documents.col.appliesTo"), cell: appliesToText },
    { key: "owner", header: t("documents.col.owner"), cell: (item) => t(`documents.owner.${item.ownership}`) },
    {
      key: "validity",
      header: t("documents.col.validity"),
      width: "minmax(0, 1.4fr)",
      cell: (item) => (
        <span className="res-name">
          {validityText(item).map((line) => (
            <span key={line}>{line}</span>
          ))}
        </span>
      ),
    },
    {
      key: "usage",
      header: t("documents.col.usage"),
      mobile: "status",
      cell: (item) => (
        <span className="row-wrap">
          <span>{usageText(item)}</span>
          {item.archived_at && <StatusBadge kind="flow" value="archived" label={t("documents.archived")} />}
        </span>
      ),
    },
  ];

  function rowActions(item: DocumentType) {
    return (
      <>
        <IconButton icon={Pencil} label={t("documents.action.edit", { name: item.name })} size="compact" onClick={() => setSheet({ editing: item })} />
        {item.archived_at ? (
          <IconButton
            icon={ArchiveRestore}
            label={t("documents.action.restore", { name: item.name })}
            size="compact"
            onClick={() => change.mutate({ action: "restore", item })}
          />
        ) : (
          <IconButton icon={Archive} label={t("documents.action.archive", { name: item.name })} size="compact" onClick={() => setConfirm({ action: "archive", item })} />
        )}
        {isDocumentTypeUnused(item) && (
          <IconButton icon={Trash2} label={t("documents.action.delete", { name: item.name })} size="compact" onClick={() => setConfirm({ action: "delete", item })} />
        )}
      </>
    );
  }

  const emptyKey = filter === "archived" && search.trim() === "" ? "documents.empty.archived" : "documents.empty.filtered";

  return (
    <div className="res-page">
      <PageHeader
        title={t("documents.title")}
        description={t("documents.description")}
        primary={isAdmin ? <Button variant="primary" onClick={() => setSheet({ editing: null })}>{t("documents.new")}</Button> : undefined}
      />
      <div className="res-toolbar">
        <div className="res-search">
          <Input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t("documents.search")} aria-label={t("documents.search")} />
        </div>
        <SegmentedControl<Filter>
          label={t("documents.filter.label")}
          value={filter}
          onValueChange={setFilter}
          options={[
            { value: "all", label: t("documents.filter.all") },
            { value: "active", label: t("documents.filter.active") },
            { value: "archived", label: t("documents.filter.archived") },
          ]}
        />
      </div>
      {query.isError ? (
        <EmptyState title={t("resources.loadError")} action={<Button onClick={() => void query.refetch()}>{t("common.retry")}</Button>} />
      ) : (
        <Table
          label={t("documents.table")}
          rows={rows}
          columns={columns}
          getRowId={(item) => item.id}
          loading={query.isLoading}
          onRowClick={isAdmin ? (item) => setSheet({ editing: item }) : undefined}
          rowActions={isAdmin ? rowActions : undefined}
          empty={<EmptyState title={t(emptyKey)} />}
        />
      )}
      <DocumentTypeSheet
        key={sheet?.editing?.key ?? "new"}
        open={sheet !== null}
        onOpenChange={(open) => !open && setSheet(null)}
        editing={sheet?.editing ?? null}
      />
      <Dialog
        open={confirm !== null}
        onOpenChange={(open) => !open && setConfirm(null)}
        title={
          confirm?.action === "delete"
            ? t("documents.delete.title", { name: confirm.item.name })
            : t("documents.archive.title", { name: confirm?.item.name ?? "" })
        }
        description={confirm ? (confirm.action === "delete" ? t("documents.delete.body") : archiveBody(confirm.item)) : undefined}
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirm(null)}>
              {t("resources.cancel")}
            </Button>
            <Button
              variant={confirm?.action === "delete" ? "danger" : "primary"}
              loading={change.isPending}
              onClick={() => confirm && change.mutate(confirm)}
            >
              {confirm?.action === "delete" ? t("documents.delete.confirm") : t("documents.archive.confirm")}
            </Button>
          </>
        }
      />
    </div>
  );
}
