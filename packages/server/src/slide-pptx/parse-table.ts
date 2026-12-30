import { makeSlideShape, type SlideShape } from '@dockflow/plugin-slide/functions/slide-model';
import { EMU_PER_INCH } from './emu-per-inch';
import { textRuns } from './text-runs';

export function parseTable(xml: string): SlideShape | null {
  const off = xml.match(/<a:off x="(-?\d+)" y="(-?\d+)"/);
  const ext = xml.match(/<a:ext cx="(\d+)" cy="(\d+)"/);
  if (!off || !ext || !xml.includes('<a:tbl>')) return null;
  const rows = [...xml.matchAll(/<a:tr[^>]*>([\s\S]*?)<\/a:tr>/g)].map((row) =>
    [...row[1]!.matchAll(/<a:tc>([\s\S]*?)<\/a:tc>/g)].map((cell) => textRuns(cell[1] ?? '')),
  );
  if (rows.length === 0) return null;
  const colWidthsIn = [...xml.matchAll(/<a:gridCol w="(\d+)"/g)].map(
    (m) => Number(m[1]) / EMU_PER_INCH,
  );
  const rowHeightsIn = [...xml.matchAll(/<a:tr h="(\d+)"/g)].map(
    (m) => Number(m[1]) / EMU_PER_INCH,
  );
  return makeSlideShape({
    kind: 'table',
    name: 'Table',
    x: Number(off[1]) / EMU_PER_INCH,
    y: Number(off[2]) / EMU_PER_INCH,
    w: Math.max(0.05, Number(ext[1]) / EMU_PER_INCH),
    h: Math.max(0.02, Number(ext[2]) / EMU_PER_INCH),
    table: {
      rows,
      headerRow: /firstRow="1"/.test(xml),
      bandedRows: /bandRow="1"/.test(xml),
      colWidthsIn: colWidthsIn.length === (rows[0]?.length ?? 0) ? colWidthsIn : [],
      rowHeightsIn: rowHeightsIn.length === rows.length ? rowHeightsIn : [],
      embeddedSheet: false,
      sheetName: 'Sheet1',
    },
  });
}
