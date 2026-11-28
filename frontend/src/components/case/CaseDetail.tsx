import { useCallback, useEffect, useState } from "react";
import { t, tEnum } from "../../i18n";
import { fetchMe } from "../../lib/auth";
import {
  fetchCase,
  fetchEvents,
  verifyCase,
  type CaseDetail as Detail,
  type CaseEvent,
} from "../../lib/cases";
import { dateOnly } from "../../lib/format";
import { pathSegment } from "../../lib/route";
import { SIGN_IN_PATH } from "../shell/nav";
import { Alert, ProgressBar, StatusBadge } from "../common";
import { errorText } from "../errorMessage";
import DocumentsPanel from "./DocumentsPanel";
import EventsPanel, { type Integrity } from "./EventsPanel";
import FieldsPanel from "./FieldsPanel";
import StepsPanel from "./StepsPanel";

const REFRESH_MS = 8000;
type Tab = "steps" | "documents" | "data";

export default function CaseDetail({ caseId: caseIdProp }: { caseId?: string } = {}) {
  // undefined until mounted: the page is prerendered, so `window` is not available yet.
  const [caseId, setCaseId] = useState<string | null | undefined>(undefined);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [events, setEvents] = useState<CaseEvent[]>([]);
  const [integrity, setIntegrity] = useState<Integrity>(null);
  const [verifying, setVerifying] = useState(false);
  const [tab, setTab] = useState<Tab>("steps");
  const [error, setError] = useState<string | null>(null);

  const verify = useCallback(async () => {
    if (!caseId) return;
    setVerifying(true);
    try {
      setIntegrity(await verifyCase(caseId));
    } catch (err) {
      setError(errorText(err));
    } finally {
      setVerifying(false);
    }
  }, [caseId]);

  const refresh = useCallback(async () => {
    if (!caseId) return;
    try {
      const [nextDetail, nextEvents] = await Promise.all([fetchCase(caseId), fetchEvents(caseId)]);
      setDetail(nextDetail);
      setEvents(nextEvents);
      setIntegrity(await verifyCase(caseId));
      setError(null);
    } catch (err) {
      setError(errorText(err));
    }
  }, [caseId]);

  useEffect(() => {
    setCaseId(caseIdProp ?? pathSegment(1) ?? null);
  }, [caseIdProp]);

  useEffect(() => {
    if (!caseId) return;
    fetchMe()
      .then((user) => {
        if (user === null) window.location.assign(SIGN_IN_PATH);
        else void refresh();
      })
      .catch((err) => setError(errorText(err)));
  }, [caseId, refresh]);

  useEffect(() => {
    if (!detail) return;
    const timer = setInterval(() => void refresh(), REFRESH_MS);
    return () => clearInterval(timer);
  }, [detail === null, refresh]); // eslint-disable-line react-hooks/exhaustive-deps

  if (caseId === undefined) return <p>{t("case.loading")}</p>;
  if (caseId === null) return <Alert>{errorText("case.not_found")}</Alert>;
  if (!detail) return error ? <Alert>{error}</Alert> : <p>{t("case.loading")}</p>;

  const titular = detail.parties.find((party) => party.is_primary);
  return (
    <section>
      <p><a href="/expedientes">← {t("case.back")}</a></p>
      {error && <Alert>{error}</Alert>}
      <div className="case-layout">
        <aside className="panel">
          <h1 className="case-title">{detail.folio}</h1>
          <p>{detail.title}</p>
          <p><StatusBadge scope="status.case" value={detail.status} /></p>
          <ProgressBar percent={Number(detail.progress)} />
          <p className="muted small">{t("case.progress", { percent: Math.round(Number(detail.progress)) })}</p>
          {titular && <p className="small">{t("case.titular", { name: titular.legal_name })}</p>}
          {detail.manager && <p className="small">{t("case.manager", { name: detail.manager.full_name })}</p>}
          <p className="small">{t("case.due", { date: dateOnly(detail.due_at) })}</p>

          <h2>{t("case.stages")}</h2>
          <ol className="stages">
            {detail.stages.map((stage) => (
              <li key={stage.key} className={stage.key === detail.current_stage ? "current" : undefined}>
                <strong>{stage.name}</strong>
                <ul className="plain">
                  {detail.steps
                    .filter((step) => step.stage === stage.key)
                    .map((step) => (
                      <li key={step.key} className={`dot dot-${step.status}`}>
                        {step.name}
                      </li>
                    ))}
                </ul>
              </li>
            ))}
          </ol>

          <h2>{t("case.parties")}</h2>
          <ul className="plain">
            {detail.parties.map((party) => (
              <li key={`${party.party_id}:${party.role}`}>
                <strong>{party.legal_name}</strong>
                <div className="muted small">
                  {party.role_label}
                  {party.tax_id && ` · ${party.tax_id}`}
                </div>
              </li>
            ))}
          </ul>
        </aside>

        <div className="center">
          <div className="tabs" role="tablist">
            {(["steps", "documents", "data"] as Tab[]).map((name) => (
              <button
                key={name}
                role="tab"
                aria-selected={tab === name}
                className={tab === name ? "tab active" : "tab"}
                type="button"
                onClick={() => setTab(name)}
              >
                {t(`case.tab.${name}` as const)}
              </button>
            ))}
          </div>
          {tab === "steps" && <StepsPanel detail={detail} onChanged={refresh} />}
          {tab === "documents" && <DocumentsPanel detail={detail} onChanged={refresh} />}
          {tab === "data" && <FieldsPanel detail={detail} onChanged={refresh} />}
        </div>

        <EventsPanel detail={detail} events={events} integrity={integrity} verifying={verifying} onVerify={verify} />
      </div>
    </section>
  );
}
