import type { CadFlatPattern } from './sheet-metal';

/** DXF (R12 ASCII) with OUTLINE / BEND_UP / BEND_DOWN layers. */
export function flatPatternDxf(pattern: CadFlatPattern): string {
  const lines: string[] = ['0', 'SECTION', '2', 'ENTITIES'];
  const line = (layer: string, a: [number, number], b: [number, number]) => {
    lines.push(
      '0',
      'LINE',
      '8',
      layer,
      '10',
      a[0].toFixed(3),
      '20',
      a[1].toFixed(3),
      '30',
      '0',
      '11',
      b[0].toFixed(3),
      '21',
      b[1].toFixed(3),
      '31',
      '0',
    );
  };
  for (let i = 0; i < pattern.outline.length; i++) {
    line('OUTLINE', pattern.outline[i]!, pattern.outline[(i + 1) % pattern.outline.length]!);
  }
  for (const bend of pattern.bends) {
    line(bend.direction === 'up' ? 'BEND_UP' : 'BEND_DOWN', bend.line[0], bend.line[1]);
  }
  lines.push('0', 'ENDSEC', '0', 'EOF');
  return `${lines.join('\n')}\n`;
}
