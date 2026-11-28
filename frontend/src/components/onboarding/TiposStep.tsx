import { useState } from "react";
import { t, type MessageKey } from "../../i18n";
import { CATEGORY_KEYS } from "../../lib/documentCategories";
import { reachStep, updateProgress, useProgress } from "../../mocks/onboarding";
import { Check } from "../ui";
import { StepFooter } from "./StepFooter";
import type { StepProps } from "./types";

export function TiposStep({ userId, go }: StepProps) {
  const progress = useProgress(userId);
  const [error, setError] = useState(false);
  const selected = new Set(progress.categories);

  function toggle(key: string, checked: boolean) {
    const next = new Set(selected);
    if (checked) next.add(key);
    else next.delete(key);
    // Keep the catalog order so the summary and preview are stable.
    updateProgress(userId, { categories: CATEGORY_KEYS.filter((k) => next.has(k)) });
    if (next.size > 0) setError(false);
  }

  return (
    <form
      className="onb-form"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (selected.size === 0) return setError(true);
        reachStep(userId, 2);
        go("equipo");
      }}
    >
      <fieldset className="onb-options" aria-describedby={error ? "onb-tipos-error" : undefined}>
        <legend className="visually-hidden">{t("onboarding.tipos.legend")}</legend>
        {CATEGORY_KEYS.map((key) => (
          <Check
            key={key}
            className="onb-option"
            checked={selected.has(key)}
            onChange={(event) => toggle(key, event.target.checked)}
            label={
              <>
                {t(`onboarding.category.${key}` as MessageKey)}
                <span className="onb-option-hint">{t(`onboarding.categoryHint.${key}` as MessageKey)}</span>
              </>
            }
          />
        ))}
      </fieldset>
      {error && (
        <p id="onb-tipos-error" className="field-error" role="alert">
          {t("onboarding.tipos.required")}
        </p>
      )}
      <StepFooter onBack={() => go("organizacion")} />
    </form>
  );
}
