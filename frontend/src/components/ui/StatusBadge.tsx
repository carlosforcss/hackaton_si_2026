import { tEnum } from "../../i18n";

export type StatusKind = "step" | "document" | "value" | "case" | "flow";

const TONE: Record<StatusKind, Record<string, "success" | "warning" | "danger" | "brand" | "neutral">> = {
  step: {
    blocked: "neutral", ready: "brand", in_progress: "brand", in_review: "warning",
    changes_requested: "warning", completed: "success", skipped: "neutral", cancelled: "neutral",
  },
  document: {
    pending: "neutral", in_review: "warning", valid: "success", rejected: "danger", expired: "danger", waived: "neutral",
  },
  value: { suggested: "neutral", confirmed: "success", rejected: "danger", superseded: "neutral" },
  case: { draft: "neutral", open: "brand", on_hold: "warning", completed: "success", cancelled: "neutral", rejected: "danger" },
  flow: { draft: "warning", published: "success", archived: "neutral" },
};

type Props = {
  kind: StatusKind;
  value: string;
  /** Overrides the translated word (e.g. "Versión 2, borrador"). */
  label?: string;
  /** Forces a tone for free-text badges (integrity results, "Próximamente"). */
  tone?: "success" | "warning" | "danger" | "brand" | "neutral";
};

/** A 6 px square dot plus a word; status never relies on color alone. */
export function StatusBadge({ kind, value, label, tone }: Props) {
  const resolved = tone ?? TONE[kind][value] ?? "neutral";
  return (
    <span className={`badge badge-${resolved}`}>
      <span className="badge-dot" aria-hidden="true" />
      {label ?? tEnum(`status.${kind}`, value)}
    </span>
  );
}

/** Neutral chip with no dot (document chips, role names). */
export function Chip({ children }: { children: React.ReactNode }) {
  return <span className="chip">{children}</span>;
}
