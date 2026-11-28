import { useState } from "react";
import { t, tEnum } from "../../i18n";
import { submitStep, type CaseDetail, type CaseStep } from "../../lib/cases";
import { dateOnly } from "../../lib/format";
import { ApiRequestError } from "../../lib/api";
import { Alert, FieldInput, StatusBadge, parseFieldValue } from "../common";
import { errorText } from "../errorMessage";

const DONE = ["completed", "skipped", "cancelled"];

export default function StepsPanel({
  detail,
  onChanged,
}: {
  detail: CaseDetail;
  onChanged: () => Promise<void>;
}) {
  const grouped = detail.stages.map((stage) => ({
    stage,
    steps: detail.steps.filter((step) => step.stage === stage.key),
  }));
  const loose = detail.steps.filter((step) => !detail.stages.some((s) => s.key === step.stage));
  return (
    <div className="stack">
      {[...grouped, ...(loose.length ? [{ stage: { key: "", name: "" }, steps: loose }] : [])].map(
        ({ stage, steps }) => (
          <section key={stage.key}>
            {stage.name && <h3>{stage.name}</h3>}
            <div className="stack">
              {steps.map((step) => (
                <StepCard key={step.id} detail={detail} step={step} onChanged={onChanged} />
              ))}
            </div>
          </section>
        ),
      )}
    </div>
  );
}

function assigneeLabel(step: CaseStep): string {
  const { type, role, name } = step.assignee;
  if (type === "role") return t("assignee.role", { role: role ?? "" });
  if (type === "participant") return t("assignee.participant", { name: name ?? "" });
  return tEnum("assignee", type);
}

function StepCard({
  detail,
  step,
  onChanged,
}: {
  detail: CaseDetail;
  step: CaseStep;
  onChanged: () => Promise<void>;
}) {
  const active = !DONE.includes(step.status) && step.status !== "blocked";
  const docs = (step.config.fulfills ?? [])
    .map((key) => detail.documents.find((d) => d.key === key))
    .filter((d) => d !== undefined);

  return (
    <article className={`card step step-${step.status}`}>
      <header className="card-head">
        <div>
          <strong>{step.name}</strong>
          <div className="muted small">
            {tEnum("kind", step.kind)} · {assigneeLabel(step)}
            {step.reviewer_role && ` · ${t("steps.reviewBy", { role: step.reviewer_role })}`}
            {step.due_at && ` · ${t("case.due", { date: dateOnly(step.due_at) })}`}
          </div>
        </div>
        <StatusBadge scope="status.step" value={step.status} />
      </header>
      {step.description && <p className="small">{step.description}</p>}

      {step.status === "changes_requested" && step.latest_submission?.review_note && (
        <p className="error small">{t("steps.changesNote", { note: step.latest_submission.review_note })}</p>
      )}

      {docs.length > 0 && active && (
        <div className="small">
          <div className="muted">{t("steps.waitingDocs")}</div>
          <ul className="plain">
            {docs.map((doc) => (
              <li key={doc.key}>
                {doc.label} <StatusBadge scope="status.doc" value={doc.status} />
              </li>
            ))}
          </ul>
        </div>
      )}

      {step.blockers.length > 0 && (
        <div className="small">
          <div className="error">{t("steps.blockedBy")}</div>
          <ul className="plain">
            {step.blockers.map((blocker) => (
              <li key={`${blocker.kind}:${blocker.ref}`}>
                {tEnum("blocker", blocker.kind, { subject: subjectFor(detail, blocker) })}
              </li>
            ))}
          </ul>
        </div>
      )}

      {active && step.can_act && <StepActions detail={detail} step={step} onChanged={onChanged} />}
      {active && !step.can_act && <p className="muted small">{t("steps.noPermission")}</p>}
    </article>
  );
}

function subjectFor(detail: CaseDetail, blocker: { kind: string; ref: string }): string {
  return blocker.kind === "document"
    ? (detail.documents.find((d) => d.key === blocker.ref)?.label ?? blocker.ref)
    : (detail.fields.find((f) => f.key === blocker.ref)?.label ?? blocker.ref);
}

