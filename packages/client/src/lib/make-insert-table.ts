import { SLIDE_FONT_SIZE } from '@dockflow/plugin-slide/functions/slide-font';
import { TABLE_MAX_COLS, TABLE_MAX_ROWS } from '@dockflow/plugin-slide/functions/slide-insert';
import {
  makeSlideShape,
  type SlideDeck,
  type SlideShape,
} from '@dockflow/plugin-slide/functions/slide-model';
import { clampInt } from './slide-insert-clamp-int';

export function makeInsertTable(
  rows: number,
  cols: number,
  deck: Pick<SlideDeck, 'widthIn' | 'heightIn'>,
): SlideShape {
  const r = clampInt(rows, 1, TABLE_MAX_ROWS);
  const c = clampInt(cols, 1, TABLE_MAX_COLS);
  const w = Math.min(deck.widthIn - 2, Math.max(3, c * 1.6));
  const h = Math.min(deck.heightIn - 2.4, 0.55 + r * 0.5);
  return makeSlideShape({
    kind: 'table',
    name: 'Table',
    x: (deck.widthIn - w) / 2,
    y: Math.max(0.6, (deck.heightIn - h) / 2),
    w,
    h,
    fontSize: SLIDE_FONT_SIZE.body,
    table: {
      headerRow: true,
      bandedRows: true,
      colWidthsIn: [],
      rowHeightsIn: [],
      embeddedSheet: false,
      sheetName: 'Sheet1',
      rows: Array.from({ length: r }, (_, ri) =>
        Array.from({ length: c }, (_, ci) => (ri === 0 ? `Header ${ci + 1}` : '')),
      ),
    },
  });
}
