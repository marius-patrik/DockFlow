import type { SlideShape } from '@dockflow/plugin-slide/functions/slide-model';
import { LEADER_CHARS } from '@dockflow/plugin-slide/functions/slide-paragraph';

/** Expand tab characters to the next tab stop (default every 0.5in),
 * honouring stop alignment and leaders. charWidthIn is the average
 * glyph width used to convert positions to character counts. */
export function expandTabStops(
  text: string,
  stops: SlideShape['tabStops'],
  charWidthIn: number,
): string {
  if (!text.includes('\t')) return text;
  const sorted = [...stops].sort((a, b) => a.posIn - b.posIn);
  return text
    .split('\n')
    .map((line) => {
      const segments = line.split('\t');
      let out = segments[0] ?? [];
      for (let s = 1; s < segments.length; s++) {
        const segment = segments[s] ?? '';
        const currentIn = out.length * charWidthIn;
        const stop = sorted.find((t) => t.posIn > currentIn + 0.01) ?? {
          posIn: Math.ceil((currentIn + 0.01) / 0.5) * 0.5,
          align: 'left' as const,
          leader: 'none' as const,
        };
        const segmentIn = segment.length * charWidthIn;
        const targetIn =
          stop.align === 'right' || stop.align === 'decimal'
            ? stop.posIn - segmentIn
            : stop.align === 'center'
              ? stop.posIn - segmentIn / 2
              : stop.posIn;
        const padChars = Math.max(1, Math.round((targetIn - currentIn) / charWidthIn));
        out += LEADER_CHARS[stop.leader].repeat(padChars) + segment;
      }
      return out;
    })
    .join('\n');
}
