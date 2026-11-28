import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { t } from "../../i18n";
import { ApiRequestError } from "../../lib/api";
import type { CaseDetail, CaseEvent } from "../../lib/cases";
import { formatDateTimeUi, formatDateUi } from "../../lib/format";
import { fetchPartyDetail, type PartyCase, type PartyDetail as PartyDetailData, type PartyDocument } from "../../lib/parties";
import { pathSegment } from "../../lib/route";
import { actorName, describeEvent } from "../../lib/describeEvent";
import { Ficha } from "../domain/Ficha";
import { Providers } from "../Providers";
import { AppShell } from "../shell/AppShell";
import { Button, Chip, EmptyState, Identifier, Skeleton, StatusBadge, Table, type TableColumn } from "../ui";
import { InviteSheet } from "./InviteSheet";

const SOON_DAYS = 30;

export default function PartyDetail() {
  return (
    <Providers>
      <AppShell>
        <PartyDetailContent />
      </AppShell>
    </Providers>
  );
}

function daysUntil(date: string): number {
  return Math.ceil((new Date(date).getTime() - Date.now()) / 86_400_000);
}

function Validity({ doc }: { doc: PartyDocument }) {
  if (doc.expires_at) {
    const days = daysUntil(doc.expires_at);
    if (days < 0) return <span style={{ color: "var(--danger)" }}>{t("party.validity.expired")}</span>;
    const text = t("party.validity.until", { date: formatDateUi(doc.expires_at) });
    return days <= SOON_DAYS ? <span style={{ color: "var(--warning)" }}>{text}</span> : <span>{text}</span>;
  }
  if (doc.issued_at) return <span>{t("party.validity.issued", { date: formatDateUi(doc.issued_at) })}</span>;
  return <span className="ink-3">{t("party.validity.none")}</span>;
}

const documentColumns: TableColumn<PartyDocument>[] = [
  {
    key: "document",
    header: t("party.documents.col.document"),
    width: "minmax(0, 2fr)",
    mobile: "primary",
    cell: (doc) => (
      <span className="res-name">
        <span>{doc.label}</span>
        <span className="res-name-sub">{doc.document_type_name}</span>
      </span>
    ),
  },
  {
    key: "status",
    header: t("party.documents.col.status"),
    mobile: "status",
    cell: (doc) => (
      <span className="row-wrap">
        <StatusBadge kind="document" value={doc.status} />
        {doc.reusable && <StatusBadge kind="document" value="valid" tone="brand" label={t("party.documents.reusable")} />}
      </span>
    ),
  },
  { key: "validity", header: t("party.documents.col.validity"), cell: (doc) => <Validity doc={doc} /> },
  {
    key: "origin",
    header: t("party.documents.col.origin"),
    mobile: "identifier",
    cell: (doc) => (
      <a className="mono" href={`/expedientes/${doc.case_id}`}>
        {doc.folio}
      </a>
    ),
  },
];

const caseColumns: TableColumn<PartyCase>[] = [
  { key: "folio", header: t("party.cases.col.folio"), mobile: "identifier", cell: (item) => <Identifier value={item.folio} /> },
  { key: "title", header: t("party.cases.col.title"), width: "minmax(0, 2fr)", mobile: "primary", cell: (item) => item.title },
  { key: "status", header: t("party.cases.col.status"), mobile: "status", cell: (item) => <StatusBadge kind="case" value={item.status} /> },
  { key: "progress", header: t("party.cases.col.progress"), cell: (item) => <span className="num">{Math.round(item.progress)}%</span> },
  { key: "opened", header: t("party.cases.col.opened"), cell: (item) => formatDateUi(item.opened_at) },
];

/** `describeEvent` resolves subjects through the case detail; a party spans cases, so it gets the labels the party endpoint carries. */
function describeStub(party: PartyDetailData): CaseDetail {
  return {
    documents: party.documents.map((doc) => ({ key: doc.requirement, label: doc.label })),
    steps: [],
    fields: [],
  } as unknown as CaseDetail;
}

