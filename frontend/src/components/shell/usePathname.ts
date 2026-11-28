import { useEffect, useState } from "react";

/** Current pathname; empty until mounted because pages are prerendered. */
export function usePathname(): string {
  const [pathname, setPathname] = useState("");
  useEffect(() => setPathname(window.location.pathname), []);
  return pathname;
}
