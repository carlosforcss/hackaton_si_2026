import { useSyncExternalStore } from "react";

export type ToastItem = { id: number; title: string; undo?: () => void };

let items: ToastItem[] = [];
let nextId = 1;
const listeners = new Set<() => void>();

function emit() {
  items = [...items];
  listeners.forEach((listener) => listener());
}

/** Shows a toast for 5 s. Pass `undo` only when the action can really be reversed. */
export function toast(input: { title: string; undo?: () => void }): void {
  items = [...items, { id: nextId++, ...input }];
  emit();
}

export function dismissToast(id: number): void {
  items = items.filter((item) => item.id !== id);
  emit();
}

export function useToasts(): ToastItem[] {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => items,
    () => items,
  );
}
