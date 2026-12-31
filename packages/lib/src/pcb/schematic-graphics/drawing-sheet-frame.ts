import type { PageSetup } from '@dockflow/lib/document-types';
import { pageDimensions } from '@dockflow/lib/pcb/schematic-graphics/page-dimensions';

/** Drawing-sheet frame: border, zone ticks, title-block cell geometry. */
export function drawingSheetFrame(setup: PageSetup) {
  const { width, height, printable } = pageDimensions(setup);
  const zonesX = Math.max(1, Math.round(printable.width / 50));
  const zonesY = Math.max(1, Math.round(printable.height / 50));
  const tbW = Math.min(170, printable.width * 0.6);
  const tbH = 32;
  const tbX = printable.x + printable.width - tbW;
  const tbY = printable.y + printable.height - tbH;
  const rows: Array<{
    label: string;
    value: string;
    x: number;
    y: number;
    width: number;
    height: number;
  }> = [];
  const fields: Array<[string, string]> = [
    ['Title', setup.titleBlock.title],
    ['Company', setup.titleBlock.company],
    ['Date', setup.titleBlock.date],
    ['Rev', setup.titleBlock.revision],
    ...setup.titleBlock.comments
      .filter(Boolean)
      .map((c, i): [string, string] => [`Comment ${i + 1}`, c]),
  ];
  fields.forEach(([label, value], i) => {
    rows.push({
      label,
      value,
      x: tbX,
      y: tbY + (tbH / Math.max(fields.length, 1)) * i,
      width: tbW,
      height: tbH / Math.max(fields.length, 1),
    });
  });
  return {
    width,
    height,
    printable,
    zonesX,
    zonesY,
    zoneLabelsX: Array.from({ length: zonesX }, (_, i) => String(i + 1)),
    zoneLabelsY: Array.from({ length: zonesY }, (_, i) => String.fromCharCode(65 + i)),
    titleBlock: { x: tbX, y: tbY, width: tbW, height: tbH, rows },
  };
}
