import { File, FileImage, FileText } from "lucide-react";
import { forwardRef, type HTMLAttributes, type ReactNode } from "react";
import { t } from "../../i18n";
import type { CaseDocument } from "../../lib/cases";
import { formatDateUi } from "../../lib/format";
import { Icon, StatusBadge } from "../ui";

export type Validity = { text: string; tone: "ok" | "soon" | "expired" } | null;

const DAY = 86_400_000;

function parseDay(value: string): number {
  return Date.parse(value.slice(0, 10) + "T00:00:00Z");
}

/** "Vigente hasta …" (amber within 30 days) or "Vencido" (red); `null` when the document has no expiry. */
export function documentValidity(doc: Pick<CaseDocument, "status" | "issued_at" | "expires_at" | "max_age_days">, now: Date = new Date()): Validity {
  let expires: number | null = doc.expires_at ? parseDay(doc.expires_at) : null;
  if (expires === null && doc.max_age_days && doc.issued_at) expires = parseDay(doc.issued_at) + doc.max_age_days * DAY;
  const today = Date.parse(now.toISOString().slice(0, 10) + "T00:00:00Z");
  if (expires !== null && expires < today) {
    return { text: t("docrow.expiredOn", { date: formatDateUi(new Date(expires).toISOString().slice(0, 10)) }), tone: "expired" };
  }
  if (doc.status === "expired") return { text: t("docrow.expired"), tone: "expired" };
  if (expires === null) return null;
  const date = formatDateUi(new Date(expires).toISOString().slice(0, 10));
  return { text: t("docrow.validUntil", { date }), tone: (expires - today) / DAY <= 30 ? "soon" : "ok" };
}

function fileIcon(mime: string | null | undefined) {
  if (mime?.startsWith("image/")) return { glyph: FileImage, label: t("docrow.icon.image") };
  if (mime === "application/pdf") return { glyph: FileText, label: t("docrow.icon.pdf") };
  return { glyph: File, label: t("docrow.icon.other") };
}

type Props = {
  doc: CaseDocument;
  selected?: boolean;
  /** Link target of "Tomado de <folio>"; defaults to the expedientes list filtered by that folio. */
  reusedHref?: string;
  /** Trailing controls (validate, reject, view). */
  actions?: ReactNode;
  /** Extra content under the row (review form, extracted dates). */
  children?: ReactNode;
  now?: Date;
} & Omit<HTMLAttributes<HTMLDivElement>, "children">;

/** One document of a case: icon, name and owner on the left; badge, version and validity on the right. */
export const DocumentRow = forwardRef<HTMLDivElement, Props>(function DocumentRow(
  { doc, selected, reusedHref, actions, children, now, className, ...rest },
  ref,
) {
  const icon = fileIcon(doc.mime_type);
  const validity = documentValidity(doc, now);
  const versions = doc.files_count ?? 0;
  return (
    <div ref={ref} className={["doc-row", selected && "doc-row-selected", className].filter(Boolean).join(" ")} aria-current={selected || undefined} {...rest}>
      <div className="doc-row-main">
        <span className="doc-row-icon">
          <Icon icon={icon.glyph} size={20} label={icon.label} />
        </span>
        <div className="doc-row-text">
          <span className="t-ui doc-row-name">{doc.label}</span>
          <span className="t-small ink-2">
            {doc.party_name ? t("docrow.of", { name: doc.party_name }) : null}
            {!doc.sha256 && !doc.party_name ? t("docrow.noFile") : null}
          </span>
          {doc.reused_folio && (
            <a className="t-small" href={reusedHref ?? `/expedientes?q=${encodeURIComponent(doc.reused_folio)}`}>
              {t("docrow.reusedFrom", { folio: doc.reused_folio })}
            </a>
          )}
        </div>
      </div>
      <div className="doc-row-side">
        <StatusBadge kind="document" value={doc.status} />
        {versions > 1 && <span className="t-small ink-2">{t("docrow.version", { n: versions })}</span>}
        {validity && <span className={`t-small doc-validity doc-validity-${validity.tone}`}>{validity.text}</span>}
        {actions}
      </div>
      {children && <div className="doc-row-extra">{children}</div>}
    </div>
  );
});
