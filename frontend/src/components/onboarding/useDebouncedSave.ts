import { useEffect, useRef } from "react";

/**
 * Saves `value` 300 ms after it last changed, and once more on unmount when a change is still pending.
 * `value` must be referentially stable between renders unless it really changed (memoize it).
 * Returns `flush`, which saves the latest value immediately.
 */
export function useDebouncedSave<T>(value: T, save: (value: T) => void, delay = 300): () => void {
  const latest = useRef(value);
  const saveRef = useRef(save);
  const pending = useRef(false);
  latest.current = value;
  saveRef.current = save;

  useEffect(() => {
    pending.current = true;
    const id = setTimeout(() => {
      pending.current = false;
      saveRef.current(latest.current);
    }, delay);
    return () => clearTimeout(id);
  }, [value, delay]);

  useEffect(
    () => () => {
      if (pending.current) saveRef.current(latest.current);
    },
    [],
  );

  return () => {
    pending.current = false;
    saveRef.current(latest.current);
  };
}
