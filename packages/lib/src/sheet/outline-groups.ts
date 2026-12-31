import type { SheetWorksheet } from '@dockflow/lib/sheet/sheet-model';
import type { OutlineAxis, OutlineGroup } from '@dockflow/lib/sheet/sheet-outline';
import { levelAt } from '@dockflow/lib/sheet/sheet-outline-level-at';
import { levelsOf } from '@dockflow/lib/sheet/sheet-outline-levels-of';

function summaryAfter(sheet: SheetWorksheet, axis: OutlineAxis): boolean {
  return axis === 'rows' ? sheet.outline.summaryBelow : sheet.outline.summaryRight;
}

/** Detail span for a summary index, or null when it summarises nothing. */
function detailSpan(
  sheet: SheetWorksheet,
  axis: OutlineAxis,
  summaryIndex: number,
): { start: number; end: number; level: number } | null {
  const summaryLevel = levelAt(sheet, axis, summaryIndex);
  let start: number;
  let end: number;
  if (summaryAfter(sheet, axis)) {
    end = summaryIndex - 1;
    start = end;
    while (start >= 0 && levelAt(sheet, axis, start) > summaryLevel) start -= 1;
    start += 1;
  } else {
    start = summaryIndex + 1;
    end = start;
    while (levelAt(sheet, axis, end) > summaryLevel) end += 1;
    end -= 1;
  }
  if (end < start) return null;
  let level = Number.POSITIVE_INFINITY;
  for (let i = start; i <= end; i++) level = Math.min(level, levelAt(sheet, axis, i));
  return { start, end, level };
}

export function outlineGroups(sheet: SheetWorksheet, axis: OutlineAxis): OutlineGroup[] {
  const collapsed = new Set(
    axis === 'rows' ? sheet.outline.collapsedRows : sheet.outline.collapsedColumns,
  );
  const indexes = Object.keys(levelsOf(sheet, axis)).map(Number);
  if (indexes.length === 0) return [];
  const max = Math.max(...indexes) + 2;
  const groups: OutlineGroup[] = [];
  const seen = new Set<string>();
  for (let summary = 0; summary <= max; summary++) {
    const span = detailSpan(sheet, axis, summary);
    if (!span) continue;
    // A summary only owns the run at its own level boundary: the
    // detail edge nearest the summary must be exactly one level
    // deeper than the summary, else an inner summary owns it.
    const edge = summaryAfter(sheet, axis) ? span.end : span.start;
    if (levelAt(sheet, axis, edge) !== levelAt(sheet, axis, summary) + 1) continue;
    const key = `${span.start}-${span.end}-${span.level}`;
    if (seen.has(key)) continue;
    seen.add(key);
    groups.push({
      axis,
      summaryIndex: summary,
      detailStart: span.start,
      detailEnd: span.end,
      level: span.level,
      collapsed: collapsed.has(summary),
    });
  }
  return groups.sort((a, b) => a.detailStart - b.detailStart || a.level - b.level);
}
