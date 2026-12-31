import type { Worksheet, WorksheetItem } from './library-files';

/** Default KiCad-style drawing sheet: border + title block fields. */
export function defaultWorksheet(): Worksheet {
  const tb = (text: string, x: number, y: number, justify = 'left'): WorksheetItem => ({
    kind: 'tbtext',
    name: '',
    start: [x, y],
    end: [0, 0],
    text,
    fontSize: [1.5, 1.5],
    justify,
    comment: '',
    preserved: [],
  });
  return {
    setup: {
      textsize: 1.5,
      linewidth: 0.15,
      textlinewidth: 0.15,
      left_margin: 10,
      right_margin: 10,
      top_margin: 10,
      bottom_margin: 10,
    },
    items: [
      { kind: 'rect', name: '', start: [0, 0], end: [0, 0], comment: 'page border', preserved: [] },
      tb('${TITLE}', 110, 7),
      tb('${REVISION}', 30, 7),
      tb('${DATE}', 60, 7),
      tb('${COMPANY}', 110, 17),
      tb('${SHEETPATH}', 60, 17),
      tb('Sheet: ${SHEET}/${#}', 30, 17),
    ],
  };
}
