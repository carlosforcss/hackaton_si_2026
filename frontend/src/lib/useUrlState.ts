import { useCallback, useEffect, useMemo, useState } from "react";

const SYNC_EVENT = "folio:urlstate";

export type UrlChanges = Record<string, string | null | undefined>;

/**
 * Query string as state. Pages are prerendered, so `ready` stays false until the browser URL has been read;
 * do not fetch before it is true. `update` merges changes (null, undefined or "" removes a key) and writes
 * the URL with `replaceState` (filters) or `pushState` (`mode: "push"`); every hook instance on the page stays in sync.
 */
export function useUrlState() {
  const [search, setSearch] = useState<string | null>(null);

  useEffect(() => {
    const read = () => setSearch(window.location.search);
    read();
    window.addEventListener("popstate", read);
    window.addEventListener(SYNC_EVENT, read);
    return () => {
      window.removeEventListener("popstate", read);
      window.removeEventListener(SYNC_EVENT, read);
    };
  }, []);

  const params = useMemo(() => new URLSearchParams(search ?? ""), [search]);

  const update = useCallback((changes: UrlChanges, mode: "replace" | "push" = "replace") => {
    const next = new URLSearchParams(window.location.search);
    for (const [key, value] of Object.entries(changes)) {
      if (value === null || value === undefined || value === "") next.delete(key);
      else next.set(key, value);
    }
    const query = next.toString();
    const url = `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`;
    if (mode === "push") window.history.pushState(null, "", url);
    else window.history.replaceState(null, "", url);
    window.dispatchEvent(new Event(SYNC_EVENT));
  }, []);

  /** Replaces every key in `keys` at once with `next` (used to apply a saved filter). */
  const replaceKeys = useCallback(
    (keys: Iterable<string>, next: URLSearchParams) => {
      const changes: UrlChanges = {};
      for (const key of keys) changes[key] = null;
      next.forEach((value, key) => {
        changes[key] = value;
      });
      update(changes);
    },
    [update],
  );

  return { params, ready: search !== null, update, replaceKeys };
}
