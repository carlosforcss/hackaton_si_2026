import { useState } from "react";
import { t, tEnum } from "../../i18n";
import type { AgentPlan, PlanDocumentType } from "../../lib/agent";
import { stepRequirementKeys } from "../../lib/definition";
import { StepCard, assigneeLabel } from "../domain/StepCard";
import { Button, Chip, DefinitionList, Dialog, Identifier, Table, Textarea, type TableColumn } from "../ui";

type Props = {
  plan: AgentPlan;
  applying: boolean;
  /** Translated apply error, shown above the actions. */
  error: string | null;
  onApply: () => void;
  /** Asks for a revised plan; resolves with a translated error message, or null when the plan was replaced. */
  onRevise: (feedback: string) => Promise<string | null>;
  onDiscard: () => void;
};

// Same wording as the /documentos table.
function validityLines(item: PlanDocumentType): string[] {
  const lines: string[] = [];
  if (item.max_age_days) lines.push(t("documents.validity.maxAge", { days: item.max_age_days }));
  if (item.has_expiry) lines.push(t("documents.validity.expiry"));
  return lines.length > 0 ? lines : [t("documents.validity.none")];
}

const DOCUMENT_COLUMNS: TableColumn<PlanDocumentType>[] = [
  {
    key: "name",
    header: t("agent.review.col.document"),
    mobile: "primary",
    cell: (item) => (
      <span className="agent-cell">
        <span>{item.name}</span>
        <Identifier value={item.key} />
      </span>
    ),
  },
  {
    key: "applies",
    header: t("documents.col.appliesTo"),
    cell: (item) =>
      item.applies_to.length > 1 ? t("documents.appliesTo.both") : t(`resources.kind.${item.applies_to[0] ?? "individual"}`),
  },
  { key: "owner", header: t("documents.col.owner"), cell: (item) => t(`documents.owner.${item.ownership}`) },
  {
    key: "validity",
    header: t("documents.col.validity"),
    width: "minmax(0, 1.4fr)",
    cell: (item) => (
      <span className="agent-cell">
        {validityLines(item).map((line) => (
          <span key={line}>{line}</span>
        ))}
      </span>
    ),
  },
  {
    key: "action",
    header: t("agent.review.col.action"),
    mobile: "status",
    cell: () => <Chip>{t("agent.review.willCreate")}</Chip>,
  },
];

function Summary({ plan }: { plan: AgentPlan }) {
  const { definition } = plan;
  return (
    <section className="agent-section" aria-labelledby="agent-review-summary">
      <h2 id="agent-review-summary" className="t-h2">
        {t("agent.review.summary")}
      </h2>
      <DefinitionList
        columns={2}
        items={[
          { label: t("agent.review.name"), value: definition.name },
          { label: t("agent.review.category"), value: tEnum("designer.category", definition.category) },
          { label: t("agent.review.key"), value: <Identifier value={plan.key} /> },
          { label: t("agent.review.prefix"), value: plan.folio_prefix, mono: true },
          {
            label: t("agent.review.sla"),
            value: definition.sla_days ? t("agent.review.slaValue", { days: definition.sla_days }) : t("common.dash"),
          },
        ]}
      />
      <p className="t-body">{plan.summary}</p>
    </section>
  );
}

function Narrative({ plan }: { plan: AgentPlan }) {
  return (
    <section className="agent-section" aria-labelledby="agent-review-how">
      <h2 id="agent-review-how" className="t-h2">
        {t("agent.review.how")}
      </h2>
      <ol className="agent-narrative t-body">
        {plan.narrative.map((line, index) => (
          <li key={index}>{line}</li>
        ))}
      </ol>
    </section>
  );
}

