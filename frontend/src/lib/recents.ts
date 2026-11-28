export type RecentKind = "case" | "party" | "flow";
export type Recent = { kind: RecentKind; id: string; label: string; href: string };

const KEY = "folio.recents";
const MAX = 5;

export function getRecents(): Recent[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is Recent =>
        typeof item === "object" &&
        item !== null &&
        ["case", "party", "flow"].includes((item as Recent).kind) &&
        typeof (item as Recent).id === "string" &&
        typeof (item as Recent).label === "string" &&
        typeof (item as Recent).href === "string",
    );
  } catch {
    return [];
  }
}

/** Records an opened record (most recent first, 5 kept). Call when a detail page loads. */
export function addRecent(entry: Recent): void {
  try {
    const rest = getRecents().filter((item) => !(item.kind === entry.kind && item.id === entry.id));
    localStorage.setItem(KEY, JSON.stringify([entry, ...rest].slice(0, MAX)));
  } catch {
    // Storage unavailable: recents are a convenience only.
  }
}
