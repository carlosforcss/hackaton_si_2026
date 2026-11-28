import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { t, tEnum } from "../../i18n";
import { formatDateLong, formatDateUi, formatTime } from "../../lib/format";
import { DefinitionList, Identifier } from "../ui";
import { QrCode } from "./QrCode";

export type ConstanciaKind = "acuse" | "closure" | "integrity";

export type ConstanciaProps = {
  kind: ConstanciaKind;
  orgName: string;
  orgLogo?: string;
  folio: string;
  /** Anchor hash: the verification URL carries it and the footer prints it in full. */
  hash: string;
  issuedAt: Date | string;
  meta: { label: string; value: ReactNode; mono?: boolean }[];
  body: ReactNode;
  evidences: { name: string; date: string; sha256: string }[];
  /** `/verificar/:folio/:hash` as an absolute URL. */
  verifyUrl: string;
  /** Also mounts the hidden print copy that `printConstancia` sends to the printer (default true). Render one printable constancia per page. */
  printable?: boolean;
  className?: string;
};

/** Sets the print title (the PDF file name) and the light theme, prints, then restores both. */
export function printConstancia(title: string): void {
  const root = document.documentElement;
  const previousTitle = document.title;
  const previousTheme = root.dataset.theme;
  const restore = () => {
    document.title = previousTitle;
    if (previousTheme === undefined) delete root.dataset.theme;
    else root.dataset.theme = previousTheme;
    window.removeEventListener("afterprint", restore);
  };
  document.title = title;
  root.dataset.theme = "light";
  window.addEventListener("afterprint", restore);
  window.print();
}

function Page(props: ConstanciaProps) {
  const { kind, orgName, orgLogo, folio, hash, issuedAt, meta, body, evidences, verifyUrl } = props;
  return (
    <article className="constancia-page" aria-label={`${tEnum("constancia.kind", kind)} ${folio}`}>
      <header className="constancia-header">
        <div className="constancia-org">
          {orgLogo && <img src={orgLogo} alt={t("constancia.logo", { org: orgName })} className="constancia-logo" />}
          <span className="constancia-org-name">{orgName}</span>
        </div>
        <div className="constancia-doc">
          <p className="constancia-doc-type">{tEnum("constancia.kind", kind)}</p>
          <p className="constancia-doc-folio mono">{folio}</p>
        </div>
      </header>
      <div className="constancia-meta">
        <DefinitionList items={meta} columns={2} />
      </div>
      <div className="constancia-body">{body}</div>
      <section className="constancia-evidences" aria-label={t("constancia.evidences")}>
        <h2 className="constancia-h2">{t("constancia.evidences")}</h2>
        {evidences.length === 0 ? (
          <p className="constancia-empty">{t("constancia.noEvidences")}</p>
        ) : (
          <table className="constancia-table">
            <thead>
              <tr>
                <th scope="col">{t("constancia.col.name")}</th>
                <th scope="col">{t("constancia.col.date")}</th>
                <th scope="col">{t("constancia.col.sha")}</th>
              </tr>
            </thead>
            <tbody>
              {evidences.map((evidence) => (
                <tr key={`${evidence.name}-${evidence.sha256}`}>
                  <td>{evidence.name}</td>
                  <td className="num">{formatDateUi(evidence.date)}</td>
                  <td>
                    <Identifier value={evidence.sha256} hash />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
      <footer className="constancia-footer">
        <div className="constancia-footer-text">
          <p>{t("constancia.issuedAt", { date: formatDateLong(issuedAt), time: formatTime(issuedAt) })}</p>
          <p className="constancia-label">{t("constancia.hash")}</p>
          <p className="mono constancia-hash">{hash}</p>
          <p className="constancia-label">{t("constancia.verifyAt")}</p>
          <p className="mono constancia-url">{verifyUrl}</p>
        </div>
        <QrCode value={verifyUrl} size={96} label={t("verify.qrLabel")} />
      </footer>
    </article>
  );
}

/** Formal document (acuse, constancia de cierre, reporte de integridad): carta page, serif body, verifiable by QR. */
export function Constancia(props: ConstanciaProps) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const printable = props.printable ?? true;
  return (
    <>
      <div className={`constancia ${props.className ?? ""}`}>
        <Page {...props} />
      </div>
      {mounted && printable && createPortal(<div className="print-root constancia"><Page {...props} /></div>, document.body)}
    </>
  );
}
