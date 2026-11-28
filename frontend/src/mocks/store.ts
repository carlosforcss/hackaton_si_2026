import { useSyncExternalStore } from "react";
import type { z } from "zod";

const PREFIX = "folio.mock.";

export type Store<T> = {
  get: () => T;
  /** Accepts a value or an updater over the current value. */
  set: (next: T | ((current: T) => T)) => void;
  /** Subscribes to changes made in this tab or in another one; returns the unsubscribe function. */
  subscribe: (listener: () => void) => () => void;
};

/**
 * Versioned localStorage JSON store for mock-backed screens. The envelope is `{v, data}` under `folio.mock.<name>`;
 * data that fails the schema or carries another version is discarded in favour of `initial`.
 */
export function createStore<S extends z.ZodType>(name: string, version: number, schema: S, initial: z.output<S>): Store<z.output<S>> {
  type T = z.output<S>;
  const key = PREFIX + name;
  const listeners = new Set<() => void>();
  let cache: T | undefined;

  function read(): T {
    if (typeof localStorage === "undefined") return initial;
    try {
      const raw = localStorage.getItem(key);
      if (raw) {
        const envelope = JSON.parse(raw) as { v?: number; data?: unknown };
        if (envelope.v === version) {
          const parsed = schema.safeParse(envelope.data);
          if (parsed.success) return parsed.data;
        }
      }
    } catch {
      // unreadable storage or malformed JSON: fall through to the initial value
    }
    return initial;
  }

  function emit() {
    listeners.forEach((listener) => listener());
  }

  if (typeof window !== "undefined") {
    window.addEventListener("storage", (event) => {
      if (event.key === key || event.key === null) {
        cache = undefined;
        emit();
      }
    });
  }

  const store: Store<T> = {
    get() {
      if (cache === undefined) cache = read();
      return cache;
    },
    set(next) {
      const value = typeof next === "function" ? (next as (current: T) => T)(store.get()) : next;
      cache = value;
      try {
        localStorage.setItem(key, JSON.stringify({ v: version, data: value }));
      } catch {
        // storage full or blocked: the in-memory value still serves this tab
      }
      emit();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
  return store;
}

/** React binding: re-renders on change; renders `initial` during prerender and hydration. */
export function useStore<T>(store: Store<T>, initial: T): T {
  return useSyncExternalStore(store.subscribe, store.get, () => initial);
}
