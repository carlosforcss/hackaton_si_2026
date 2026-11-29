import { useQueryClient } from "@tanstack/react-query";
import { t } from "../../i18n";
import { reachStep, updateProgress, useProgress } from "../../mocks/onboarding";
import { AgentFlow } from "../agent/AgentHome";
import { Button } from "../ui";
import type { StepProps } from "./types";

/** The first flow is created with the agent; there is no way past this step without it. */
export function FlujoStep({ userId, go }: StepProps) {
  const progress = useProgress(userId);
  const queryClient = useQueryClient();

  return (
    <div className="onb-form onb-agent">
      {progress.flowId && progress.flowName && (
        <div className="onb-agent-done">
          <p className="t-ui">{t("onboarding.flujo.already", { name: progress.flowName })}</p>
          <Button variant="primary" onClick={() => go("resumen")}>
            {t("onboarding.flujo.continue")}
          </Button>
        </div>
      )}
      <AgentFlow
        embedded={{
          storageKey: `folio.agent.onboarding.${userId}`,
          onApplied: (plan, result) => {
            void queryClient.invalidateQueries({ queryKey: ["case-types"] });
            updateProgress(userId, {
              caseTypeId: result.case_type_id,
              flowId: result.version_id,
              flowName: plan.definition.name,
              template: null,
            });
            reachStep(userId, 4);
          },
          onContinue: () => go("resumen"),
        }}
      />
      <div className="onb-footer">
        <Button variant="ghost" onClick={() => go("equipo")}>
          {t("onboarding.back")}
        </Button>
      </div>
    </div>
  );
}
