import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { t } from "../../i18n";
import type { CaseStatus } from "../../lib/cases";
import { DefinitionList, Identifier, StatusBadge } from "../ui";

export type FichaMeta = { label: string; value: ReactNode; mono?: boolean };

export type FichaProps = {
  /** Flow name; with `flowVersion` renders "Crédito PyME, versión 1" above the title. Omit both for records that are not cases. */
  flowName?: string;
  flowVersion?: number | string;
  /** Replaces the flow line (party, flow and team detail pages). */
  eyebrow?: ReactNode;
  title: string;
  /** Case status badge at the top right. */
  status?: CaseStatus;
  /** Custom badge for records that are not cases; used when `status` is absent. */
  badge?: ReactNode;
  folio?: string;
  meta: FichaMeta[];
  /** The "what is next, who has it and when" line (without the "Siguiente:" label). */
  next?: ReactNode;
  /** Avatars of the people viewing the record (Presencia), top right. */
  presence?: ReactNode;
  /** Renders the compact sticky variant: title, folio, status and next. */
  compact?: boolean;
  className?: string;
};

function Eyebrow({ flowName, flowVersion, eyebrow }: Pick<FichaProps, "flowName" | "flowVersion" | "eyebrow">) {
  if (eyebrow) return <p className="t-small ink-2 ficha-eyebrow">{eyebrow}</p>;
  if (!flowName) return null;
  return (
    <p className="t-small ink-2 ficha-eyebrow">
      {flowVersion === undefined ? flowName : t("ficha.eyebrow", { name: flowName, version: flowVersion })}
    </p>
  );
}

function Badge({ status, badge }: Pick<FichaProps, "status" | "badge">) {
  if (status) return <StatusBadge kind="case" value={status} />;
  return <>{badge}</>;
}

/** Formal record header: flow line, serif title, definition grid and the "Siguiente" line, split by hairlines. */
export function Ficha(props: FichaProps) {
  const { flowName, flowVersion, eyebrow, title, status, badge, folio, meta, next, presence, compact, className } = props;
  if (compact) {
    return (
      <div className={`ficha-compact ${className ?? ""}`} role="region" aria-label={t("ficha.compact")}>
        <div className="ficha-compact-main">
          <span className="ficha-compact-title t-h3">{title}</span>
          {folio && <Identifier value={folio} />}
          <Badge status={status} badge={badge} />
        </div>
        {next && (
          <p className="ficha-next ficha-compact-next t-small">
            <span className="ink-2">{t("ficha.nextLabel")}</span> {next}
          </p>
        )}
      </div>
    );
  }
  return (
    <section className={`ficha ${className ?? ""}`} aria-label={title}>
      <header className="ficha-head">
        <div className="ficha-titles">
          <Eyebrow flowName={flowName} flowVersion={flowVersion} eyebrow={eyebrow} />
          <h1 className="t-h1 ficha-title">{title}</h1>
        </div>
        <div className="ficha-aside">
          {presence}
          <Badge status={status} badge={badge} />
        </div>
      </header>
      <div className="ficha-rule" />
      <DefinitionList items={meta} columns={4} />
      {next && (
        <>
          <div className="ficha-rule" />
          <p className="ficha-next t-ui">
            <span className="ink-2">{t("ficha.nextLabel")}</span> {next}
          </p>
        </>
      )}
    </section>
  );
}

/**
 * True once the observed element has scrolled above the viewport (below the app top bar),
 * through an IntersectionObserver; no scroll listeners.
 */
export function useStickyCompact<T extends HTMLElement>(topOffset = 56): [RefObject<T>, boolean] {
  const ref = useRef<T>(null);
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    const node = ref.current;
    if (!node || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      ([entry]) => setCompact(!entry.isIntersecting && entry.boundingClientRect.top < topOffset),
      { rootMargin: `-${topOffset}px 0px 0px 0px`, threshold: 0 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [topOffset]);
  return [ref, compact];
}

/**
 * Full ficha plus a compact variant that sticks under the top bar once the full one scrolls away.
 * Renders a fragment: the sticky slot must share its parent with the case content so it stays pinned
 * for the whole page. The offset comes from `--ficha-sticky-top` (default 56px, the top bar height).
 */
export function StickyFicha(props: Omit<FichaProps, "compact">) {
  const [ref, compact] = useStickyCompact<HTMLDivElement>();
  return (
    <>
      <div className="ficha-sticky-slot">{compact && <Ficha {...props} compact />}</div>
      <div ref={ref}>
        <Ficha {...props} />
      </div>
    </>
  );
}
