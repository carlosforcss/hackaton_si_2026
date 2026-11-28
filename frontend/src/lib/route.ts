/** Reads path segment `n` (0-based) of the current URL. Call inside `useEffect`: pages are prerendered. */
export function pathSegment(n: number): string | undefined {
  return window.location.pathname.split("/").filter(Boolean)[n];
}
