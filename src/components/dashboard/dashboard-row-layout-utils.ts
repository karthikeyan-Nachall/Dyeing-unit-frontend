/** Parse API `number[] | null` for saved dashboard row layouts (charts or tables). */
export function parseChartRowLayoutFromApi(value: unknown): number[] | null {
  if (value === null || value === undefined) return null;
  if (!Array.isArray(value) || value.length === 0) return null;
  const ints = value.map((x) => Math.round(Number(x)));
  if (!ints.every((x) => Number.isFinite(x) && x >= 1)) return null;
  return ints;
}

export function layoutSum(layout: number[]): number {
  return layout.reduce((a, b) => a + Math.round(Number(b)), 0);
}

/** When item count changes, shrink or grow row sizes while keeping the pattern where possible. */
export function normalizeChartRowLayout(itemCount: number, layout: number[] | null): number[] | null {
  if (itemCount <= 0) return null;
  if (!layout || layout.length === 0) return null;

  const out: number[] = [];
  let remaining = itemCount;
  for (const rowWant of layout) {
    if (remaining <= 0) break;
    const rowTake = Math.min(rowWant, remaining);
    out.push(rowTake);
    remaining -= rowTake;
  }
  if (remaining > 0) {
    if (out.length === 0) {
      out.push(itemCount);
    } else {
      const last = out[out.length - 1] ?? 0;
      out[out.length - 1] = last + remaining;
    }
  }

  const cleaned = out.filter((x) => x > 0);
  return cleaned.length ? cleaned : null;
}

/** Split `n` items across `rowCount` lines as evenly as possible. */
export function evenChartRows(n: number, rowCount: number): number[] {
  if (n <= 0) return [];
  if (rowCount <= 1) return [n];
  const capped = Math.min(rowCount, n);
  if (capped <= 1) return [n];
  const base = Math.floor(n / capped);
  const extra = n % capped;
  return Array.from({ length: capped }, (_, i) => base + (i < extra ? 1 : 0));
}

/** Default row split when nothing valid is stored yet (two lines when possible). */
export function defaultChartRowLayout(itemCount: number): number[] {
  if (itemCount <= 0) return [];
  return evenChartRows(itemCount, Math.min(2, itemCount));
}

export function maxChartsForLineFromFullCounts(
  n: number,
  numLines: number,
  counts: number[],
  lineIndex: number,
): number {
  const prefix = counts.slice(0, lineIndex).reduce((a, b) => a + b, 0);
  const minOnePerLineAfter = numLines - lineIndex - 1;
  return n - prefix - minOnePerLineAfter;
}

/** After picking a count for line `lineIndex`, fill lower lines so the row sums stay equal to `n`. */
export function rebalanceLineCountsAfterPick(
  n: number,
  numLines: number,
  counts: number[],
  lineIndex: number,
  newVal: number,
): number[] {
  const next = counts.slice(0, numLines);
  while (next.length < numLines) next.push(1);
  const maxV = maxChartsForLineFromFullCounts(n, numLines, next, lineIndex);
  next[lineIndex] = Math.max(1, Math.min(newVal, maxV));
  const rem = n - next.slice(0, lineIndex + 1).reduce((a, b) => a + b, 0);
  const tailLines = numLines - lineIndex - 1;
  if (tailLines > 0) {
    const tailParts = evenChartRows(rem, tailLines);
    for (let k = 0; k < tailLines; k++) {
      next[lineIndex + 1 + k] = tailParts[k]!;
    }
  }
  return next;
}

export function sameNumberArray(a: number[] | null, b: number[] | null): boolean {
  if (a === b) return true;
  if (a == null || b == null) return a === b;
  if (a.length !== b.length) return false;
  return a.every((v, i) => v === b[i]);
}
