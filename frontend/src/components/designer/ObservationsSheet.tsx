import { t } from "../../i18n";
import type { ElementRef, ParsedError } from "../../lib/definitionErrors";
import { Button, EmptyState, Sheet } from "../ui";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  errors: ParsedError[];
  /** Selects the element (switching the left tab when needed). */
  onGo: (ref: ElementRef) => void;
  labelFor: (ref: ElementRef) => string | null;
};

/** Every validation observation with an "Ir" button that selects the element it is about. */
export function ObservationsSheet({ open, onOpenChange, errors, onGo, labelFor }: Props) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange} width={480} title={t("designer.observations.title")} description={t("designer.observations.description")}>
      {errors.length === 0 ? (
        <EmptyState title={t("designer.observations.none")} />
      ) : (
        <ul className="designer-observations">
          {errors.map((error, index) => {
            const label = labelFor(error.elementRef);
            return (
              <li key={`${error.path}-${index}`} className="designer-observation">
                <div className="stack-2">
                  {label && <span className="t-ui">{label}</span>}
                  <span className="t-small ink-2">{error.message}</span>
                </div>
                <Button
                  size="compact"
                  onClick={() => {
                    onGo(error.elementRef);
                    onOpenChange(false);
                  }}
                >
                  {t("designer.observations.go")}
                </Button>
              </li>
            );
          })}
        </ul>
      )}
    </Sheet>
  );
}
