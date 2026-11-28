import type { ReactNode } from "react";

type Props = { title: string; action?: ReactNode; secondary?: ReactNode };

/** One sentence on what goes here and one action. No illustrations. */
export function EmptyState({ title, action, secondary }: Props) {
  return (
    <div className="empty">
      <p className="empty-title">{title}</p>
      {(action || secondary) && (
        <div className="row-wrap" style={{ justifyContent: "center" }}>
          {action}
          {secondary}
        </div>
      )}
    </div>
  );
}