function PartyDetailContent() {
  const [id, setId] = useState<string | null>(null);
  const [inviteOpen, setInviteOpen] = useState(false);
  useEffect(() => setId(pathSegment(1) ?? null), []);
  const query = useQuery({ queryKey: ["party", id], queryFn: () => fetchPartyDetail(id as string), enabled: id !== null });
  const party = query.data;
  const stub = useMemo(() => (party ? describeStub(party) : null), [party]);

  if (query.isError) {
    const notFound = query.error instanceof ApiRequestError && query.error.status === 404;
    return (
      <EmptyState
        title={notFound ? t("resources.notFound") : t("party.loadError")}
        action={
          <Button href="/partes" variant="secondary">
            {t("party.back")}
          </Button>
        }
      />
    );
  }

  if (!party || !stub) {
    return (
      <div className="res-page" aria-busy="true">
        <Skeleton height={180} />
        <Skeleton height={240} />
      </div>
    );
  }

  const openCases = party.cases.filter((item) => item.status === "open" || item.status === "on_hold").length;
  const representatives = party.contacts.map((contact) => contact.full_name).join(", ");

  return (
    <div className="res-page">
      <div className="res-toolbar">
        <Button href="/partes" variant="link">
          {t("party.back")}
        </Button>
        <span className="spacer" />
        <Button onClick={() => setInviteOpen(true)}>{t("party.invite")}</Button>
        <Button variant="primary" href={`/expedientes?nuevo=1&party=${party.id}`}>
          {t("party.openCase")}
        </Button>
      </div>
      <Ficha
        eyebrow={t("party.flow")}
        title={party.legal_name}
        badge={<Chip>{t(`resources.kind.${party.kind}`)}</Chip>}
        meta={[
          { label: t("party.meta.taxId"), value: party.tax_id ?? t("common.dash"), mono: true },
          { label: t("party.meta.kind"), value: t(`resources.kind.${party.kind}`) },
          { label: t("party.meta.representatives"), value: representatives || t("party.meta.representativesNone") },
          { label: t("party.meta.openCases"), value: <span className="num">{openCases}</span> },
        ]}
      />

      <section className="res-section">
        <h2 className="t-h2">{t("party.documents.title")}</h2>
        <Table
          label={t("party.documents.table")}
          rows={party.documents}
          columns={documentColumns}
          getRowId={(doc) => `${doc.case_id}:${doc.requirement}`}
          empty={<EmptyState title={t("party.documents.empty")} />}
        />
      </section>

      <section className="res-section">
        <h2 className="t-h2">{t("party.cases.title")}</h2>
        <Table
          label={t("party.cases.table")}
          rows={party.cases}
          columns={caseColumns}
          getRowId={(item) => item.id}
          onRowClick={(item) => window.location.assign(`/expedientes/${item.id}`)}
          empty={<EmptyState title={t("party.cases.empty")} />}
        />
      </section>

      <section className="res-section">
        <h2 className="t-h2">{t("party.history.title")}</h2>
        {party.events.length === 0 ? (
          <EmptyState title={t("party.history.empty")} />
        ) : (
          <ol className="res-history">
            {party.events.map((event) => {
              const asCaseEvent: CaseEvent = {
                seq: event.seq,
                occurred_at: event.occurred_at,
                actor_type: event.actor_name ? "user" : "system",
                actor_name: event.actor_name,
                event_type: event.event_type,
                payload: event.payload,
                step_key: null,
              };
              return (
                <li key={`${event.case_id}:${event.seq}`} className="res-history-item">
                  <time className="res-history-when num" dateTime={event.occurred_at}>
                    {formatDateTimeUi(event.occurred_at)}
                  </time>
                  <div className="res-history-what">
                    <span>{describeEvent(asCaseEvent, stub)}</span>
                    <span className="res-name-sub">
                      {t("party.history.actor", { actor: actorName(asCaseEvent), folio: event.folio })}
                    </span>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </section>

      <InviteSheet
        open={inviteOpen}
        onOpenChange={setInviteOpen}
        contacts={party.contacts}
        caseOrPartyLabel={t("party.invite.context", { name: party.legal_name })}
      />
    </div>
  );
}
