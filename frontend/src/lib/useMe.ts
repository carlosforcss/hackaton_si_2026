import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { fetchMe, type User } from "./auth";

const CACHE_KEY = "folio.me";

function cached(): User | undefined {
  try {
    const raw = sessionStorage.getItem(CACHE_KEY);
    return raw ? (JSON.parse(raw) as User) : undefined;
  } catch {
    return undefined;
  }
}

export function clearCachedMe(): void {
  sessionStorage.removeItem(CACHE_KEY);
}

/** Current user (null when signed out). A sessionStorage copy paints the avatar before the request returns. */
export function useMe() {
  const client = useQueryClient();
  // Seed from sessionStorage after hydration (never during render: it would differ from the prerendered HTML).
  useEffect(() => {
    const copy = cached();
    if (copy && client.getQueryData(["me"]) === undefined) client.setQueryData(["me"], copy, { updatedAt: 0 });
  }, [client]);
  return useQuery({
    queryKey: ["me"],
    queryFn: async () => {
      const me = await fetchMe();
      if (me) sessionStorage.setItem(CACHE_KEY, JSON.stringify(me));
      else clearCachedMe();
      return me;
    },
    staleTime: 60_000,
  });
}
