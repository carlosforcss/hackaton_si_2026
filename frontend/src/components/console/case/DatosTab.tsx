import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { t, tEnum } from "../../../i18n";
import { confirmField, type Candidate, type CaseDetail, type CaseField } from "../../../lib/cases";
import { displayValue, formatMoney } from "../../../lib/format";
import { toast } from "../../../lib/toast";
import { errorText } from "../../errorMessage";
import { ConflictPanel } from "../../domain/ConflictPanel";
import { SourceRef } from "../../domain/SourceRef";
import { discardedNote } from "../../moments/Careo";
import { Button, EmptyState } from "../../ui";
import { FieldInput, parseFieldValue } from "./FieldInput";
import { liveKey, viewKey, type CaseBundle } from "./useCaseBundle";

type Props = {
  detail: CaseDetail;
  onChanged: () => Promise<void>;
  /** Name of the signed-in user, printed in the careo note of a resolved conflict. */
  userName?: string;
};

type ConfirmBody = { value_id: string } | { value: unknown };
type ConfirmVars = { fieldKey: string; body: ConfirmBody; resolution?: Resolution };
type Resolution = { chosenId: string; note: string };

/** The detail as it will look once the server accepts the confirmation. */
export function applyConfirmation(detail: CaseDetail, fieldKey: string, body: ConfirmBody): CaseDetail {
  return {
    ...detail,
    fields: detail.fields.map((field) => {
      if (field.key !== fieldKey) return field;
      if ("value_id" in body) {
        const chosen = field.candidates.find((candidate) => candidate.id === body.value_id);
        return {
          ...field,
          confirmed: chosen ? chosen.value : field.confirmed,
          conflict: false,
          candidates: field.candidates.map((candidate) =>
            candidate.id === body.value_id ? { ...candidate, status: "confirmed" as const } : candidate,
          ),
        };
      }
      return { ...field, confirmed: body.value, conflict: false };
    }),
  };
}

function candidateSource(candidate: Candidate): string {
  return candidate.document_label ?? tEnum("source", candidate.source, { document: "" });
}

function showValue(field: CaseField): string {
  if (field.type === "money" && typeof field.confirmed === "number") return formatMoney(field.confirmed);
  return displayValue(field.confirmed);
}

/** Values of the case: where each came from, conflicts between documents, and inline correction. */
export default function DatosTab({ detail, onChanged, userName }: Props) {
  const client = useQueryClient();
  const [resolved, setResolved] = useState<Record<string, Resolution>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});

  const mutation = useMutation({
    mutationFn: (vars: ConfirmVars) => confirmField(detail.id, vars.fieldKey, vars.body),
    onMutate: async (vars) => {
      await client.cancelQueries({ queryKey: viewKey(detail.id) });
      await client.cancelQueries({ queryKey: liveKey(detail.id) });
      const previous = client.getQueryData<CaseBundle>(viewKey(detail.id));
      client.setQueryData<CaseBundle>(viewKey(detail.id), (current) =>
        current ? { ...current, detail: applyConfirmation(current.detail, vars.fieldKey, vars.body) } : current,
      );
      setErrors((current) => ({ ...current, [vars.fieldKey]: "" }));
      if (vars.resolution) setResolved((current) => ({ ...current, [vars.fieldKey]: vars.resolution as Resolution }));
      return { previous };
    },
    onError: (error, vars, context) => {
      if (context?.previous) client.setQueryData(viewKey(detail.id), context.previous);
      setResolved((current) => {
        const { [vars.fieldKey]: _removed, ...rest } = current;
        return rest;
      });
      setErrors((current) => ({ ...current, [vars.fieldKey]: errorText(error) }));
    },
    // The API cannot reverse a confirmation, so the toast has no "Deshacer".
    onSuccess: () => toast({ title: t("cd.fields.confirmed") }),
    onSettled: () => onChanged(),
  });

  if (detail.fields.length === 0) return <EmptyState title={t("cd.fields.empty")} />;

  function chooseCandidate(field: CaseField, candidateId: string) {
    const discarded = field.candidates.filter((candidate) => candidate.id !== candidateId).map(candidateSource);
    const note = discardedNote(discarded.join(", "), userName ?? t("common.dash"), new Date());
    mutation.mutate({
      fieldKey: field.key,
      body: { value_id: candidateId },
      resolution: field.conflict ? { chosenId: candidateId, note } : undefined,
    });
  }

  return (
    <div className="case-data" role="list" aria-label={t("cd.fields.list")}>
      {detail.fields.map((field) => (
        <FieldRow
          key={field.key}
          detail={detail}
          field={field}
          busy={mutation.isPending}
          error={errors[field.key]}
          resolution={resolved[field.key]}
          onChoose={(candidateId) => chooseCandidate(field, candidateId)}
          onWrite={(value) => mutation.mutate({ fieldKey: field.key, body: { value } })}
        />
      ))}
    </div>
  );
}

