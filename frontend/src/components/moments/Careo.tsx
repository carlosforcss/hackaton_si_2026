import { Check } from "lucide-react";
import { useMemo } from "react";
import { t } from "../../i18n";
import { charDiff } from "../../lib/diff";
import { formatTime } from "../../lib/format";
import { Button, Icon } from "../ui";

export type CareoCandidate = { id: string; value: string; source: string; confidence?: number };

type Props = {
  candidates: CareoCandidate[];
  /** When set, the other candidates collapse into the resolved note. */
  chosenId?: string;
  /** Shows "Usar este valor" on every line; omit for a read-only comparison. */
  onChoose?: (id: string) => void;
  /** Replaces the default "Descartado: valor de …" note (see `discardedNote`). */
  resolvedNote?: string;
};

/** "Descartado: valor del acta constitutiva, por Luis Analista, 28 nov 14:32" */
export function discardedNote(source: string, name: string, at: Date | string | number): string {
  const day = new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short" }).format(new Date(at)).replace(/\./g, "");
  return t("careo.discarded", { source, name, date: `${day} ${formatTime(at)}` });
}

/** El careo: candidate values aligned in mono with a character diff; choosing one collapses the rest into a note. */
export function Careo({ candidates, chosenId, onChoose, resolvedNote }: Props) {
  const lines = useMemo(
    () =>
      candidates.map((candidate, index) => {
        const other = index === 0 ? candidates[1] : candidates[0];
        return { candidate, segments: other ? charDiff(candidate.value, other.value) : [{ text: candidate.value, same: true }] };
      }),
    [candidates],
  );
  const resolved = chosenId !== undefined && candidates.some((c) => c.id === chosenId);
  const discarded = resolved ? candidates.filter((c) => c.id !== chosenId) : [];
  const note = resolvedNote ?? discarded.map((c) => t("careo.discardedSource", { source: c.source })).join(" ");

  return (
    <div className="careo" role="group" aria-label={t("careo.title")}>
      {lines.map(({ candidate, segments }) => {
        const chosen = resolved && candidate.id === chosenId;
        const collapsed = resolved && !chosen;
        return (
          <div key={candidate.id} className="careo-line" data-collapsed={collapsed || undefined} aria-hidden={collapsed || undefined}>
            <div className="careo-line-inner">
              <span className="careo-source t-small ink-2">{candidate.source}</span>
              <span className="careo-value" aria-label={t("careo.valueFrom", { source: candidate.source })}>
                {segments.map((segment, i) => (
                  <span key={i} className={segment.same ? "careo-same" : "careo-diff"}>
                    {segment.text}
                  </span>
                ))}
              </span>
              {chosen ? (
                <span className="careo-chosen t-small">
                  <Icon icon={Check} />
                  {t("careo.chosen")}
                </span>
              ) : (
                onChoose &&
                !resolved && (
                  <Button variant="secondary" size="compact" onClick={() => onChoose(candidate.id)}>
                    {t("careo.use")}
                  </Button>
                )
              )}
            </div>
          </div>
        );
      })}
      <div className="careo-note" data-open={(resolved && note !== "") || undefined} aria-live="polite">
        <div className="careo-note-inner t-small ink-2">{resolved ? note : ""}</div>
      </div>
    </div>
  );
}
