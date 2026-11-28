import { Play } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";
import { t, tEnum } from "../../i18n";
import { Button } from "../ui";

/** One section of the style guide: serif title, one-line intro, then its blocks. */
export function Section({ id, children }: { id: string; children: ReactNode }) {
  return (
    <section id={id} className="sys-section" aria-labelledby={`${id}-title`}>
      <header className="sys-section-head">
        <h2 id={`${id}-title`} className="t-h1">
          {tEnum("system.section", id)}
        </h2>
        <p className="t-body ink-2">{tEnum("system.intro", id)}</p>
      </header>
      {children}
    </section>
  );
}

/** A titled group inside a section. */
export function Block({ title, note, action, children }: { title: string; note?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <div className="sys-block">
      <div className="sys-block-head">
        <div className="stack-2">
          <h3 className="t-h3">{title}</h3>
          {note && <p className="t-small ink-2 sys-note">{note}</p>}
        </div>
        {action}
      </div>
      {children}
    </div>
  );
}

/** A captioned specimen cell. */
export function Specimen({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <figure className={`sys-specimen ${className ?? ""}`}>
      <div className="sys-specimen-body">{children}</div>
      <figcaption className="t-micro ink-3">{label}</figcaption>
    </figure>
  );
}

export function PlayButton({ onPlay }: { onPlay: () => void }) {
  return (
    <Button variant="secondary" size="compact" icon={Play} onClick={onPlay}>
      {t("system.play")}
    </Button>
  );
}

/** Rows of specimens against a header row of states. */
export function Matrix({ columns, rows }: { columns: string[]; rows: { label: string; cells: ReactNode[] }[] }) {
  const style = { "--cols": columns.length } as CSSProperties;
  return (
    <div className="sys-matrix-wrap">
      <div className="sys-matrix" style={style} role="table">
        <div role="row" className="sys-matrix-row sys-matrix-head">
          <span role="columnheader" />
          {columns.map((column) => (
            <span key={column} role="columnheader" className="t-micro ink-3">
              {column}
            </span>
          ))}
        </div>
        {rows.map((row) => (
          <div role="row" key={row.label} className="sys-matrix-row">
            <span role="rowheader" className="t-small ink-2">
              {row.label}
            </span>
            {row.cells.map((cell, index) => (
              <div role="cell" key={columns[index]} className="sys-matrix-cell">
                {cell}
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
