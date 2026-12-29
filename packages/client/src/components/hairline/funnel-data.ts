export type FunnelRow = {
  outcome: string;
  count: number;
  segments?: Readonly<Record<string, string>>;
};
export type FunnelFilter = { by: string; label: string };
export type FunnelView = { by: string; filters: FunnelFilter[]; page: number };
export type FunnelGroup = { label: string; count: number; base: number; members: number[] };

export const OUTCOME = 'Outcome';
export const PAGE = 5;
export const DOT_LIMIT = 2400;
export const initialView: FunnelView = { by: OUTCOME, filters: [], page: 0 };

function labelOf(row: FunnelRow, by: string) {
  if (by === OUTCOME) return row.outcome;
  return (row.segments && Object.hasOwn(row.segments, by) && row.segments[by]) || 'Unknown';
}

export function funnelData(rows: readonly FunnelRow[]) {
  const dimensions = new Set([OUTCOME]);
  let total = 0;
  for (const row of rows) {
    if (!Number.isSafeInteger(row.count) || row.count < 0 || !row.outcome.trim()) {
      throw new RangeError('Each outcome needs a label and a non-negative whole count.');
    }
    total += row.count;
    for (const key of Object.keys(row.segments ?? {})) {
      if (!key.trim() || key === OUTCOME)
        throw new Error('Use a distinct name for each segment. Outcome is reserved.');
      dimensions.add(key);
    }
  }
  if (!Number.isSafeInteger(total)) throw new RangeError('The total must be a safe integer.');
  return { rows, dimensions: Array.from(dimensions), total };
}

export function breakdown(data: ReturnType<typeof funnelData>, view: FunnelView) {
  const { rows, dimensions } = data;
  const outcome = view.filters.find((f) => f.by === OUTCOME)?.label;
  const segments = view.filters.filter((f) => f.by !== OUTCOME);
  const available = dimensions.filter((key) => !view.filters.some((f) => f.by === key));
  const by = available.includes(view.by) ? view.by : available[0];
  const map = new Map<string, FunnelGroup>();
  let total = 0,
    base = 0;
  rows.forEach((row, index) => {
    if (!row.count || !segments.every((f) => labelOf(row, f.by) === f.label)) return;
    const label = labelOf(row, by);
    const group = map.get(label) ?? { label, count: 0, base: 0, members: [] };
    map.set(label, group);
    // A rate within a segment keeps the other outcomes in its denominator.
    group.base += row.count;
    base += row.count;
    if (outcome && outcome !== row.outcome) return;
    group.members.push(index);
    group.count += row.count;
    total += row.count;
  });
  const all = [...map.values()].sort((a, b) => b.count - a.count || b.base - a.base);
  const pages = Math.max(1, Math.ceil(all.length / PAGE));
  const page = Math.min(pages - 1, view.page);
  const groups = all.slice(page * PAGE, (page + 1) * PAGE);
  const next = available.find((key) => key !== by);
  return { groups, total, base, outcome, by, available, next, page, pages };
}

export type Breakdown = ReturnType<typeof breakdown>;
/** Preserve a dot's identity through filtering and regrouping. For large
 * populations allocate the drawing budget proportionally within each page. */
export function funnelPoints(rows: readonly FunnelRow[], groups: FunnelGroup[]) {
  const visible = groups.reduce((sum, g) => sum + g.count, 0);
  const points = new Map<string, { lane: number; index: number; size: number }>();
  groups.forEach((group, lane) => {
    if (!group.count) return;
    const size =
      visible <= DOT_LIMIT
        ? group.count
        : Math.max(1, Math.floor((group.count * DOT_LIMIT) / visible));
    let member = 0,
      start = 0;
    for (let index = 0; index < size; index++) {
      const offset = Math.floor(((index + 0.5) / size) * group.count);
      while (
        member < group.members.length - 1 &&
        offset >= start + rows[group.members[member]].count
      ) {
        start += rows[group.members[member++]].count;
      }
      points.set(group.members[member] + '/' + (offset - start), { lane, index, size });
    }
  });
  return points;
}
