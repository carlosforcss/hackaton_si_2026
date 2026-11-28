import { useState } from "react";
import { t } from "../../i18n";
import type { CaseDocument } from "../../lib/cases";
import { DocumentPreview } from "./DocumentPreview";

type Props = {
  /** The source document; makes the line a button that opens it at the highlighted region. */
  doc?: CaseDocument;
  /** Overrides the document label (or names a source that has no document, e.g. manual capture). */
  label?: string;
  /** 0..1 */
  confidence?: number | null;
  fieldKey?: string;
};

/** "Fuente: Constancia de situación fiscal, confianza 96%" next to a data value. */
export function SourceRef({ doc, label, confidence, fieldKey }: Props) {
  const [open, setOpen] = useState(false);
  const name = label ?? doc?.label ?? t("ref.manual");
  const text =
    confidence === null || confidence === undefined
      ? t("ref.sourceNoConfidence", { doc: name })
      : t("ref.source", { doc: name, n: Math.round(confidence * 100) });
  if (!doc) return <span className="source-ref t-micro ink-3">{text}</span>;
  return (
    <>
      <button type="button" className="source-ref source-ref-button t-micro" title={t("ref.open")} onClick={() => setOpen(true)}>
        {text}
      </button>
      <DocumentPreview open={open} onOpenChange={setOpen} doc={doc} fieldKey={fieldKey} />
    </>
  );
}
