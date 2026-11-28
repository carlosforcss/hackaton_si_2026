export type DiffSegment = { text: string; same: boolean };

/**
 * Character-level diff of `a` against `b` through their longest common subsequence.
 * Returns the segments of `a`: `same` marks characters that also appear, in order, in `b`.
 * Call `charDiff(b, a)` for the segments of `b`.
 */
export function charDiff(a: string, b: string): DiffSegment[] {
  const n = a.length;
  const m = b.length;
  // lcs[i][j] = LCS length of a[i:] and b[j:]
  const lcs: Uint16Array[] = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      lcs[i][j] = a[i] === b[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
    }
  }
  const segments: DiffSegment[] = [];
  const push = (char: string, same: boolean) => {
    const last = segments[segments.length - 1];
    if (last && last.same === same) last.text += char;
    else segments.push({ text: char, same });
  };
  let i = 0;
  let j = 0;
  while (i < n) {
    if (j < m && a[i] === b[j]) {
      push(a[i], true);
      i++;
      j++;
    } else if (j < m && lcs[i][j + 1] >= lcs[i + 1][j]) {
      j++;
    } else {
      push(a[i], false);
      i++;
    }
  }
  return segments;
}
