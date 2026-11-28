import { forwardRef, useImperativeHandle } from "react";
import { t } from "../../i18n";
import type { FlowDefinition } from "../../lib/definition";
import type { DesignerAction } from "../../lib/designerReducer";
import { Input, StatusBadge } from "../ui";

export type AgentHookHandle = {
  /** Entry point of the future agent: replaces the whole draft so the columns fill in. */
  applyDraft: (definition: FlowDefinition) => void;
};

/** Disabled one-line input above the canvas; the agent will drive the designer through `applyDraft`. */
export const AgentHook = forwardRef<AgentHookHandle, { dispatch: (action: DesignerAction) => void }>(function AgentHook(
  { dispatch },
  ref,
) {
  useImperativeHandle(ref, () => ({ applyDraft: (definition) => dispatch({ type: "replaceDefinition", definition }) }), [dispatch]);
  return (
    <div className="designer-agent">
      <Input aria-label={t("designer.agent.label")} placeholder={t("designer.agent.placeholder")} disabled />
      <StatusBadge kind="flow" value="draft" tone="neutral" label={t("common.comingSoon")} />
    </div>
  );
});
