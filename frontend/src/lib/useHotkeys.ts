import { useEffect, useRef } from "react";

type Handler = (event: KeyboardEvent) => void;

function isEditable(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
}

/**
 * Global key bindings. Keys are matched against `event.key` (lowercased), e.g. `"j"`, `"?"`, `"escape"`.
 * Plain keys are ignored while typing in a field or when Ctrl/Meta/Alt is held; the explicit
 * `"mod+<key>"` form (Ctrl or Cmd) fires everywhere, including inside inputs.
 */
export function useHotkeys(bindings: Record<string, Handler>): void {
  const ref = useRef(bindings);
  ref.current = bindings;

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented) return;
      const key = event.key.toLowerCase();
      const handlers = ref.current;
      if (event.ctrlKey || event.metaKey) {
        handlers[`mod+${key}`]?.(event);
        return;
      }
      if (event.altKey || isEditable(event.target)) return;
      handlers[key]?.(event);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
}
