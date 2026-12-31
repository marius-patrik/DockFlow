import { CODE39 } from '@dockflow/lib/pcb/board-graphics/board-graphics-types';

export function code39Modules(content: string): string[] {
  const text = `*${content.toUpperCase().replace(/[^0-9A-Z\-. $/+%]/g, '')}*`;
  let row = '';
  for (const char of text) {
    const pattern = CODE39[char] as string;
    pattern.split('').forEach((wide, index) => {
      row += (index % 2 === 0 ? '1' : '0').repeat(wide === '1' ? 3 : 1);
    });
    row += '0';
  }
  return [row];
}
