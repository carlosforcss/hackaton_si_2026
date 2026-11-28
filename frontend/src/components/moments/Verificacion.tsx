import { CircleHelp, ShieldAlert, ShieldCheck } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { t } from "../../i18n";
import { formatDateLong, formatTime } from "../../lib/format";
import { QrCode } from "../domain/QrCode";
import { DefinitionList, Icon, Identifier } from "../ui";

export type VerificationStatus = "authentic" | "tampered" | "unknown";

type Props = {
  status: VerificationStatus;
  folio: string;
  /** Anchor timestamp of the matched bitácora event (ISO). */
  date?: string;
  /** Event number where the chain breaks (tampered). */
  brokenAt?: number;
  /** Hash of the document being verified. */
  hash?: string;
  /** Changing the counter replays the entrance. */
  play?: number;
  /** When given, also shows the QR block that opens this verification URL. */
  url?: string;
};

const ICON = { authentic: ShieldCheck, tampered: ShieldAlert, unknown: CircleHelp } as const;

/** La verificación: states in words whether a document matches the bitácora; optionally with its QR. */
export function Verificacion({ status, folio, date, brokenAt, hash, play = 0, url }: Props) {
  const reduce = useReducedMotion();
  const authentic = status === "authentic";

  let headline: string;
  let detail: string | null = null;
  if (status === "authentic") {
    headline = date
      ? t("verify.authentic", { folio, date: formatDateLong(date), time: formatTime(date) })
      : t("verify.authenticNoDate", { folio });
  } else if (status === "tampered") {
    headline = t("verify.tampered");
    detail = [brokenAt !== undefined ? t("verify.tamperedAt", { n: brokenAt }) : "", t("verify.tamperedFolio", { folio })]
      .filter(Boolean)
      .join(" ");
  } else {
    headline = t("verify.unknown");
  }

  const items = [
    { label: t("verify.folio"), value: <Identifier value={folio} /> },
    ...(hash ? [{ label: t("verify.hash"), value: <Identifier value={hash} hash /> }] : []),
  ];

  return (
    <motion.section
      key={play}
      className={`verify verify-${authentic ? "ok" : "bad"}`}
      initial={reduce ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.16, ease: [0.2, 0.8, 0.2, 1] }}
    >
      <div className="verify-result" role="status">
        <Icon icon={ICON[status]} size={20} />
        <div className="stack-2">
          <p className="verify-headline">{headline}</p>
          {detail && <p className="t-ui">{detail}</p>}
        </div>
      </div>
      {status !== "unknown" || hash ? <DefinitionList items={items} columns={2} /> : null}
      {url && (
        <div className="verify-qr">
          <QrCode value={url} size={112} label={t("verify.qrLabel")} />
          <div className="stack-2">
            <p className="t-small ink-2">{t("verify.scan")}</p>
            <p className="t-micro mono ink-3 verify-url">{url}</p>
          </div>
        </div>
      )}
    </motion.section>
  );
}
