import { t } from "../../i18n";
import type { CaseDetail, CaseEvent } from "../../lib/cases";
import { dateTime } from "../../lib/format";
import { actorName, describeEvent } from "./describeEvent";

export type Integrity = { ok: boolean; broken_at: number | null; events: number } | null;

export default function EventsPanel({
  detail,
  events,
  integrity,
  verifying,
  onVerify,
}: {
  detail: CaseDetail;
  events: CaseEvent[];
  integrity: Integrity;
  verifying: boolean;
  onVerify: () => void;
}) {
  return (
    <aside className="panel">
      <h2>{t("case.events")}</h2>
      <div className={`seal ${integrity ? (integrity.ok ? "seal-ok" : "seal-broken") : ""}`} role="status">
        {verifying || !integrity
          ? t("case.verify.checking")
          : integrity.ok
            ? t("case.verify.ok", { count: integrity.events })
            : t("case.verify.broken", { seq: integrity.broken_at ?? 0 })}
      </div>
      <button type="button" className="secondary" onClick={onVerify} disabled={verifying}>
        {t("case.verify")}
      </button>
      <p className="muted small">{t("case.events.live")}</p>
      <ol className="timeline">
        {[...events].reverse().map((event) => (
          <li key={event.seq}>
            <div>{describeEvent(event, detail)}</div>
            <div className="muted small">
              #{event.seq} · {actorName(event)} · {dateTime(event.occurred_at)}
            </div>
          </li>
        ))}
      </ol>
    </aside>
  );
}
