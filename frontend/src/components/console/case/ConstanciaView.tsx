import { useMemo } from "react";
import { t, tEnum } from "../../../i18n";
import type { CaseDetail, CaseEvent } from "../../../lib/cases";
import { formatDateLong, formatDateUi, formatTime } from "../../../lib/format";
import { useMe } from "../../../lib/useMe";
import { useOrgProfile } from "../../../mocks/orgProfile";
import { Constancia, printConstancia } from "../../domain/Constancia";
import { Button, EmptyState } from "../../ui";

export type IntegrityResult = { ok: boolean; broken_at: number | null; events: number };

type Props = {
  kind: "closure" | "integrity";
  detail: CaseDetail;
  events: CaseEvent[];
  /** Required for the integrity report. */
  integrity?: IntegrityResult;
  onBack?: () => void;
};

/** Sentence for an integrity result: "Bitácora íntegra: 8 eventos verificados" or "Bitácora alterada en el evento 5". */
export function integritySentence(result: IntegrityResult): string {
  return result.ok
    ? t("cd.integrity.ok", { n: result.events })
    : t("cd.integrity.broken", { n: result.broken_at ?? 0 });
}

/** Printable constancia of the case (closure or integrity report) anchored on the last bitácora hash, with a print button. Render at most one per page. */
export function ConstanciaView({ kind, detail, events, integrity, onBack }: Props) {
  const me = useMe();
  const org = useOrgProfile();
  const issuedAt = useMemo(() => new Date(), []);
  const anchor = events[events.length - 1];

  if (!anchor?.hash) return <EmptyState title={t("cd.integrity.noHash")} />;

  const titular = detail.parties.find((party) => party.is_primary);
  const flow = detail.case_type.version
    ? t("ficha.eyebrow", { name: detail.case_type.name, version: detail.case_type.version })
    : detail.case_type.name;
  const closedAt = anchor.occurred_at;
  const meta = [
    { label: t("cd.meta.folio"), value: detail.folio, mono: true },
    { label: t("cd.meta.titular"), value: titular?.legal_name ?? t("common.dash") },
    { label: t("cd.report.meta.flow"), value: flow },
    { label: t("cd.meta.manager"), value: detail.manager?.full_name ?? t("common.dash") },
    { label: t("cd.meta.opened"), value: formatDateUi(detail.opened_at) },
    kind === "closure"
      ? { label: t("cd.report.meta.closed"), value: formatDateUi(closedAt) }
      : { label: t("cd.report.meta.events"), value: String(events.length) },
  ];

  const body =
    kind === "closure" ? (
      <>
        <p>{t("cd.closure.body1", { folio: detail.folio, title: detail.title, date: formatDateLong(closedAt) })}</p>
        <p>{t("cd.closure.body2")}</p>
      </>
    ) : (
      <>
        <p>
          {t("cd.integrity.reportBody1", {
            folio: detail.folio,
            title: detail.title,
            date: formatDateLong(issuedAt),
            time: formatTime(issuedAt),
          })}
        </p>
        {integrity && <p>{t("cd.integrity.reportBody2", { result: integritySentence(integrity) })}</p>}
        <p>{t("cd.integrity.reportBody3")}</p>
      </>
    );

  const evidences = detail.documents
    .filter((doc) => doc.sha256)
    .map((doc) => ({
      name: doc.label,
      date: doc.issued_at ?? detail.opened_at ?? events[0]?.occurred_at ?? "",
      sha256: doc.sha256 as string,
    }));

  const title = t("cd.report.printTitle", { kind: tEnum("constancia.kind", kind), folio: detail.folio });

  return (
    <div className="case-constancia">
      <div className="row-wrap">
        {onBack && (
          <Button variant="ghost" onClick={onBack}>
            {t("cd.report.back")}
          </Button>
        )}
        <span className="spacer" />
        <Button variant="primary" onClick={() => printConstancia(title)}>
          {t("cd.report.print")}
        </Button>
      </div>
      <Constancia
        kind={kind}
        orgName={me.data?.entity_name ?? ""}
        orgLogo={org.logo ?? undefined}
        folio={detail.folio}
        hash={anchor.hash}
        issuedAt={issuedAt}
        meta={meta}
        body={body}
        evidences={evidences}
        verifyUrl={`${window.location.origin}/verificar/${detail.folio}/${anchor.hash}`}
      />
    </div>
  );
}
