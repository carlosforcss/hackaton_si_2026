import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useState } from "react";
import { fetchCase, fetchEvents, type CaseDetail, type CaseEvent } from "../../../lib/cases";

export type CaseBundle = { detail: CaseDetail; events: CaseEvent[] };

export const POLL_MS = 8000;
const FLASH_MS = 1600;

/** What the reader sees. Only changes through the reader's own actions or by clicking the "cambios nuevos" bar. */
export const viewKey = (id: string | null) => ["case-view", id] as const;
/** What the server has now, polled every 8 s. Never rendered directly, so nothing reflows under the reader. */
export const liveKey = (id: string | null) => ["case-live", id] as const;

async function fetchBundle(id: string): Promise<CaseBundle> {
  const [detail, events] = await Promise.all([fetchCase(id), fetchEvents(id)]);
  return { detail, events };
}

const lastSeq = (events: CaseEvent[]) => events.reduce((max, event) => Math.max(max, event.seq), 0);

/** Every change to a case writes an event, so unseen events are the count of unseen changes. */
export function countNewEvents(view: CaseBundle | undefined, live: CaseBundle | undefined): number {
  if (!view || !live) return 0;
  const known = lastSeq(view.events);
  return live.events.filter((event) => event.seq > known).length;
}

/**
 * Case data with a stable view plus a background poll. `pending` counts what the poll found that the view
 * does not show yet; `applyUpdates` moves the view forward and flashes the new bitácora rows;
 * `refresh` is for the reader's own actions and applies at once without a flash.
 */
export function useCaseBundle(id: string | null) {
  const client = useQueryClient();
  const view = useQuery({
    queryKey: viewKey(id),
    queryFn: () => fetchBundle(id as string),
    enabled: id !== null,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  });
  const live = useQuery({
    queryKey: liveKey(id),
    queryFn: () => fetchBundle(id as string),
    enabled: id !== null && view.isSuccess,
    refetchInterval: POLL_MS,
    refetchOnWindowFocus: false,
  });
  const [flash, setFlash] = useState<number[]>([]);

  const pending = useMemo(() => countNewEvents(view.data, live.data), [view.data, live.data]);

  const applyUpdates = useCallback(() => {
    if (!view.data || !live.data) return;
    const known = lastSeq(view.data.events);
    setFlash(live.data.events.filter((event) => event.seq > known).map((event) => event.seq));
    client.setQueryData(viewKey(id), live.data);
  }, [client, id, view.data, live.data]);

  const refresh = useCallback(async () => {
    if (id === null) return;
    try {
      const bundle = await fetchBundle(id);
      client.setQueryData(viewKey(id), bundle);
      client.setQueryData(liveKey(id), bundle);
    } catch {
      // The next poll reports the failure (and redirects on 401); the action that triggered this already succeeded.
    }
  }, [client, id]);

  useEffect(() => {
    if (flash.length === 0) return;
    const timer = window.setTimeout(() => setFlash([]), FLASH_MS);
    return () => window.clearTimeout(timer);
  }, [flash]);

  return {
    detail: view.data?.detail,
    events: view.data?.events,
    isLoading: view.isLoading,
    error: view.error,
    pending,
    flash,
    applyUpdates,
    refresh,
    refetch: view.refetch,
  };
}
