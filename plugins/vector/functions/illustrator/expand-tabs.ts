import { omitUndefined } from '@dockflow/lib/omit-undefined';
import type { TabStop } from './model';
import type { Measure } from './text';

/** Expand a tabbed line: segments positioned at tab stops, leaders filled. */
export function expandTabs(
  line: string,
  stops: TabStop[],
  measure: Measure,
): { text: string; x: number; leader?: string }[] {
  const segments = line.split('\t');
  const out: { text: string; x: number; leader?: string }[] = [];
  let x = 0;
  segments.forEach((segment, i) => {
    if (i === 0) {
      out.push({ text: segment, x: 0 });
      x = measure(segment);
      return;
    }
    const stop = stops.find((s) => s.position > x) ?? { position: x + 36, align: 'left' as const };
    const w = measure(segment);
    const start =
      stop.align === 'right' || stop.align === 'decimal'
        ? stop.position - w
        : stop.align === 'center'
          ? stop.position - w / 2
          : stop.position;
    out.push(omitUndefined({ text: segment, x: Math.max(x, start), leader: stop.leader }));
    x = Math.max(x, start) + w;
  });
  return out;
}
