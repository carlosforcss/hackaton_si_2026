import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { ApiRequestError } from "../lib/api";
import { Toaster } from "./ui/Toast";

function redirectToLogin(error: unknown) {
  if (error instanceof ApiRequestError && error.status === 401 && !window.location.pathname.startsWith("/entrar")) {
    const next = window.location.pathname + window.location.search;
    window.location.assign(`/entrar?next=${encodeURIComponent(next)}`);
  }
}

function makeClient() {
  return new QueryClient({
    queryCache: new QueryCache({ onError: redirectToLogin }),
    mutationCache: new MutationCache({ onError: redirectToLogin }),
    defaultOptions: { queries: { staleTime: 5_000, retry: false, refetchOnWindowFocus: true } },
  });
}

/** Wrap every island: query client (401 redirects to /entrar) and the toast region. */
export function Providers({ children }: { children: ReactNode }) {
  const [client] = useState(makeClient);
  return (
    <QueryClientProvider client={client}>
      {children}
      <Toaster />
    </QueryClientProvider>
  );
}
