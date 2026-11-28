import { useState } from "react";
import { t } from "../../i18n";
import type { CaseDocument, CaseField } from "../../lib/cases";
import { displayValue } from "../../lib/format";
import { Button, Field, Input } from "../ui";
import { Careo, type CareoCandidate } from "../moments/Careo";
import { DocumentThumb } from "./DocumentThumb";
import { SourceRef } from "./SourceRef";

type Props = {
  field: CaseField;
  documents: CaseDocument[];
  /** Candidate id picked as the correct value. */
  onUse?: (candidateId: string) => void;
  /** Free value typed by the user. */
  onCapture?: (value: string) => void;
  /** Candidate already chosen; collapses the others into `resolvedNote`. */
  chosenId?: string;
  resolvedNote?: string;
  /** Disables the actions while a choice is being saved. */
  busy?: boolean;
};

/** Amber panel for a field whose documents disagree: the careo on top, then one column per candidate. */
export function ConflictPanel({ field, documents, onUse, onCapture, chosenId, resolvedNote, busy }: Props) {
  const [capturing, setCapturing] = useState(false);
  const [value, setValue] = useState("");
  const resolved = chosenId !== undefined;

  const columns = field.candidates.map((candidate) => {
    const doc = documents.find((d) => d.key === candidate.document) ?? null;
    const region = doc?.capture_meta?.regions?.[field.key];
    return { candidate, doc, region, source: candidate.document_label ?? t("ref.manual"), text: displayValue(candidate.value) };
  });
  const careoCandidates: CareoCandidate[] = columns.map(({ candidate, source, text }) => ({
    id: candidate.id,
    value: text,
    source,
    confidence: candidate.confidence ?? undefined,
  }));

  return (
    <section className="conflict-panel" aria-label={t("conflict.title")}>
      <header className="conflict-head">
        <h3 className="t-h3">{t("conflict.title")}</h3>
        <p className="t-small ink-2">{t("conflict.description", { field: field.label })}</p>
      </header>
      <Careo candidates={careoCandidates} chosenId={chosenId} resolvedNote={resolvedNote} />
      {!resolved && (
        <>
          <div className="conflict-columns" style={{ gridTemplateColumns: `repeat(${Math.min(columns.length, 3)}, minmax(0, 1fr))` }}>
            {columns.map(({ candidate, doc, region, source, text }) => (
              <div key={candidate.id} className="conflict-column">
                <p className="t-ui conflict-value mono">{text}</p>
                <SourceRef doc={doc ?? undefined} label={source} confidence={candidate.confidence} fieldKey={field.key} />
                {region && (
                  <div className="conflict-thumb">
                    <DocumentThumb label={source} regions={{ [field.key]: region }} highlight={[field.key]} activeKey={field.key} />
                  </div>
                )}
                <p className="t-small ink-2">
                  {candidate.confidence === null ? t("conflict.noConfidence") : t("conflict.confidence", { n: Math.round(candidate.confidence * 100) })}
                </p>
                {onUse && (
                  <Button variant="secondary" size="compact" disabled={busy} onClick={() => onUse(candidate.id)}>
                    {t("conflict.use")}
                  </Button>
                )}
              </div>
            ))}
          </div>
          {onCapture && (
            <div className="conflict-capture">
              {capturing ? (
                <form
                  className="row-wrap"
                  onSubmit={(event) => {
                    event.preventDefault();
                    const trimmed = value.trim();
                    if (trimmed) onCapture(trimmed);
                  }}
                >
                  <Field label={t("conflict.captureLabel")}>
                    {(control) => <Input {...control} value={value} onChange={(event) => setValue(event.target.value)} autoFocus />}
                  </Field>
                  <Button type="submit" variant="secondary" size="compact" disabled={busy || value.trim() === ""}>
                    {t("conflict.captureSave")}
                  </Button>
                  <Button variant="ghost" size="compact" onClick={() => setCapturing(false)}>
                    {t("conflict.captureCancel")}
                  </Button>
                </form>
              ) : (
                <Button variant="ghost" size="compact" disabled={busy} onClick={() => setCapturing(true)}>
                  {t("conflict.capture")}
                </Button>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}
