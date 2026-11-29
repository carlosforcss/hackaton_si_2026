import { ChevronDown, ChevronUp } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { t, tEnum } from "../../../i18n";
import { ApiRequestError } from "../../../lib/api";
import { authorizeStep, submitStep, type CaseDetail, type CaseStep } from "../../../lib/cases";
import { formatDateUi } from "../../../lib/format";
import { nextAction } from "../../../lib/nextAction";
import { toast } from "../../../lib/toast";
import { errorText } from "../../errorMessage";
import { caseStepCardProps, StepCard } from "../../domain/StepCard";
import { DiasHabiles } from "../../moments/DiasHabiles";
import { Button, Check, DefinitionList, EmptyState, Field, IconButton, StatusBadge, Textarea } from "../../ui";
import { FieldInput, parseFieldValue } from "./FieldInput";

const DONE = ["completed", "skipped", "cancelled"];

type Props = {
  detail: CaseDetail;
  onChanged: () => Promise<void>;
  /** Step key to open and scroll to (from `#paso-<key>`); defaults to the next step. */
  focusStepKey?: string;
};

/** Body of `POST /api/cases/:id/steps/:key/submissions`. */
export interface StepSubmission {
  data?: Record<string, unknown>;
  decision?: string;
  note?: string;
}

/** Reply of the submission endpoint; approvals and quorum are present for approval steps. */
export interface StepSubmissionResult {
  status: string;
  approvals?: number;
  quorum?: number;
}

type Run = (body: StepSubmission, success?: (result: StepSubmissionResult) => string) => Promise<void>;

export function stepElementId(key: string): string {
  return `paso-${key}`;
}

