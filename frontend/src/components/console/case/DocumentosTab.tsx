import { useEffect, useRef, useState } from "react";
import { t } from "../../../i18n";
import { rejectDocument, validateDocument, type CaseDetail, type CaseDocument } from "../../../lib/cases";
import { displayValue } from "../../../lib/format";
import { useHotkeys } from "../../../lib/useHotkeys";
import { toast } from "../../../lib/toast";
import { documentFileUrl } from "../../../lib/portal";
import { errorText } from "../../errorMessage";
import { DocumentPreview } from "../../domain/DocumentPreview";
import { DocumentRow } from "../../domain/DocumentRow";
import { Button, EmptyState, Field, Identifier, Input, Kbd, Textarea, Tooltip } from "../../ui";

type Props = { detail: CaseDetail; onChanged: () => Promise<void> };

type Draft = { issued: string; expires: string; note: string };

function modalOpen(): boolean {
  return document.querySelector('[role="dialog"]') !== null;
}

function elementId(key: string): string {
  return `documento-${key}`;
}

/** Documents of the case. Keyboard review: J/K move the selection, A validates it, R opens its rejection note. */
export default function DocumentosTab({ detail, onChanged }: Props) {
  const [selected, setSelected] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [rejecting, setRejecting] = useState<string | null>(null);
  const [focusTick, setFocusTick] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [previewKey, setPreviewKey] = useState<string | null>(null);
  const noteRefs = useRef<Record<string, HTMLTextAreaElement | null>>({});

  const documents = detail.documents;
  const selectedDoc = documents.find((doc) => doc.key === selected) ?? null;

  useEffect(() => {
    if (rejecting) noteRefs.current[rejecting]?.focus();
  }, [rejecting, focusTick]);

  function draftOf(doc: CaseDocument): Draft {
    const proposed = doc.capture_meta?.extracted_dates ?? {};
    return drafts[doc.key] ?? { issued: proposed.issued_at ?? "", expires: proposed.expires_at ?? "", note: "" };
  }

  function patchDraft(doc: CaseDocument, patch: Partial<Draft>) {
    setDrafts((current) => ({ ...current, [doc.key]: { ...draftOf(doc), ...patch } }));
  }

  function move(delta: 1 | -1) {
    if (documents.length === 0) return;
    const index = documents.findIndex((doc) => doc.key === selected);
    const next = documents[Math.min(documents.length - 1, Math.max(0, index === -1 ? (delta === 1 ? 0 : documents.length - 1) : index + delta))];
    setSelected(next.key);
    document.getElementById(elementId(next.key))?.scrollIntoView({ block: "nearest" });
  }

  async function act(doc: CaseDocument, action: () => Promise<string>) {
    setBusy(doc.key);
    setErrors((current) => ({ ...current, [doc.key]: "" }));
    try {
      toast({ title: await action() });
      await onChanged();
    } catch (err) {
      setErrors((current) => ({ ...current, [doc.key]: errorText(err) }));
    } finally {
      setBusy(null);
    }
  }

  function validate(doc: CaseDocument) {
    if (busy || doc.status !== "in_review") return;
    const draft = draftOf(doc);
    void act(doc, async () => {
      const result = await validateDocument(detail.id, doc.key, { issued_at: draft.issued || null, expires_at: draft.expires || null });
      const closed = result.closed_steps.map((key) => detail.steps.find((s) => s.key === key)?.name ?? key).join(", ");
      return closed ? t("cd.docs.validatedSteps", { steps: closed }) : t("cd.docs.validated");
    });
  }

  function confirmReject(doc: CaseDocument) {
    const note = draftOf(doc).note.trim();
    if (busy || !note) return;
    void act(doc, async () => {
      await rejectDocument(detail.id, doc.key, note);
      setRejecting(null);
      patchDraft(doc, { note: "" });
      return t("cd.docs.rejected");
    });
  }

  function startReject(doc: CaseDocument) {
    setSelected(doc.key);
    setRejecting(doc.key);
    setFocusTick((tick) => tick + 1);
  }

  useHotkeys({
    j: () => !modalOpen() && move(1),
    k: () => !modalOpen() && move(-1),
    a: () => {
      if (!modalOpen() && selectedDoc) validate(selectedDoc);
    },
    r: (event) => {
      if (modalOpen() || !selectedDoc || selectedDoc.status !== "in_review") return;
      event.preventDefault();
      startReject(selectedDoc);
    },
  });

  if (documents.length === 0) return <EmptyState title={t("cd.docs.empty")} />;

  const previewDoc = documents.find((doc) => doc.key === previewKey);

  return (
    <div className="case-docs">
      <p className="t-small ink-2">{t("cd.docs.shortcuts")}</p>
      <div className="case-doc-list" role="list" aria-label={t("cd.docs.list")}>
        {documents.map((doc) => (
          <DocumentRow
            key={doc.key}
            id={elementId(doc.key)}
            role="listitem"
            doc={doc}
            selected={doc.key === selected}
            onClick={(event) => {
              if (!(event.target as HTMLElement).closest("button, a, input, select, textarea, label")) setSelected(doc.key);
            }}
            actions={
              <span className="row-wrap">
                <Button variant="ghost" size="compact" onClick={() => setPreviewKey(doc.key)}>
                  {t("cd.docs.view")}
                </Button>
                {doc.status === "in_review" && rejecting !== doc.key && (
                  <>
                    <Tooltip
                      content={
                        <>
                          {t("cd.docs.validateHint")} <Kbd>A</Kbd>
                        </>
                      }
                    >
                      <Button variant="primary" size="compact" loading={busy === doc.key} onClick={() => validate(doc)}>
                        {t("cd.docs.validate")}
                      </Button>
                    </Tooltip>
                    <Tooltip
                      content={
                        <>
                          {t("cd.docs.rejectHint")} <Kbd>R</Kbd>
                        </>
                      }
                    >
                      <Button variant="secondary" size="compact" disabled={busy === doc.key} onClick={() => startReject(doc)}>
                        {t("cd.docs.reject")}
                      </Button>
                    </Tooltip>
                  </>
                )}
              </span>
            }
          >
            <DocumentExtra
              detail={detail}
              doc={doc}
              draft={draftOf(doc)}
              onDraft={(patch) => patchDraft(doc, patch)}
              rejecting={rejecting === doc.key}
              busy={busy === doc.key}
              error={errors[doc.key]}
              noteRef={(node) => {
                noteRefs.current[doc.key] = node;
              }}
              onConfirmReject={() => confirmReject(doc)}
              onCancelReject={() => setRejecting(null)}
            />
          </DocumentRow>
        ))}
      </div>
      {previewDoc && <DocumentPreview open onOpenChange={(open) => !open && setPreviewKey(null)} doc={previewDoc} />}
    </div>
  );
}

