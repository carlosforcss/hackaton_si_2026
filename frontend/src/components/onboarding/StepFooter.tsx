import { t } from "../../i18n";
import { Button } from "../ui";

type Props = {
  onBack?: () => void;
  /** Label of the submit button; defaults to "Continuar". */
  submitLabel?: string;
  loading?: boolean;
  /** Secondary text action, e.g. "Omitir este paso". */
  skip?: { label: string; onClick: () => void };
};

/** Back / Continue row shared by every wizard step. The enclosing element must be a `<form>`. */
export function StepFooter({ onBack, submitLabel, loading, skip }: Props) {
  return (
    <div className="onb-footer">
      {onBack && (
        <Button variant="ghost" onClick={onBack} disabled={loading}>
          {t("onboarding.back")}
        </Button>
      )}
      <span className="spacer" />
      {skip && (
        <Button variant="link" onClick={skip.onClick} disabled={loading}>
          {skip.label}
        </Button>
      )}
      <Button type="submit" variant="primary" loading={loading}>
        {submitLabel ?? t("onboarding.continue")}
      </Button>
    </div>
  );
}
