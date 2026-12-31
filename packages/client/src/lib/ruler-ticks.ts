import { omitUndefined } from '@dockflow/lib/omit-undefined';
import type { RulerTick } from '@dockflow/plugin-slide/functions/slide-paragraph';

/** Ruler ticks every 1/8 inch, labelled each inch. */
export function rulerTicks(widthIn: number): RulerTick[] {
  const ticks: RulerTick[] = [];
  const steps = Math.floor(widthIn * 8);
  for (let i = 0; i <= steps; i++) {
    const posIn = i / 8;
    ticks.push(
      omitUndefined({ posIn, major: i % 8 === 0, label: i % 8 === 0 ? String(i / 8) : undefined }),
    );
  }
  return ticks;
}