/** Stages as serif sections; each step is a card that expands in place with its actions. */
export default function PasosTab({ detail, onChanged, focusStepKey }: Props) {
  const next = useMemo(() => nextAction(detail), [detail]);
  const [open, setOpen] = useState<Set<string>>(() => {
    const first = focusStepKey ?? (next.kind === "step" ? next.step.key : undefined);
    return new Set(first ? [first] : []);
  });

  useEffect(() => {
    if (!focusStepKey) return;
    setOpen((current) => new Set(current).add(focusStepKey));
    document.getElementById(stepElementId(focusStepKey))?.scrollIntoView({ block: "center" });
  }, [focusStepKey]);

  const docLabels = useMemo(() => Object.fromEntries(detail.documents.map((d) => [d.key, d.label])), [detail.documents]);
  const partyRoleLabels = useMemo(
    () => Object.fromEntries(detail.parties.map((party) => [party.role, party.role_label])),
    [detail.parties],
  );

  if (detail.steps.length === 0) return <EmptyState title={t("cd.steps.empty")} />;

  const known = new Set(detail.stages.map((stage) => stage.key));
  const groups = detail.stages
    .map((stage) => ({ key: stage.key, name: stage.name, steps: detail.steps.filter((step) => step.stage === stage.key) }))
    .filter((group) => group.steps.length > 0);
  const loose = detail.steps.filter((step) => !step.stage || !known.has(step.stage));
  if (loose.length > 0) groups.unshift({ key: "", name: "", steps: loose });

  function toggle(key: string) {
    setOpen((current) => {
      const copy = new Set(current);
      if (!copy.delete(key)) copy.add(key);
      return copy;
    });
  }

  return (
    <div className="case-steps">
      {groups.map((group) => (
        <section key={group.key || "loose"} className="case-stage" aria-label={group.name || t("cd.steps.list")}>
          {group.name && <h2 className="t-h2 case-stage-title">{group.name}</h2>}
          <div className="case-step-list">
            {group.steps.map((step) => (
              <CaseStepCard
                key={step.id}
                detail={detail}
                step={step}
                docLabels={docLabels}
                partyRoleLabels={partyRoleLabels}
                expanded={open.has(step.key)}
                onToggle={() => toggle(step.key)}
                onChanged={onChanged}
              />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

function CaseStepCard({
  detail,
  step,
  docLabels,
  partyRoleLabels,
  expanded,
  onToggle,
  onChanged,
}: {
  detail: CaseDetail;
  step: CaseStep;
  docLabels: Record<string, string>;
  partyRoleLabels: Record<string, string>;
  expanded: boolean;
  onToggle: () => void;
  onChanged: () => Promise<void>;
}) {
  const id = stepElementId(step.key);
  const bodyId = `${id}-detalle`;
  return (
    <StepCard
      {...caseStepCardProps(step, docLabels, partyRoleLabels)}
      id={id}
      tabIndex={-1}
      className="case-step"
      onClick={(event) => {
        if (!(event.target as HTMLElement).closest(".step-card-expanded, button, a, input, select, textarea, label")) onToggle();
      }}
      actions={
        <IconButton
          icon={expanded ? ChevronUp : ChevronDown}
          label={t(expanded ? "cd.steps.collapse" : "cd.steps.expand", { step: step.name })}
          aria-expanded={expanded}
          aria-controls={bodyId}
          size="compact"
          onClick={onToggle}
        />
      }
    >
      {expanded && (
        <div id={bodyId}>
          <StepBody detail={detail} step={step} onChanged={onChanged} />
        </div>
      )}
    </StepCard>
  );
}

function subjectFor(detail: CaseDetail, blocker: { kind: string; ref: string }): string {
  return blocker.kind === "document"
    ? (detail.documents.find((d) => d.key === blocker.ref)?.label ?? blocker.ref)
    : (detail.fields.find((f) => f.key === blocker.ref)?.label ?? blocker.ref);
}

function StepBody({ detail, step, onChanged }: { detail: CaseDetail; step: CaseStep; onChanged: () => Promise<void> }) {
  const active = !DONE.includes(step.status) && step.status !== "blocked";
  const docs = (step.config.fulfills ?? [])
    .map((key) => detail.documents.find((d) => d.key === key))
    .filter((d) => d !== undefined);
  const facts = [
    ...(step.reviewer_role
      ? [{ label: t("stepcard.needsReview"), value: t("cd.steps.reviewBy", { role: tEnum("stepcard.role", step.reviewer_role) }) }]
      : []),
    ...(step.due_at
      ? [{ label: t("cd.steps.due"), value: DONE.includes(step.status) ? formatDateUi(step.due_at) : <DiasHabiles due={step.due_at} /> }]
      : []),
  ];

  return (
    <div className="case-step-body">
      {step.description && <p className="t-small ink-2">{step.description}</p>}
      {facts.length > 0 && <DefinitionList items={facts} columns={2} />}

      {step.status === "changes_requested" && step.latest_submission?.review_note && (
        <p className="t-small case-danger">{t("cd.steps.changesNote", { note: step.latest_submission.review_note })}</p>
      )}

      {docs.length > 0 && active && (
        <div className="stack-2">
          <p className="t-small ink-2">{t("cd.steps.waitingDocs")}</p>
          <ul className="case-plain">
            {docs.map((doc) => (
              <li key={doc.key} className="row-wrap">
                <span className="t-ui">{doc.label}</span>
                <StatusBadge kind="document" value={doc.status} />
              </li>
            ))}
          </ul>
        </div>
      )}

      {step.blockers.length > 0 && (
        <div className="stack-2">
          <p className="t-small case-danger">{t("cd.steps.blockedBy")}</p>
          <ul className="case-plain">
            {step.blockers.map((blocker) => (
              <li key={`${blocker.kind}:${blocker.ref}`} className="t-small">
                {tEnum("blocker", blocker.kind, { subject: subjectFor(detail, blocker) })}
              </li>
            ))}
          </ul>
        </div>
      )}

      {step.can_override && <ManagerAuthorize detail={detail} step={step} onChanged={onChanged} />}
      {active && step.can_act && <StepActions detail={detail} step={step} onChanged={onChanged} />}
      {active && !step.can_act && <p className="t-small ink-2">{t("cd.steps.noPermission")}</p>}
    </div>
  );
}

/** Demo shortcut for the manager: authorize an approval at once, whatever its state. */
function ManagerAuthorize({ detail, step, onChanged }: { detail: CaseDetail; step: CaseStep; onChanged: () => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirm() {
    setPending(true);
    setError(null);
    try {
      await authorizeStep(detail.id, step.key, note.trim() || undefined);
      toast({ title: t("cd.steps.override.done") });
      await onChanged();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setPending(false);
    }
  }

  if (!open) {
    return (
      <div className="case-actions-box">
        <Button variant="primary" onClick={() => setOpen(true)}>
          {t("cd.steps.override.button")}
        </Button>
      </div>
    );
  }
  return (
    <div className="case-actions-box">
      <p className="t-small ink-2">{t("cd.steps.override.notice")}</p>
      <Field label={t("cd.steps.override.note")}>
        {(control) => <Textarea {...control} value={note} onChange={(event) => setNote(event.target.value)} rows={2} />}
      </Field>
      <div className="row-wrap">
        <Button variant="primary" loading={pending} onClick={() => void confirm()}>
          {t("cd.steps.override.confirm")}
        </Button>
        <Button variant="ghost" onClick={() => setOpen(false)}>
          {t("resources.cancel")}
        </Button>
      </div>
      {error && (
        <p role="alert" className="field-error">
          {error}
        </p>
      )}
    </div>
  );
}

function StepActions({ detail, step, onChanged }: { detail: CaseDetail; step: CaseStep; onChanged: () => Promise<void> }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const run: Run = async (body, success) => {
    setPending(true);
    setError(null);
    try {
      const result = await submitStep(detail.id, step.key, body);
      toast({ title: success ? success(result) : t("cd.steps.done") });
      await onChanged();
    } catch (err) {
      setError(errorText(err));
      if (err instanceof ApiRequestError && err.code === "case.step_blocked") await onChanged();
    } finally {
      setPending(false);
    }
  };

  let body;
  if (step.kind === "form") body = <FormAction detail={detail} step={step} pending={pending} run={run} />;
  else if (step.kind === "checklist") body = <ChecklistAction step={step} pending={pending} run={run} />;
  else if (step.kind === "external_action") body = <ExternalAction step={step} detail={detail} pending={pending} run={run} />;
  else if (step.kind === "approval") body = <ApprovalAction step={step} pending={pending} run={run} />;
  else body = <p className="t-small ink-2">{t("cd.steps.waitingExternal")}</p>;

  return (
    <div className="case-actions-box">
      {body}
      {error && (
        <p role="alert" className="field-error">
          {error}
        </p>
      )}
    </div>
  );
}

type ActionProps = { step: CaseStep; pending: boolean; run: Run };

function FormAction({ detail, step, pending, run }: ActionProps & { detail: CaseDetail }) {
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
      <div>
        <Button variant="primary" loading={pending} disabled={Object.keys(data).length === 0} onClick={() => void run({ data })}>
          {t("cd.steps.form.submit")}
        </Button>
      </div>
    </>
  );
}

function ChecklistAction({ step, pending, run }: ActionProps) {
  const items = step.config.items ?? [];
  const [checked, setChecked] = useState<number[]>([]);
  return (
    <>
      <div className="stack-2">
        {items.map((item, index) => (
          <Check
            key={item}
            label={item}
            checked={checked.includes(index)}
            onChange={(event) => setChecked(event.target.checked ? [...checked, index] : checked.filter((i) => i !== index))}
          />
        ))}
      </div>
      <div>
        <Button variant="primary" loading={pending} onClick={() => void run({ data: { checked } })}>
          {t("cd.steps.checklist.submit")}
        </Button>
      </div>
    </>
  );
}

function ExternalAction({ step, detail, pending, run }: ActionProps & { detail: CaseDetail }) {
  const [reference, setReference] = useState("");
  const field = detail.fields.find((f) => f.key === step.config.reference_field);
  const needsDocs = (step.config.fulfills ?? []).length > 0;
  return (
    <>
      {step.config.instructions && <p className="t-ui">{t("cd.steps.external.instructions", { text: step.config.instructions })}</p>}
      {step.config.platform && <p className="t-small ink-2">{t("cd.steps.external.platform", { platform: step.config.platform })}</p>}
      {field && <FieldInput spec={{ type: "text", label: t("cd.steps.external.reference") }} value={reference} onChange={setReference} />}
      {needsDocs && <p className="t-small ink-2">{t("cd.steps.external.needsDocs")}</p>}
      <div>
        <Button
          variant="primary"
          loading={pending}
          disabled={Boolean(field) && !reference.trim()}
          onClick={() => void run({ data: field ? { reference: reference.trim() } : {} })}
        >
          {t("cd.steps.external.submit")}
        </Button>
      </div>
    </>
  );
}

function ApprovalAction({ step, pending, run }: ActionProps) {
  const [note, setNote] = useState("");
  const quorum = step.config.quorum ?? 1;
  const registered = (result: StepSubmissionResult) =>
    t("cd.steps.approval.registered", { approvals: result.approvals ?? 0, quorum: result.quorum ?? quorum });
  return (
    <>
      {quorum > 1 && <p className="t-small ink-2">{t("cd.steps.approval.quorum", { quorum })}</p>}
      <Field label={t("cd.steps.approval.note")}>
        {(control) => <Textarea {...control} value={note} onChange={(event) => setNote(event.target.value)} rows={2} />}
      </Field>
      <div className="row-wrap">
        <Button variant="primary" loading={pending} onClick={() => void run({ decision: "approve", note: note || undefined }, registered)}>
          {t("cd.steps.approval.approve")}
        </Button>
        <Button disabled={pending || !note.trim()} onClick={() => void run({ decision: "request_changes", note })}>
          {t("cd.steps.approval.requestChanges")}
        </Button>
        <Button variant="danger" disabled={pending || !note.trim()} onClick={() => void run({ decision: "reject", note })}>
          {t("cd.steps.approval.reject")}
        </Button>
      </div>
    </>
  );
}
