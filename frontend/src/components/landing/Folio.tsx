import { t } from "../../i18n";

/** Section marker in the margin of the page, like the folio number of a ledger sheet. Decorative. */
export function Folio({ n }: { n: number }) {
  return (
    <p className="folio-mark" aria-hidden="true">
      <span className="folio-mark__label">{t("landing.folio", { n: String(n).padStart(2, "0") })}</span>
      <span className="folio-mark__rule" />
    </p>
  );
}
