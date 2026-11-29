import { t } from "../../i18n";
import type { AgentPlan, AppliedPlan } from "../../lib/agent";
import { Ficha } from "../domain/Ficha";
import { Button, Identifier, StatusBadge } from "../ui";
import { Celebration } from "./Celebration";

type Props = {
  plan: AgentPlan;
  result: AppliedPlan;
  onReset: () => void;
  /** Inside the onboarding: the only way on is "Continuar". */
  onContinue?: () => void;
};

export function PlanResult({ plan, result, onReset, onContinue }: Props) {
  return (
    <div className="agent-result stack-5">
      <Celebration />
      <div className="agent-result-ficha">
        <Ficha
          eyebrow={t("agent.result.eyebrow")}
          title={plan.definition.name}
          badge={<StatusBadge kind="flow" value="draft" label={t("agent.result.draft")} />}
          meta={[
            { label: t("agent.result.key"), value: <Identifier value={result.key} /> },
            { label: t("agent.result.created"), value: result.created_document_types.length },
            { label: t("agent.result.reused"), value: result.reused_document_types.length },
          ]}
          next={t("agent.result.next")}
        />
      </div>
      <div className="agent-actions agent-result-actions">
        {onContinue ? (
          <Button variant="primary" size="large" onClick={onContinue}>
            {t("agent.result.continue")}
          </Button>
        ) : (
          <>
            <Button variant="primary" href={`/flujos/${result.version_id}`}>
              {t("agent.result.open")}
            </Button>
            <Button href="/documentos">{t("agent.result.documents")}</Button>
            <Button variant="ghost" onClick={onReset}>
              {t("agent.result.another")}
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
