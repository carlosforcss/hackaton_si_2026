/** Real SHA-256 chain for demo bitácoras: hash = sha256(prev_hash + JSON of the row). */

export type Chained<T> = T & { prev_hash: string | null; hash: string };

export async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function strip<T extends object>(row: Chained<T> | T): T {
  const { prev_hash: _prev, hash: _hash, ...rest } = row as Record<string, unknown>;
  return rest as T;
}

const digestOf = (prev: string | null, row: object) => sha256Hex((prev ?? "") + JSON.stringify(row));

/** Links rows in order; the first row has `prev_hash: null`. Any `prev_hash`/`hash` already on a row is ignored. */
export async function buildChain<T extends object>(rows: readonly T[]): Promise<Chained<T>[]> {
  const out: Chained<T>[] = [];
  let prev: string | null = null;
  for (const row of rows) {
    const body = strip(row);
    const hash = await digestOf(prev, body);
    out.push({ ...body, prev_hash: prev, hash });
    prev = hash;
  }
  return out;
}

/** `brokenAt` is the 1-based position of the first row whose link or hash does not recompute. */
export async function verifyChain<T extends object>(
  rows: readonly Chained<T>[],
): Promise<{ ok: boolean; brokenAt: number | null }> {
  let prev: string | null = null;
  for (let index = 0; index < rows.length; index++) {
    const row = rows[index];
    const expected = await digestOf(prev, strip(row));
    if (row.prev_hash !== prev || row.hash !== expected) return { ok: false, brokenAt: index + 1 };
    prev = row.hash;
  }
  return { ok: true, brokenAt: null };
}