function FieldRow({
  detail,
  field,
  busy,
  error,
  resolution,
  onChoose,
  onWrite,
}: {
  detail: CaseDetail;
  field: CaseField;
  busy: boolean;
  error: string | undefined;
  resolution: Resolution | undefined;
  onChoose: (candidateId: string) => void;
  onWrite: (value: unknown) => void;
}) {
  const [writing, setWriting] = useState(false);
  const [raw, setRaw] = useState("");
  const confirmed = field.confirmed !== undefined && field.confirmed !== null;
  const confirmedCandidate = field.candidates.find((candidate) => candidate.status === "confirmed");
  const suggested = field.candidates.filter((candidate) => candidate.status === "suggested");
  const showConflict = field.conflict || resolution !== undefined;
  const docFor = (candidate: Candidate) => detail.documents.find((doc) => doc.key === candidate.document);

  const expected = field.sources
    .map((source) =>
      source.requirement ? (detail.documents.find((doc) => doc.key === source.requirement)?.label ?? source.requirement) : (source.integration ?? ""),
    )
    .filter(Boolean)
    .join(", ");

  function save() {
    const value = parseFieldValue(field, raw);
    if (value === undefined) return;
    onWrite(value);
    setWriting(false);
    setRaw("");
  }

  return (
    <article className="case-field" role="listitem">
      <div className="case-field-main">
        <p className="t-small ink-2 case-field-label">{field.label}</p>
        <p className={`case-field-value ${confirmed ? "t-body-lg" : "t-ui ink-3"} ${["money", "integer", "number", "date"].includes(field.type) ? "num" : ""}`}>
          {confirmed ? showValue(field) : t("cd.fields.unconfirmed")}
        </p>
        <p className="case-field-source">
          {confirmedCandidate ? (
            <SourceRef
              doc={docFor(confirmedCandidate)}
              label={candidateSource(confirmedCandidate)}
              confidence={confirmedCandidate.confidence}
              fieldKey={field.key}
            />
          ) : (
            <span className="t-micro ink-3">
              {expected ? t("cd.fields.expected", { sources: expected }) : t("cd.fields.manual")}
            </span>
          )}
        </p>
      </div>

      {showConflict && (
        <ConflictPanel
          field={field}
          documents={detail.documents}
          busy={busy}
          chosenId={resolution?.chosenId}
          resolvedNote={resolution?.note}
          onUse={onChoose}
          onCapture={(value) => {
            const parsed = parseFieldValue(field, value);
            if (parsed !== undefined) onWrite(parsed);
          }}
        />
      )}

      {!field.conflict && suggested.length > 0 && (
        <ul className="case-plain case-suggested">
          {suggested.map((candidate) => (
            <li key={candidate.id} className="case-suggested-row">
              <span className="t-small ink-2">{t("cd.fields.suggested")}</span>
              <span className="mono">{displayValue(candidate.value)}</span>
              <SourceRef doc={docFor(candidate)} label={candidateSource(candidate)} confidence={candidate.confidence} fieldKey={field.key} />
              <Button variant="secondary" size="compact" disabled={busy} onClick={() => onChoose(candidate.id)}>
                {t("cd.fields.confirm")}
              </Button>
            </li>
          ))}
        </ul>
      )}

      {writing ? (
        <form
          className="case-field-edit"
          onSubmit={(event) => {
            event.preventDefault();
            save();
          }}
        >
          <FieldInput spec={field} value={raw} onChange={setRaw} label={t("cd.fields.writeOther")} autoFocus />
          <div className="row-wrap">
            <Button type="submit" variant="primary" size="compact" disabled={busy || parseFieldValue(field, raw) === undefined}>
              {t("cd.fields.save")}
            </Button>
            <Button variant="ghost" size="compact" onClick={() => setWriting(false)}>
              {t("common.cancel")}
            </Button>
          </div>
        </form>
      ) : (
        !showConflict && (
          <div>
            <Button variant="link" size="compact" onClick={() => setWriting(true)}>
              {t("cd.fields.writeOther")}
            </Button>
          </div>
        )
      )}

      {error && (
        <p role="alert" className="field-error">
          {error}
        </p>
      )}
    </article>
  );
}
