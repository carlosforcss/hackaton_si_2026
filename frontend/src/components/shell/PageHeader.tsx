import type { ReactNode } from "react";

type Props = {
  title: string;
  description?: string;
  /** At most one primary and one secondary action. */
  primary?: ReactNode;
  secondary?: ReactNode;
};

export function PageHeader({ title, description, primary, secondary }: Props) {
  return (
    <header className="page-header">
      <div className="page-header-text">
        <h1 className="t-h1">{title}</h1>
        {description && <p className="ink-2">{description}</p>}
      </div>
      {(primary || secondary) && (
        <div className="page-header-actions">
          {secondary}
          {primary}
        </div>
      )}
    </header>
  );
}