function Documents({ plan }: { plan: AgentPlan }) {
  return (
    <section className="agent-section" aria-labelledby="agent-review-docs">
      <h2 id="agent-review-docs" className="t-h2">
        {t("agent.review.docs")}
      </h2>
      {plan.new_document_types.length > 0 ? (
        <Table
          label={t("agent.review.docs.table")}
          rows={plan.new_document_types}
          columns={DOCUMENT_COLUMNS}
          getRowId={(item) => item.key}
        />
      ) : (
        <p className="t-body ink-2">{t("agent.review.docs.none")}</p>
      )}
      {plan.existing_document_types.length > 0 && (
        <div className="agent-existing">
          <p className="t-ui ink-2">{t("agent.review.docs.existing")}</p>
          <ul className="agent-chips">
            {plan.existing_document_types.map((item) => (
              <li key={item.key}>
                <Chip>{item.name}</Chip>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

function Steps({ plan }: { plan: AgentPlan }) {
  const { definition } = plan;
  const requirementLabels = new Map(definition.requirements.map((item) => [item.key, item.label]));
  const partyRoleLabels = Object.fromEntries(definition.party_roles.map((role) => [role.role, role.label]));
  const known = new Set(definition.stages.map((stage) => stage.key));
  const groups = [
    ...definition.stages.map((stage) => ({
      key: stage.key,
      title: stage.name,
      steps: definition.steps.filter((step) => step.stage === stage.key),
    })),
    {
      key: "",
      title: t("agent.review.noStage"),
      steps: definition.steps.filter((step) => !step.stage || !known.has(step.stage)),
    },
  ].filter((group) => group.steps.length > 0);

  return (
    <section className="agent-section" aria-labelledby="agent-review-steps">
      <h2 id="agent-review-steps" className="t-h2">
        {t("agent.review.steps")}
      </h2>
      {groups.map((group) => (
        <div key={group.key} className="agent-stage stack-3">
          {(definition.stages.length > 0 || group.key !== "") && <h3 className="t-h3">{group.title}</h3>}
          <div className="stack-3">
            {group.steps.map((step) => (
              <StepCard
                key={step.key}
                name={step.name}
                kind={step.kind}
                assignee={assigneeLabel(step.assignee, partyRoleLabels)}
                fulfills={stepRequirementKeys(step).flatMap((key) => requirementLabels.get(key) ?? [])}
                needsReview={step.review?.required === true}
                tabIndex={-1}
              />
            ))}
          </div>
        </div>
      ))}
    </section>
  );
}

function DataAndParties({ plan }: { plan: AgentPlan }) {
  const { definition } = plan;
  return (
    <section className="agent-section" aria-labelledby="agent-review-data">
      <h2 id="agent-review-data" className="t-h2">
        {t("agent.review.data")}
      </h2>
      <div className="agent-lists">
        <div className="stack-2">
          <h3 className="t-h3">{t("agent.review.fields")}</h3>
          {definition.fields.length > 0 ? (
            <ul className="agent-list">
              {definition.fields.map((field) => (
                <li key={field.key}>
                  <span className="t-ui">{field.label}</span>
                  <span className="t-small ink-2">{tEnum("designer.fieldType", field.type)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="t-ui ink-2">{t("agent.review.fields.none")}</p>
          )}
        </div>
        <div className="stack-2">
          <h3 className="t-h3">{t("agent.review.roles")}</h3>
          <ul className="agent-list">
            {definition.party_roles.map((role) => (
              <li key={role.role}>
                <span className="agent-role-name">
                  <span className="t-ui">{role.label}</span>
                  {role.primary && <Chip>{t("agent.review.titular")}</Chip>}
                </span>
                <span className="t-small ink-2">{role.kinds.map((kind) => tEnum("designer.partyKind", kind)).join(", ")}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

export function PlanReview({ plan, applying, error, onApply, onRevise, onDiscard }: Props) {
  const [revising, setRevising] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [regenerating, setRegenerating] = useState(false);
  const [reviseError, setReviseError] = useState<string | null>(null);
  const [discardOpen, setDiscardOpen] = useState(false);
  const busy = applying || regenerating;

  async function regenerate() {
    const text = feedback.trim();
    if (!text || busy) return;
    setRegenerating(true);
    setReviseError(null);
    const failure = await onRevise(text);
    setRegenerating(false);
    if (failure === null) {
      setFeedback("");
      setRevising(false);
    } else {
      setReviseError(failure);
    }
  }

  return (
    <div className="agent-review stack-6">
      <Summary plan={plan} />
      <Narrative plan={plan} />
      <Documents plan={plan} />
      <Steps plan={plan} />
      <DataAndParties plan={plan} />

      <footer className="agent-footer stack-4">
        {error && (
          <p className="field-error" role="alert">
            {error}
          </p>
        )}
        {applying && (
          <p role="status" className="t-ui ink-2">
            {t("agent.applying")}
          </p>
        )}
        {revising && (
          <div className="agent-revise stack-3">
            <label htmlFor="agent-feedback" className="field-label">
              {t("agent.revise.label")}
            </label>
            <Textarea
              id="agent-feedback"
              rows={3}
              maxLength={2000}
              value={feedback}
              readOnly={regenerating}
              placeholder={t("agent.revise.placeholder")}
              aria-invalid={reviseError ? true : undefined}
              onChange={(event) => setFeedback(event.target.value)}
            />
            {reviseError && (
              <p className="field-error" role="alert">
                {reviseError}
              </p>
            )}
            <div>
              <Button loading={regenerating} disabled={applying || (!regenerating && feedback.trim() === "")} onClick={() => void regenerate()}>
                {t("agent.revise.submit")}
              </Button>
            </div>
          </div>
        )}
        <div className="agent-actions">
          <Button variant="primary" loading={applying} disabled={regenerating} onClick={onApply}>
            {t("agent.apply")}
          </Button>
          <Button disabled={busy} aria-expanded={revising} onClick={() => setRevising((open) => !open)}>
            {t("agent.revise")}
          </Button>
          <Button variant="ghost" disabled={busy} onClick={() => setDiscardOpen(true)}>
            {t("agent.discard")}
          </Button>
        </div>
      </footer>

      <Dialog
        open={discardOpen}
        onOpenChange={setDiscardOpen}
        title={t("agent.discard.title", { name: plan.definition.name })}
        description={t("agent.discard.body")}
        footer={
          <>
            <Button onClick={() => setDiscardOpen(false)}>{t("common.cancel")}</Button>
            <Button variant="danger" onClick={onDiscard}>
              {t("agent.discard.confirm")}
            </Button>
          </>
        }
      />
    </div>
  );
}
