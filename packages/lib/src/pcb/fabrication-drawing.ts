import type { Board } from '@dockflow/lib/pcb/board';
import { boardBounds } from '@dockflow/lib/pcb/board-bounds';
import type { OutputFile } from '@dockflow/lib/pcb/manufacturing';
import { esc } from '@dockflow/lib/pcb/manufacturing-plots-esc';
import { f3 } from '@dockflow/lib/pcb/manufacturing-plots-f3';
import { pdfFromDrawItems } from '@dockflow/lib/pcb/pdf-from-draw-items';

export function fabricationDrawing(board: Board, format: 'svg' | 'pdf' = 'svg'): OutputFile {
  const bounds = boardBounds(board);
  const drills = new Map<number, number>();
  for (const via of board.vias) drills.set(via.drill, (drills.get(via.drill) ?? 0) + 1);
  for (const fp of board.footprints)
    for (const pad of fp.pads)
      if (pad.drill) drills.set(pad.drill, (drills.get(pad.drill) ?? 0) + 1);
  const drillRows = [...drills.entries()].sort((a, b) => a[0] - b[0]);
  const stackup = board.layers.filter((layer) => layer.name.endsWith('.Cu'));
  if (format === 'pdf') {
    const content = pdfFromDrawItems(
      'Fabrication drawing',
      Math.max(bounds.width + 70, 120),
      Math.max(bounds.height + 40, 90),
      (api) => {
        api.text(5, 8, 4, 'Fabrication drawing');
        api.rect(5, 14, bounds.width, bounds.height, false);
        api.line(5, 14 + bounds.height + 4, 5 + bounds.width, 14 + bounds.height + 4, 0.1);
        api.text(5, 14 + bounds.height + 8, 2.5, `${f3(bounds.width)} mm`);
        api.line(5 + bounds.width + 4, 14, 5 + bounds.width + 4, 14 + bounds.height, 0.1);
        api.text(5 + bounds.width + 6, 14 + bounds.height / 2, 2.5, `${f3(bounds.height)} mm`);
        let y = 16;
        api.text(5 + bounds.width + 18, y, 3, 'Stackup');
        y += 5;
        for (const layer of stackup) {
          api.text(5 + bounds.width + 18, y, 2.2, `${layer.name} signal`);
          y += 4;
        }
        api.text(5 + bounds.width + 18, y, 2.2, `Thickness ${board.thickness} mm`);
        y += 8;
        api.text(5 + bounds.width + 18, y, 3, 'Drill table');
        y += 5;
        for (const [diameter, count] of drillRows) {
          api.text(5 + bounds.width + 18, y, 2.2, `d ${diameter} mm x ${count}`);
          y += 4;
        }
      },
    );
    return { filename: 'fabrication.pdf', content };
  }
  const stackupText = stackup
    .map(
      (layer, i) =>
        `<text x="${f3(bounds.minX + bounds.width + 18)}" y="${f3(bounds.minY + 6 + i * 4)}" font-size="2.2">${esc(layer.name)} signal</text>`,
    )
    .join('\n');
  const drillText = drillRows
    .map(
      ([d, count], i) =>
        `<text x="${f3(bounds.minX + bounds.width + 18)}" y="${f3(bounds.minY + 22 + i * 4)}" font-size="2.2">⌀ ${d} mm × ${count}</text>`,
    )
    .join('\n');
  return {
    filename: 'fabrication.svg',
    content: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${f3(bounds.minX - 5)} ${f3(bounds.minY - 14)} ${f3(bounds.width + 75)} ${f3(bounds.height + 30)}">
<text x="${f3(bounds.minX)}" y="${f3(bounds.minY - 7)}" font-size="4">Fabrication drawing</text>
<rect x="${f3(bounds.minX)}" y="${f3(bounds.minY)}" width="${f3(bounds.width)}" height="${f3(bounds.height)}" fill="none" stroke="#111"/>
<line x1="${f3(bounds.minX)}" y1="${f3(bounds.minY + bounds.height + 4)}" x2="${f3(bounds.minX + bounds.width)}" y2="${f3(bounds.minY + bounds.height + 4)}" stroke="#111" stroke-width="0.1"/>
<text x="${f3(bounds.minX + bounds.width / 2)}" y="${f3(bounds.minY + bounds.height + 8)}" font-size="2.5" text-anchor="middle">${f3(bounds.width)} mm</text>
<line x1="${f3(bounds.minX + bounds.width + 4)}" y1="${f3(bounds.minY)}" x2="${f3(bounds.minX + bounds.width + 4)}" y2="${f3(bounds.minY + bounds.height)}" stroke="#111" stroke-width="0.1"/>
<text x="${f3(bounds.minX + bounds.width + 6)}" y="${f3(bounds.minY + bounds.height / 2)}" font-size="2.5">${f3(bounds.height)} mm</text>
<text x="${f3(bounds.minX + bounds.width + 18)}" y="${f3(bounds.minY + 2)}" font-size="3">Stackup</text>
${stackupText}
<text x="${f3(bounds.minX + bounds.width + 18)}" y="${f3(bounds.minY + 6 + stackup.length * 4)}" font-size="2.2">Thickness ${board.thickness} mm</text>
<text x="${f3(bounds.minX + bounds.width + 18)}" y="${f3(bounds.minY + 18)}" font-size="3">Drill table</text>
${drillText}
</svg>
`,
  };
}
