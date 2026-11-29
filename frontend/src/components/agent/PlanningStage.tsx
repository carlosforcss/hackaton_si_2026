import { Check } from "lucide-react";
import { useEffect, useState } from "react";
import { t, type MessageKey } from "../../i18n";
import { AgentOrb } from "./AgentOrb";

const STEPS = [1, 2, 3, 4] as const;
const STEP_MS = 4500;

/** What the assistant is doing while the plan is generated: the stages tick off one by one and cards take shape. */
export function PlanningStage() {
  const [active, setActive] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setActive((current) => Math.min(current + 1, STEPS.length - 1)), STEP_MS);
    return () => window.clearInterval(id);
  }, []);

  return (
    <div className="agent-planning">
      <AgentOrb state="thinking" size="lg" />
      <ol className="agent-checklist">
        {STEPS.map((step, index) => (
          <li key={step} data-state={index < active ? "done" : index === active ? "active" : "todo"}>
            <span className="agent-checklist-mark" aria-hidden="true">
              {index < active ? <Check size={14} strokeWidth={2.5} /> : <span className="agent-checklist-dot" />}
            </span>
            <span className="t-ui" role={index === active ? "status" : undefined}>
              {t(`agent.planning.${step}` as MessageKey)}
            </span>
          </li>
        ))}
      </ol>
      <div className="agent-materialize" aria-hidden="true">
        <span />
        <span />
        <span />
      </div>
    </div>
  );
}
