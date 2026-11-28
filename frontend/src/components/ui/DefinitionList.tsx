import type { ReactNode } from "react";

export type DefinitionItem = { label: string; value: ReactNode; mono?: boolean };

type Props = { items: DefinitionItem[]; columns?: 1 | 2 | 4 };

/** Label above value grid used by the ficha, inspector and detail sheets. */
export function DefinitionList({ items, columns = 2 }: Props) {
  return (
    <dl className={`deflist deflist-${columns}`}>
      {items.map((item) => (
        <div key={item.label} className="deflist-item">
          <dt>{item.label}</dt>
          <dd className={item.mono ? "mono" : undefined}>{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}
