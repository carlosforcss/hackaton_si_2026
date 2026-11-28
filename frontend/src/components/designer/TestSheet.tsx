import { RotateCcw } from "lucide-react";
import { useMemo, useState } from "react";
import { t } from "../../i18n";
import type { FlowDefinition } from "../../lib/definition";
import { completeStep, simulateCase } from "../../lib/simulateCase";
import { assigneeLabel, StepCard } from "../domain/StepCard";
import { Ficha } from "../domain/Ficha";
import { Button, Field, MockNotice, Select, Sheet } from "../ui";
import { PortalPreview } from "./PortalPreview";

type Props = { open: boolean; onOpenChange: (open: boolean) => void; definition: FlowDefinition };

function TestBody({ definition }: { definition: FlowDefinition }) {
  const [state, setState] = useState(() => simulateCase(definition));
  const [role, setRole] = useState(definition.party_roles[0]?.role ?? "");
  const roleLabels = useMemo(
    () => Object.fromEntries(definition.party_roles.map((entry) => [entry.role, entry.label])),
    [definition.party_roles],
  );
  const labels = useMemo(() => Object.fromEntries(definition.requirements.map((entry) => [entry.key, entry.label])), [definition.requirements]);
  const next = state.steps.find((step) => step.status === "ready");
  const groups = [
    { key: "", name: t("designer.canvas.noStage"), steps: state.steps.filter((step) => !step.stage || !definition.stages.some((stage) => stage.key === step.stage)) },
    ...definition.stages.map((stage) => ({ key: stage.key, name: stage.name, steps: state.steps.filter((step) => step.stage === stage.key) })),
  ].filter((group) => group.steps.length > 0);

  return (
    <div className="designer-test">
      <section className="designer-test-pane stack-4" aria-label={t("designer.test.internal")}>
        <h3 className="t-h3">{t("designer.test.internal")}</h3>
        <Ficha
          compact
          title={definition.name || t("designer.test.untitled")}
          folio={state.folio}
          status={state.status}
          meta={[]}
          next={next ? `${next.name}, ${assigneeLabel(next.assignee, roleLabels)}` : t("designer.test.nothingNext")}
        />
        <div className="row">
          <p className="t-small ink-2 spacer">{t("designer.test.progress", { n: state.progress })}</p>
          <Button size="compact" icon={RotateCcw} onClick={() => setState(simulateCase(definition))}>
            {t("designer.test.reset")}
          </Button>
        </div>
        {groups.map((group) => (
          <div key={group.key || "__none__"} className="stack-2">
            <h4 className="t-ui ink-2">{group.name}</h4>
            {group.steps.map((step) => (
              <StepCard
                key={step.key}
                name={step.name}
                kind={step.kind}
                status={step.status}
                assignee={assigneeLabel(step.assignee, roleLabels)}
                fulfills={(step.config.fulfills ?? []).map((key) => labels[key] ?? key)}
                needsReview={step.requires_review}
                actions={
                  step.status === "ready" ? (
                    <Button size="compact" variant="primary" onClick={() => setState((current) => completeStep(current, definition, step.key))}>
                      {t("designer.test.complete")}
                    </Button>
                  ) : undefined
                }
              />
            ))}
          </div>
        ))}
      </section>
      <section className="designer-test-pane stack-4" aria-label={t("designer.test.portal")}>
        <div className="row">
          <h3 className="t-h3 spacer">{t("designer.test.portal")}</h3>
        </div>
        <Field label={t("designer.test.viewAs")}>
          {(props) => (
            <Select {...props} value={role} onChange={(event) => setRole(event.target.value)}>
              {definition.party_roles.map((entry) => (
                <option key={entry.role} value={entry.role}>
                  {entry.label || entry.role}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <PortalPreview state={state} definition={definition} role={role} />
        <MockNotice message="designer.test.notice" />
      </section>
    </div>
  );
}

/** Full-width simulator: nothing persists and nothing calls the API. */
export function TestSheet({ open, onOpenChange, definition }: Props) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange} width="full" title={t("designer.test.title")} description={t("designer.test.description")}>
      <TestBody definition={definition} />
    </Sheet>
  );
}
