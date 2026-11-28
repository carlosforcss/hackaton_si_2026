import { useEffect, useMemo, useState, type ReactNode } from "react";
import { t } from "../../i18n";
import type { CaseDetail, CaseEvent } from "../../lib/cases";
import { formatDateLong, formatDateUi } from "../../lib/format";
import { nextAction } from "../../lib/nextAction";
import { usePresenceHeartbeat } from "../../lib/presence";
import { addRecent } from "../../lib/recents";
import { pathSegment } from "../../lib/route";
import { useMe } from "../../lib/useMe";
import type { PresenceSection } from "../../mocks/presence";
import { errorText } from "../errorMessage";
import { StickyFicha } from "../domain/Ficha";
import { assigneeLabel } from "../domain/StepCard";
import { Foliado } from "../moments/Foliado";
import { DiasHabiles } from "../moments/DiasHabiles";
import { Presencia } from "../moments/Presencia";
import { Providers } from "../Providers";
import { InviteSheet } from "../resources/InviteSheet";
import { AppShell } from "../shell/AppShell";
import { INVITE_EVENT } from "../shell/nav";
import { Button, EmptyState, Identifier, Sheet, Skeleton, Tabs } from "../ui";
import BitacoraTab from "./case/BitacoraTab";
import { ConstanciaView } from "./case/ConstanciaView";
import DatosTab from "./case/DatosTab";
import DocumentosTab from "./case/DocumentosTab";
import PasosTab from "./case/PasosTab";
import { useCaseBundle } from "./case/useCaseBundle";

type Tab = PresenceSection;

const TABS: Tab[] = ["steps", "documents", "data", "log"];

export default function CaseDetailPage() {
  return (
    <Providers>
      <AppShell width="list">
        <CaseDetailContent />
      </AppShell>
    </Providers>
  );
}

function BackLink() {
  return (
    <Button href="/expedientes" variant="link">
      {t("cd.back")}
    </Button>
  );
}

/** What comes next, as the line under the ficha: "Dictamen del comité, Comité de crédito. Vence en 3 días hábiles (…)". */
function nextLine(detail: CaseDetail, events: CaseEvent[]): ReactNode {
  const partyRoleLabels = Object.fromEntries(detail.parties.map((party) => [party.role, party.role_label]));
  const next = nextAction(detail, events[events.length - 1]?.occurred_at ?? null);
  if (next.kind === "none") return t("cd.next.none");
  if (next.kind === "closed") {
    if (next.status === "cancelled") return t("cd.next.cancelled");
    if (next.status === "rejected") return t("cd.next.rejected");
    return next.at ? t("cd.next.completed", { date: formatDateLong(next.at) }) : t("cd.next.completedNoDate");
  }
  const { step } = next;
  const text = t(next.waiting ? "cd.next.waiting" : "cd.next.step", {
    step: step.name,
    who: assigneeLabel(step.assignee, partyRoleLabels),
  });
  return (
    <>
      {text}
      {step.due_at && (
        <>
          {". "}
          <DiasHabiles due={step.due_at} />
        </>
      )}
    </>
  );
}

