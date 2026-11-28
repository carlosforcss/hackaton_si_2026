import { t } from "../../i18n";
import type { CaseDocument } from "../../lib/cases";
import { formatDateUi } from "../../lib/format";
import { DefinitionList, Identifier, Sheet, StatusBadge } from "../ui";
import { DocumentThumb } from "./DocumentThumb";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  doc: CaseDocument;
  /** Field whose region is highlighted; every known region is outlined when omitted. */
  fieldKey?: string;
};

/** Side sheet with the page facsimile (value highlighted) and the file's identity. */
export function DocumentPreview({ open, onOpenChange, doc, fieldKey }: Props) {
  const regions = doc.capture_meta?.regions;
  const highlight = fieldKey ? [fieldKey] : regions ? Object.keys(regions) : [];
  const items = [
    ...(doc.party_name ? [{ label: t("preview.owner"), value: doc.party_name }] : []),
    { label: t("preview.status"), value: <StatusBadge kind="document" value={doc.status} /> },
    { label: t("preview.issued"), value: formatDateUi(doc.issued_at) },
    { label: t("preview.expires"), value: formatDateUi(doc.expires_at) },
    ...(doc.filename ? [{ label: t("preview.file"), value: doc.filename, mono: true }] : []),
    ...(doc.sha256 ? [{ label: t("preview.sha"), value: <Identifier value={doc.sha256} hash /> }] : []),
  ];
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title={doc.label} width={640}>
      <div className="stack-5">
        <div className="doc-preview-page" role="img" aria-label={t("preview.pageLabel")}>
          <DocumentThumb label={doc.label} regions={regions} highlight={highlight} activeKey={fieldKey} />
        </div>
        {!doc.sha256 && <p className="t-small ink-2">{t("preview.noFile")}</p>}
        <DefinitionList items={items} columns={2} />
      </div>
    </Sheet>
  );
}
