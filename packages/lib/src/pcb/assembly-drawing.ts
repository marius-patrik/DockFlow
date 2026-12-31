import type { Board } from '@dockflow/lib/pcb/board';
import { boardBounds } from '@dockflow/lib/pcb/board-bounds';
import type { OutputFile } from '@dockflow/lib/pcb/manufacturing';
import { esc } from '@dockflow/lib/pcb/manufacturing-plots-esc';
import { f3 } from '@dockflow/lib/pcb/manufacturing-plots-f3';
import { pdfFromDrawItems } from '@dockflow/lib/pcb/pdf-from-draw-items';

// --- Assembly + fabrication drawings ------------------------------------------
export function assemblyDrawing(
  board: Board,
  side: 'top' | 'bottom',
  format: 'svg' | 'pdf' = 'svg',
  dnpReferences: string[] = [],
): OutputFile {
  const bounds = boardBounds(board);
  const layer = side === 'top' ? 'F.Cu' : 'B.Cu';
  const footprints = board.footprints.filter(
    (fp) => fp.layer === layer && !fp.reference.startsWith('#'),
  );
  if (format === 'pdf') {
    const content = pdfFromDrawItems(
      `Assembly ${side}`,
      Math.max(bounds.width + 20, 60),
      Math.max(bounds.height + 30, 60),
      (api) => {
        api.text(5, 8, 4, `Assembly drawing — ${side} side`);
        api.rect(5, 12, bounds.width, bounds.height, false);
        for (const fp of footprints) {
          const x =
            5 + (side === 'bottom' ? bounds.width - (fp.x - bounds.minX) : fp.x - bounds.minX);
          const y = 12 + (fp.y - bounds.minY);
          api.rect(
            x - fp.courtyardWidth / 2,
            y - fp.courtyardHeight / 2,
            fp.courtyardWidth,
            fp.courtyardHeight,
            false,
          );
          api.circle(x - fp.courtyardWidth / 2 + 0.5, y - fp.courtyardHeight / 2 + 0.5, 0.3, true);
          api.text(
            x - fp.courtyardWidth / 2,
            y - fp.courtyardHeight / 2 - 0.5,
            1.6,
            dnpReferences.includes(fp.reference) ? `${fp.reference} DNP` : fp.reference,
          );
        }
      },
    );
    return { filename: `assembly-${side}.pdf`, content };
  }
  const parts = footprints
    .map((fp) => {
      const x = side === 'bottom' ? bounds.minX + bounds.width - (fp.x - bounds.minX) : fp.x;
      const dnp = dnpReferences.includes(fp.reference);
      return `<g opacity="${dnp ? 0.35 : 1}"><rect x="${f3(x - fp.courtyardWidth / 2)}" y="${f3(fp.y - fp.courtyardHeight / 2)}" width="${f3(fp.courtyardWidth)}" height="${f3(fp.courtyardHeight)}" fill="none" stroke="#111"/><circle cx="${f3(x - fp.courtyardWidth / 2 + 0.5)}" cy="${f3(fp.y - fp.courtyardHeight / 2 + 0.5)}" r="0.3" fill="#111"/><text x="${f3(x)}" y="${f3(fp.y)}" font-size="1.6" text-anchor="middle">${esc(fp.reference)}${dnp ? ' DNP' : ''}</text><text x="${f3(x)}" y="${f3(fp.y + 2)}" font-size="1.2" text-anchor="middle" fill="#555">${esc(fp.value)}</text></g>`;
    })
    .join('\n');
  return {
    filename: `assembly-${side}.svg`,
    content: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${f3(bounds.minX - 5)} ${f3(bounds.minY - 12)} ${f3(bounds.width + 10)} ${f3(bounds.height + 17)}">\n<text x="${f3(bounds.minX)}" y="${f3(bounds.minY - 6)}" font-size="4">Assembly drawing — ${side} side</text>\n<rect x="${f3(bounds.minX)}" y="${f3(bounds.minY)}" width="${f3(bounds.width)}" height="${f3(bounds.height)}" fill="none" stroke="#111"/>\n${parts}\n</svg>\n`,
  };
}
