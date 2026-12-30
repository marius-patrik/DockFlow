import {
  blankWorkbook,
  type SheetCell,
  type SheetWorkbook,
} from '@dockflow/plugin-sheet/functions/sheet-model';
import { withComputedValues } from './sheet-calc';

/** Built-in workbook templates (slice 2); formulas calculate server-side. */
export interface SheetTemplate {
  id: string;
  name: string;
  description: string;
}
export const SHEET_TEMPLATES: SheetTemplate[] = [
  {
    id: 'budget',
    name: 'Monthly budget',
    description: 'Income, expenses, totals and remaining balance',
  },
  { id: 'invoice', name: 'Invoice', description: 'Line items with quantity, price, tax and total' },
  { id: 'calendar', name: 'Weekly calendar', description: 'Week grid with days and time slots' },
  { id: 'inventory', name: 'Inventory', description: 'Stock list with value and low-stock flag' },
];

function set(sheet: SheetWorkbook['sheets'][string], row: number, col: number, cell: SheetCell) {
  sheet.cellData[String(row)] ??= {};
  sheet.cellData[String(row)]![String(col)] = cell;
}
const text = (v: string): SheetCell => ({ v, t: 1 });
const num = (v: number): SheetCell => ({ v, t: 2 });
const formula = (f: string): SheetCell => ({ f });

export function workbookFromTemplate(id: string): SheetWorkbook {
  const template = SHEET_TEMPLATES.find((t) => t.id === id);
  if (!template) throw new Error(`Unknown template: ${id}`);
  const workbook = blankWorkbook(template.name);
  const sheet = workbook.sheets['sheet-1']!;
  sheet.columnData = { '0': { w: 220 }, '1': { w: 140 }, '2': { w: 140 }, '3': { w: 160 } };
  if (id === 'budget') {
    sheet.name = 'Budget';
    [['Category', 'Planned', 'Actual', 'Difference']].forEach((r, i) => {
      r.forEach((v, c) => {
        set(sheet, i, c, text(v));
      });
    });
    const rows: [string, number, number][] = [
      ['Income', 3000, 3000],
      ['Housing', 900, 900],
      ['Food', 450, 512],
      ['Transport', 150, 132],
      ['Savings', 400, 400],
    ];
    rows.forEach(([label, planned, actual], i) => {
      set(sheet, i + 1, 0, text(label));
      set(sheet, i + 1, 1, num(planned));
      set(sheet, i + 1, 2, num(actual));
      set(sheet, i + 1, 3, formula(`=C${i + 2}-B${i + 2}`));
    });
    set(sheet, 6, 0, text('Expenses total'));
    set(sheet, 6, 1, formula('=SUM(B3:B6)'));
    set(sheet, 6, 2, formula('=SUM(C3:C6)'));
    set(sheet, 7, 0, text('Remaining'));
    set(sheet, 7, 2, formula('=C2-C7'));
  } else if (id === 'invoice') {
    sheet.name = 'Invoice';
    ['Item', 'Quantity', 'Unit price', 'Amount'].forEach((v, c) => {
      set(sheet, 0, c, text(v));
    });
    const rows: [string, number, number][] = [
      ['Consulting (hours)', 8, 120],
      ['Hosting', 1, 49],
      ['Support', 2, 75],
    ];
    rows.forEach(([label, qty, price], i) => {
      set(sheet, i + 1, 0, text(label));
      set(sheet, i + 1, 1, num(qty));
      set(sheet, i + 1, 2, num(price));
      set(sheet, i + 1, 3, formula(`=B${i + 2}*C${i + 2}`));
    });
    set(sheet, 4, 0, text('Subtotal'));
    set(sheet, 4, 3, formula('=SUM(D2:D4)'));
    set(sheet, 5, 0, text('Tax 20%'));
    set(sheet, 5, 3, formula('=ROUND(D5*0.2,2)'));
    set(sheet, 6, 0, text('Total'));
    set(sheet, 6, 3, formula('=D5+D6'));
  } else if (id === 'calendar') {
    sheet.name = 'Week';
    ['Time', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].forEach((v, c) => {
      set(sheet, 0, c, text(v));
    });
    for (let h = 8; h <= 18; h++) set(sheet, h - 7, 0, text(`${String(h).padStart(2, '0')}:00`));
  } else {
    sheet.name = 'Inventory';
    ['Item', 'Quantity', 'Unit cost', 'Value'].forEach((v, c) => {
      set(sheet, 0, c, text(v));
    });
    const rows: [string, number, number][] = [
      ['Widget', 120, 4.5],
      ['Gadget', 8, 19.99],
      ['Cable', 340, 2.25],
    ];
    rows.forEach(([label, qty, cost], i) => {
      set(sheet, i + 1, 0, text(label));
      set(sheet, i + 1, 1, num(qty));
      set(sheet, i + 1, 2, num(cost));
      set(sheet, i + 1, 3, formula(`=B${i + 2}*C${i + 2}`));
    });
    set(sheet, 4, 0, text('Total value'));
    set(sheet, 4, 3, formula('=SUM(D2:D4)'));
    set(sheet, 5, 0, text('Low stock items'));
    set(sheet, 5, 1, formula('=COUNTIF(B2:B4,"<10")'));
  }
  return withComputedValues(workbook);
}

export function workbookStatistics(workbook: SheetWorkbook) {
  let cellsUsed = 0;
  let formulas = 0;
  let numbers = 0;
  let textCells = 0;
  for (const sheet of Object.values(workbook.sheets)) {
    for (const cols of Object.values(sheet.cellData)) {
      for (const cell of Object.values(cols)) {
        cellsUsed++;
        if (cell.f) formulas++;
        if (typeof cell.v === 'number') numbers++;
        if (typeof cell.v === 'string') textCells++;
      }
    }
  }
  return { sheets: workbook.sheetOrder.length, cellsUsed, formulas, numbers, textCells };
}
