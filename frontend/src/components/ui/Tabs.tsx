import * as TabsPrimitive from "@radix-ui/react-tabs";
import type { ReactNode } from "react";

export type TabItem = { value: string; label: string; content?: ReactNode; count?: number };

type Props = {
  items: TabItem[];
  value: string;
  onValueChange: (value: string) => void;
  /** Accessible name of the tab list. */
  label: string;
};

/** Underline tabs with a navy indicator. Without `content` it renders only the list (filter tabs). */
export function Tabs({ items, value, onValueChange, label }: Props) {
  return (
    <TabsPrimitive.Root value={value} onValueChange={onValueChange} className="tabs-root">
      <TabsPrimitive.List className="tabs-list" aria-label={label}>
        {items.map((item) => (
          <TabsPrimitive.Trigger key={item.value} value={item.value} className="tabs-trigger">
            {item.label}
            {item.count !== undefined && <span className="tabs-count num">{item.count}</span>}
          </TabsPrimitive.Trigger>
        ))}
      </TabsPrimitive.List>
      {items.map(
        (item) =>
          item.content !== undefined && (
            <TabsPrimitive.Content key={item.value} value={item.value} className="tabs-content">
              {item.content}
            </TabsPrimitive.Content>
          ),
      )}
    </TabsPrimitive.Root>
  );
}
