type Step = { key: string; label: string };

type Props = { steps: Step[]; current: string; reached?: number; onSelect?: (key: string) => void; label: string };

/** Numbered stepper for the wizard (a true sequence). Steps beyond `reached` are disabled. */
export function Stepper({ steps, current, reached = steps.length - 1, onSelect, label }: Props) {
  const currentIndex = steps.findIndex((step) => step.key === current);
  return (
    <ol className="stepper" aria-label={label}>
      {steps.map((step, index) => {
        const state = index === currentIndex ? "current" : index < currentIndex ? "done" : "todo";
        return (
          <li key={step.key} className={`stepper-item stepper-${state}`}>
            <button
              type="button"
              disabled={index > reached || !onSelect}
              onClick={() => onSelect?.(step.key)}
              aria-current={state === "current" ? "step" : undefined}
            >
              <span className="stepper-number num">{index + 1}</span>
              <span>{step.label}</span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}
