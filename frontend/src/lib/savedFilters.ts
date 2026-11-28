export type SavedFilter = { id: string; name: string; /** Query string without the leading `?`. */ query: string };

const KEY = "folio.saved-filters";

/** URL keys that are not part of a filter (the sheet, pagination, free text). */
const NON_FILTER_KEYS: Record<string, true> = { nuevo: true, party: true, offset: true, q: true };

export function readSavedFilters(): SavedFilter[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is SavedFilter =>
        typeof item === "object" &&
        item !== null &&
        typeof (item as SavedFilter).id === "string" &&
        typeof (item as SavedFilter).name === "string" &&
        typeof (item as SavedFilter).query === "string",
    );
  } catch {
    return [];
  }
}

export function writeSavedFilters(filters: SavedFilter[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(filters));
  } catch {
    // Storage full or blocked: filters last for the session only.
  }
}

/** Filter keys of a query in a stable order, so two equivalent filters compare equal. */
export function filterParams(source: URLSearchParams | string): URLSearchParams {
  const input = typeof source === "string" ? new URLSearchParams(source) : source;
  const out = new URLSearchParams();
  [...input.entries()]
    .filter(([key]) => NON_FILTER_KEYS[key] !== true)
    .sort(([a], [b]) => a.localeCompare(b))
    .forEach(([key, value]) => out.append(key, value));
  return out;
}