function CaseDetailContent() {
  const me = useMe();
  const [id, setId] = useState<string | null | undefined>(undefined);
  const [tab, setTab] = useState<Tab>("steps");
  const [focusStep, setFocusStep] = useState<string | undefined>(undefined);
  const [folioPlay, setFolioPlay] = useState(0);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [closureOpen, setClosureOpen] = useState(false);
  const data = useCaseBundle(id ?? null);
  const { detail, events } = data;

  useEffect(() => {
    setId(pathSegment(1) ?? null);
    const hash = window.location.hash;
    if (hash.startsWith("#paso-")) setFocusStep(decodeURIComponent(hash.slice("#paso-".length)));
  }, []);

  usePresenceHeartbeat(id ?? undefined, tab);

  // "Invitar participante" from the command palette.
  useEffect(() => {
    const open = () => setInviteOpen(true);
    window.addEventListener(INVITE_EVENT, open);
    return () => window.removeEventListener(INVITE_EVENT, open);
  }, []);

  const loaded = detail !== undefined;
  const folio = detail?.folio;
  const title = detail?.title;

  useEffect(() => {
    if (!id || !folio) return;
    addRecent({ kind: "case", id, label: `${folio} ${title ?? ""}`.trim(), href: `/expedientes/${id}` });
  }, [id, folio, title]);

  // The folio roll plays once, right after opening the expediente (`?nuevo=1`), and the parameter is dropped.
  useEffect(() => {
    if (!id || !loaded) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("nuevo") !== "1") return;
    const key = `folio-played:${id}`;
    if (!sessionStorage.getItem(key)) {
      sessionStorage.setItem(key, "1");
      setFolioPlay(1);
    }
    params.delete("nuevo");
    const query = params.toString();
    window.history.replaceState(null, "", `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`);
  }, [id, loaded]);

  const next = useMemo(() => (detail && events ? nextLine(detail, events) : null), [detail, events]);

  if (id === null) {
    return <EmptyState title={errorText("case.not_found")} action={<BackLink />} />;
  }

  if (data.error && !detail) {
    return (
      <EmptyState
        title={errorText(data.error)}
        action={
          <Button variant="secondary" onClick={() => void data.refetch()}>
            {t("cd.retry")}
          </Button>
        }
        secondary={<BackLink />}
      />
    );
  }

  if (!detail || !events) {
    return (
      <div className="case-page" aria-busy="true" aria-label={t("cd.loading")}>
        <Skeleton height={200} />
        <div className="case-tabs">
          <Skeleton height={320} />
        </div>
      </div>
    );
  }

  const titular = detail.parties.find((party) => party.is_primary);
  const done = detail.steps.filter((step) => step.status === "completed" || step.status === "skipped").length;
  const contacts = detail.parties
    .flatMap((party) => party.contacts)
    .filter((contact, index, all) => all.findIndex((other) => other.id === contact.id) === index);
  const completed = detail.status === "completed";

  const meta = [
    {
      label: t("cd.meta.folio"),
      value: folioPlay > 0 ? <Foliado folio={detail.folio} play={folioPlay} /> : <Identifier value={detail.folio} />,
    },
    { label: t("cd.meta.titular"), value: titular?.legal_name ?? t("common.dash") },
    { label: t("cd.meta.taxId"), value: titular?.tax_id ? <Identifier value={titular.tax_id} /> : t("common.dash") },
    { label: t("cd.meta.manager"), value: detail.manager?.full_name ?? t("common.dash") },
    { label: t("cd.meta.opened"), value: formatDateUi(detail.opened_at) },
    { label: t("cd.meta.due"), value: formatDateUi(detail.due_at) },
    { label: t("cd.meta.progress"), value: t("cd.progress", { done, total: detail.steps.length }) },
  ];

  return (
    <div className="case-page">
      <div className="case-toolbar">
        <BackLink />
        <span className="spacer" />
        <Button onClick={() => setInviteOpen(true)}>{t("cd.actions.invite")}</Button>
        {completed && (
          <Button variant="primary" onClick={() => setClosureOpen(true)}>
            {t("cd.actions.closure")}
          </Button>
        )}
      </div>

      <StickyFicha
        flowName={detail.case_type.name}
        flowVersion={detail.case_type.version}
        title={detail.title}
        folio={detail.folio}
        status={detail.status}
        meta={meta}
        next={next}
        presence={<Presencia caseId={detail.id} />}
      />

      <div className="case-tabs">
        <Tabs
          label={t("cd.tabs")}
          value={tab}
          onValueChange={(value) => TABS.includes(value as Tab) && setTab(value as Tab)}
          items={[
            {
              value: "steps",
              label: t("cd.tab.steps"),
              content: <PasosTab detail={detail} onChanged={data.refresh} focusStepKey={focusStep} />,
            },
            {
              value: "documents",
              label: t("cd.tab.documents"),
              content: <DocumentosTab detail={detail} onChanged={data.refresh} />,
            },
            {
              value: "data",
              label: t("cd.tab.data"),
              content: <DatosTab detail={detail} onChanged={data.refresh} userName={me.data?.full_name} />,
            },
            {
              value: "log",
              label: t("cd.tab.log"),
              content: <BitacoraTab detail={detail} events={events} flash={data.flash} />,
            },
          ]}
        />
      </div>

      {/* Always mounted so screen readers announce it; fixed, so it never moves the content. */}
      <div className="case-updates" role="status" aria-live="polite">
        {data.pending > 0 && (
          <button type="button" className="case-updates-bar t-ui" onClick={data.applyUpdates}>
            {data.pending === 1 ? t("cd.updates.one") : t("cd.updates.many", { n: data.pending })}
          </button>
        )}
      </div>

      <InviteSheet
        open={inviteOpen}
        onOpenChange={setInviteOpen}
        contacts={contacts}
        caseOrPartyLabel={t("cd.invite.context", { folio: detail.folio })}
      />

      {closureOpen && (
        <Sheet
          open
          onOpenChange={(open) => !open && setClosureOpen(false)}
          width="full"
          title={t("cd.closure.title")}
          description={t("cd.closure.description")}
        >
          <ConstanciaView kind="closure" detail={detail} events={events} />
        </Sheet>
      )}
    </div>
  );
}