function DocumentExtra({
  detail,
  doc,
  draft,
  onDraft,
  rejecting,
  busy,
  error,
  noteRef,
  onConfirmReject,
  onCancelReject,
}: {
  detail: CaseDetail;
  doc: CaseDocument;
  draft: Draft;
  onDraft: (patch: Partial<Draft>) => void;
  rejecting: boolean;
  busy: boolean;
  error: string | undefined;
  noteRef: (node: HTMLTextAreaElement | null) => void;
  onConfirmReject: () => void;
  onCancelReject: () => void;
}) {
  const proposed = doc.capture_meta?.extracted_dates ?? {};
  const extracted = detail.fields.flatMap((field) =>
    field.candidates.filter((candidate) => candidate.document === doc.key).map((candidate) => ({ field, candidate })),
  );
  const stepNames = doc.fulfilled_by.map((key) => detail.steps.find((s) => s.key === key)?.name ?? key).join(", ");
  const showIssued = Boolean(doc.max_age_days || proposed.issued_at);
  const showExpires = doc.has_expiry || Boolean(proposed.expires_at);
  const review = doc.status === "in_review";

  const hasContent = Boolean(doc.filename) || stepNames || extracted.length > 0 || review || error;
  if (!hasContent) return null;

  return (
    <div className="case-doc-extra">
      {(doc.filename || stepNames) && (
        <div className="row-wrap t-small ink-2">
          {doc.filename && <span>{t("cd.docs.file", { name: doc.filename })}</span>}
          {doc.has_file && (
            <a href={documentFileUrl(detail.id, doc.key)} target="_blank" rel="noreferrer">
              {t("cd.docs.openFile")}
            </a>
          )}
          {doc.sha256 && <Identifier value={doc.sha256} hash />}
          {stepNames && <span>{t("cd.docs.fulfills", { steps: stepNames })}</span>}
        </div>
      )}

      {extracted.length > 0 && (
        <div className="stack-2">
          <p className="t-small ink-2">{t("cd.docs.extracted")}</p>
          <ul className="case-plain">
            {extracted.map(({ field, candidate }) => (
              <li key={candidate.id} className="t-small">
                <span className="ink-2">{field.label}:</span> <span className="mono">{displayValue(candidate.value)}</span>
                {candidate.confidence !== null && (
                  <span className="ink-3"> {t("cd.docs.confidence", { n: Math.round(Number(candidate.confidence) * 100) })}</span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {review && (showIssued || showExpires) && (
        <div className="case-doc-dates">
          {showIssued && (
            <Field label={t("cd.docs.issuedAt")} required={false}>
              {(control) => <Input {...control} type="date" value={draft.issued} onChange={(event) => onDraft({ issued: event.target.value })} />}
            </Field>
          )}
          {showExpires && (
            <Field label={t("cd.docs.expiresAt")} required={false}>
              {(control) => <Input {...control} type="date" value={draft.expires} onChange={(event) => onDraft({ expires: event.target.value })} />}
            </Field>
          )}
        </div>
      )}

      {review && rejecting && (
        <div className="stack-3">
          <Field label={t("cd.docs.rejectNote")}>
            {(control) => (
              <Textarea {...control} ref={noteRef} rows={2} value={draft.note} onChange={(event) => onDraft({ note: event.target.value })} />
            )}
          </Field>
          <div className="row-wrap">
            <Button variant="danger" size="compact" loading={busy} disabled={!draft.note.trim()} onClick={onConfirmReject}>
              {t("cd.docs.rejectConfirm")}
            </Button>
            <Button variant="ghost" size="compact" onClick={onCancelReject}>
              {t("common.cancel")}
            </Button>
          </div>
        </div>
      )}

      {error && (
        <p role="alert" className="field-error">
          {error}
        </p>
      )}
    </div>
  );
}
