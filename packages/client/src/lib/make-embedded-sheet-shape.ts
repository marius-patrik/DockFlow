import type { SlideDeck, SlideShape } from '@dockflow/plugin-slide/functions/slide-model';
import { makeInsertTable } from './make-insert-table';

export function makeEmbeddedSheetShape(deck: Pick<SlideDeck, 'widthIn' | 'heightIn'>): SlideShape {
  const shape = makeInsertTable(5, 4, deck);
  return {
    ...shape,
    name: 'Embedded spreadsheet',
    table: {
      headerRow: false,
      bandedRows: false,
      colWidthsIn: [],
      rowHeightsIn: [],
      embeddedSheet: true,
      sheetName: 'Sheet1',
      rows: [
        ['Item', 'Q1', 'Q2', 'Total'],
        ['Alpha', '10', '20', '=SUM(B2:C2)'],
        ['Beta', '5', '7', '=SUM(B3:C3)'],
        ['Gamma', '3', '4', '=SUM(B4:C4)'],
        ['Total', '=SUM(B2:B4)', '=SUM(C2:C4)', '=SUM(D2:D4)'],
      ],
    },
  };
}
