import { useState } from "react";
import { t, tEnum } from "../../i18n";
import { confirmField, type Candidate, type CaseDetail, type CaseField } from "../../lib/cases";
import { displayValue } from "../../lib/format";
import { Alert, FieldInput, parseFieldValue } from "../common";
import { errorText } from "../errorMessage";

export default function FieldsPanel({
  detail,
  onChanged,
}: {
  detail: CaseDetail;
  onChanged: () => Promise<void>;
}) {
  return (
    <div className="stack">
      {detail.fields.map((field) => (
        <FieldCard key={field.key} detail={detail} field={field} onChanged={onChanged} />
      ))}
    </div>
  );
}

function origin(candidate: Candidate): string {
  return tEnum("source", candidate.source, { document: candidate.document_label ?? "—" });
}

function FieldCard({
  detail,
  field,
  onChanged,
}: {
  detail: CaseDetail;
  field: CaseField;
  onChanged: () => Promise<void>;
}) {
  const [writing, setWriting] = useState(false);
  const [raw, setRaw] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const sources = field.sources
    .map((source) =>
      source.requirement
        ? (detail.documents.find((d) => d.key === source.requirement)?.label ?? source.requirement)
        : (source.integration ?? ""),
    )
    .concat(field.sources.length === 0 ? [t("fields.sourceManual")] : [])
    .join(", ");
  const actionable = field.candidates.filter((c) => c.status === "suggested");

  async function run(body: { value_id: string } | { value: unknown }) {
    setPending(true);
    setError(null);
    setMessage(null);
    try {
      await confirmField(detail.id, field.key, body);
      setMessage(t("fields.confirmed"));
      setWriting(false);
      setRaw("");
      await onChanged();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <article className={`card ${field.conflict ? "card-conflict" : ""}`}>
      <header className="card-head">
        <strong>{field.label}</strong>
        <span className={field.confirmed === undefined || field.confirmed === null ? "muted" : "value"}>
          {field.confirmed === undefined || field.confirmed === null
            ? t("fields.unconfirmed")
            : displayValue(field.confirmed)}
        </span>
      </header>
      <p className="muted small">{t("fields.sources", { sources: sources })}</p>

      {field.conflict && <p className="error">{t("fields.conflict")}</p>}

      {(field.conflict || actionable.length > 0) && (
        <ul className="candidates">
          {field.candidates.map((candidate) => (
            <li key={candidate.id}>
              <div>
                <strong>{displayValue(candidate.value)}</strong>
                <div className="muted small">
                  {t("fields.origin", { origin: origin(candidate) })}
                  {candidate.confidence !== null && ` · ${t("docs.confidence", { percent: Math.round(Number(candidate.confidence) * 100) })}`}
                </div>
              </div>
              {candidate.status === "suggested" || field.conflict ? (
                <button
                  type="button"
                  className="secondary"
                  disabled={pending}
                  onClick={() => run({ value_id: candidate.id })}
                >
                  {field.conflict ? t("fields.useValue") : t("fields.confirm")}
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      {writing ? (
        <div className="review-box">
          <FieldInput spec={field} value={raw} onChange={setRaw} label={t("fields.writeOther")} />
          <div className="actions">
            <button
              type="button"
              disabled={pending || parseFieldValue(field, raw) === undefined}
              onClick={() => run({ value: parseFieldValue(field, raw) })}
            >
              {t("fields.save")}
            </button>
            <button type="button" className="secondary" onClick={() => setWriting(false)}>
              {t("common.cancel")}
            </button>
          </div>
        </div>
      ) : (
        <button type="button" className="link-button" onClick={() => setWriting(true)}>
          {t("fields.writeOther")}
        </button>
      )}
      {error && <Alert>{error}</Alert>}
      {message && <p role="status" className="success">{message}</p>}
    </article>
  );
}