function StepActions({
  detail,
  step,
  onChanged,
}: {
  detail: CaseDetail;
  step: CaseStep;
  onChanged: () => Promise<void>;
}) {
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function run(body: Parameters<typeof submitStep>[2], success?: (r: Awaited<ReturnType<typeof submitStep>>) => string) {
    setPending(true);
    setError(null);
    setMessage(null);
    try {
      const result = await submitStep(detail.id, step.key, body);
      setMessage(success ? success(result) : t("steps.done"));
      await onChanged();
    } catch (err) {
      setError(errorText(err));
      if (err instanceof ApiRequestError && err.code === "case.step_blocked") await onChanged();
    } finally {
      setPending(false);
    }
  }

  let body = null;
  if (step.kind === "form") body = <FormAction detail={detail} step={step} pending={pending} run={run} />;
  else if (step.kind === "checklist") body = <ChecklistAction step={step} pending={pending} run={run} />;
  else if (step.kind === "external_action") body = <ExternalAction step={step} detail={detail} pending={pending} run={run} />;
  else if (step.kind === "approval") body = <ApprovalAction step={step} pending={pending} run={run} />;
  else body = <p className="muted small">{t("steps.waitingExternal")}</p>;

  return (
    <div className="review-box">
      {body}
      {error && <Alert>{error}</Alert>}
      {message && <p role="status" className="success">{message}</p>}
    </div>
  );
}

type Runner = (
  body: Parameters<typeof submitStep>[2],
  success?: (r: Awaited<ReturnType<typeof submitStep>>) => string,
) => Promise<void>;

function FormAction({ detail, step, pending, run }: { detail: CaseDetail; step: CaseStep; pending: boolean; run: Runner }) {
  const specs = (step.config.captures ?? [])
    .map((key) => detail.fields.find((f) => f.key === key))
    .filter((f) => f !== undefined);
  const [values, setValues] = useState<Record<string, string>>({});
  const data: Record<string, unknown> = {};
  for (const spec of specs) {
    const parsed = parseFieldValue(spec, values[spec.key] ?? "");
    if (parsed !== undefined) data[spec.key] = parsed;
  }
  return (
    <>
      {specs.map((spec) => (
        <FieldInput
          key={spec.key}
          spec={spec}
          value={values[spec.key] ?? ""}
          onChange={(value) => setValues({ ...values, [spec.key]: value })}
        />
      ))}
      <button type="button" disabled={pending || Object.keys(data).length === 0} onClick={() => run({ data })}>
        {t("steps.form.submit")}
      </button>
    </>
  );
}

function ChecklistAction({ step, pending, run }: { step: CaseStep; pending: boolean; run: Runner }) {
  const items = step.config.items ?? [];
  const [checked, setChecked] = useState<number[]>([]);
  return (
    <>
      {items.map((item, index) => (
        <label key={item} className="checkbox">
          <input
            type="checkbox"
            checked={checked.includes(index)}
            onChange={(e) =>
              setChecked(e.target.checked ? [...checked, index] : checked.filter((i) => i !== index))
            }
          />
          {item}
        </label>
      ))}
      <button type="button" disabled={pending} onClick={() => run({ data: { checked } })}>
        {t("steps.checklist.submit")}
      </button>
    </>
  );
}

function ExternalAction({ step, detail, pending, run }: { step: CaseStep; detail: CaseDetail; pending: boolean; run: Runner }) {
  const [reference, setReference] = useState("");
  const field = detail.fields.find((f) => f.key === step.config.reference_field);
  const needsDocs = (step.config.fulfills ?? []).length > 0;
  return (
    <>
      {step.config.instructions && (
        <p className="small">
          <strong>{t("steps.external.instructions")}:</strong> {step.config.instructions}
        </p>
      )}
      {step.config.platform && <p className="muted small">{t("steps.external.platform", { platform: step.config.platform })}</p>}
      {field && (
        <FieldInput spec={{ type: "text", label: t("steps.external.reference") }} value={reference} onChange={setReference} />
      )}
      {needsDocs && <p className="muted small">{t("steps.external.needsDocs")}</p>}
      <button
        type="button"
        disabled={pending || (Boolean(field) && !reference.trim())}
        onClick={() => run({ data: field ? { reference: reference.trim() } : {} })}
      >
        {t("steps.external.submit")}
      </button>
    </>
  );
}

function ApprovalAction({ step, pending, run }: { step: CaseStep; pending: boolean; run: Runner }) {
  const [note, setNote] = useState("");
  const quorum = step.config.quorum ?? 1;
  const registered = (r: { approvals?: number; quorum?: number }) =>
    t("steps.approval.registered", { approvals: r.approvals ?? 0, quorum: r.quorum ?? quorum });
  return (
    <>
      {quorum > 1 && <p className="muted small">{t("steps.approval.quorum", { quorum })}</p>}
      <label>
        {t("steps.approval.note")}
        <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} />
      </label>
      <div className="actions">
        <button type="button" disabled={pending} onClick={() => run({ decision: "approve", note: note || undefined }, registered)}>
          {t("steps.approval.approve")}
        </button>
        <button type="button" className="secondary" disabled={pending || !note.trim()} onClick={() => run({ decision: "request_changes", note })}>
          {t("steps.approval.requestChanges")}
        </button>
        <button type="button" className="danger" disabled={pending || !note.trim()} onClick={() => run({ decision: "reject", note })}>
          {t("steps.approval.reject")}
        </button>
      </div>
    </>
  );
}
