import { useState } from "react";
import { t } from "../../i18n";
import { rejectDocument, validateDocument, type CaseDetail, type CaseDocument } from "../../lib/cases";
import { dateOnly, displayValue } from "../../lib/format";
import { Alert, StatusBadge } from "../common";
import { errorText } from "../errorMessage";

export default function DocumentsPanel({
  detail,
  onChanged,
}: {
  detail: CaseDetail;
  onChanged: () => Promise<void>;
}) {
  return (
    <div className="stack">
      {detail.documents.map((document) => (
        <DocumentCard key={document.key} detail={detail} document={document} onChanged={onChanged} />
      ))}
    </div>
  );
}

function DocumentCard({
  detail,
  document,
  onChanged,
}: {
  detail: CaseDetail;
  document: CaseDocument;
  onChanged: () => Promise<void>;
}) {
  const proposed = document.capture_meta?.extracted_dates ?? {};
  const [issued, setIssued] = useState(proposed.issued_at ?? "");
  const [expires, setExpires] = useState(proposed.expires_at ?? "");
  const [note, setNote] = useState("");
  const [rejecting, setRejecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const extracted = detail.fields.flatMap((field) =>
    field.candidates
      .filter((candidate) => candidate.document === document.key)
      .map((candidate) => ({ field, candidate })),
  );
  const stepNames = document.fulfilled_by
    .map((key) => detail.steps.find((s) => s.key === key)?.name ?? key)
    .join(", ");
  const showIssued = Boolean(document.max_age_days || proposed.issued_at);
  const showExpires = document.has_expiry || Boolean(proposed.expires_at);

  async function run(action: () => Promise<string | null>) {
    setPending(true);
    setError(null);
    setMessage(null);
    try {
      setMessage(await action());
      await onChanged();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <article className="card">
      <header className="card-head">
        <strong>{document.label}</strong>
        <StatusBadge scope="status.doc" value={document.status} />
      </header>
      <p className="muted small">
        {document.party_name && <span>{t("docs.of", { name: document.party_name })} · </span>}
        {document.fulfilled_by.length > 0 && <span>{t("docs.fulfills", { steps: stepNames })}</span>}
      </p>
      {document.reused_folio && <p className="reused">{t("docs.reusedFrom", { folio: document.reused_folio })}</p>}
      <p className="small">
        {document.issued_at && <span>{t("docs.issued", { date: dateOnly(document.issued_at) })} · </span>}
        {document.expires_at && <span>{t("docs.expires", { date: dateOnly(document.expires_at) })} · </span>}
        {document.max_age_days && <span className="muted">{t("docs.maxAge", { days: document.max_age_days })}</span>}
      </p>
      {document.filename ? (
        <p className="small">
          {t("docs.evidence", { name: document.filename })}
          {document.sha256 && <span className="muted mono"> · {t("docs.hash", { hash: document.sha256.slice(0, 12) })}</span>}
        </p>
      ) : (
        <p className="muted small">{t("docs.noEvidence")}</p>
      )}

      {extracted.length > 0 && (
        <div>
          <h4>{t("docs.extracted")}</h4>
          <ul className="plain">
            {extracted.map(({ field, candidate }) => (
              <li key={candidate.id}>
                <span className="muted">{field.label}:</span> <strong>{displayValue(candidate.value)}</strong>
                {candidate.confidence !== null && (
                  <span className="muted small"> · {t("docs.confidence", { percent: Math.round(Number(candidate.confidence) * 100) })}</span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {document.status === "in_review" && (
        <div className="review-box">
          {(showIssued || showExpires) && (
            <div className="grid-2">
              {showIssued && (
                <label>
                  {t("docs.issuedAt")}
                  <input type="date" value={issued} onChange={(e) => setIssued(e.target.value)} />
                </label>
              )}
              {showExpires && (
                <label>
                  {t("docs.expiresAt")}
                  <input type="date" value={expires} onChange={(e) => setExpires(e.target.value)} />
                </label>
              )}
            </div>
          )}
          {rejecting && (
            <label>
              {t("docs.rejectNote")}
              <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} />
            </label>
          )}
          <div className="actions">
            {!rejecting && (
              <button
                type="button"
                disabled={pending}
                onClick={() =>
                  run(async () => {
                    const result = await validateDocument(detail.id, document.key, {
                      issued_at: issued || null,
                      expires_at: expires || null,
                    });
                    const closed = result.closed_steps
                      .map((key) => detail.steps.find((s) => s.key === key)?.name ?? key)
                      .join(", ");
                    return closed ? `${t("docs.validated")} ${t("docs.closedSteps", { steps: closed })}` : t("docs.validated");
                  })
                }
              >
                {t("docs.validate")}
              </button>
            )}
            <button
              type="button"
              className="danger"
              disabled={pending || (rejecting && !note.trim())}
              onClick={() =>
                rejecting
                  ? run(async () => {
                      await rejectDocument(detail.id, document.key, note);
                      setRejecting(false);
                      setNote("");
                      return t("docs.rejected");
                    })
                  : setRejecting(true)
              }
            >
              {rejecting ? t("docs.rejectConfirm") : t("docs.reject")}
            </button>
            {rejecting && (
              <button type="button" className="secondary" onClick={() => setRejecting(false)}>
                {t("common.cancel")}
              </button>
            )}
          </div>
        </div>
      )}
      {error && <Alert>{error}</Alert>}
      {message && <p role="status" className="success">{message}</p>}
    </article>
  );
}
