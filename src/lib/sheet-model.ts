import { z } from 'zod';

/**
 * Sheet workbook model: the Univer snapshot subset Dockflow persists and
 * exchanges with the server (docs/plans/sheet-app.md). The server owns
 * calculation and xlsx conversion; the client renders this with Univer.
 */
export const sheetCellSchema = z.object({
  v: z.union([z.string(), z.number(), z.boolean(), z.null()]).optional(),
  /** Univer CellValueType: 1 string, 2 number, 3 boolean, 4 force-string. */
  t: z.number().int().optional(),
  f: z.string().max(8192).optional(),
  s: z.union([z.string(), z.record(z.string(), z.unknown())]).optional(),
});
export type SheetCell = z.infer<typeof sheetCellSchema>;

export const sheetWorksheetSchema = z.object({
  id: z.string().min(1).max(128),
  name: z.string().min(1).max(255),
  tabColor: z.string().max(64).optional(),
  hidden: z.number().int().optional(),
  rowCount: z.number().int().min(1).max(1_048_576).default(1000),
  columnCount: z.number().int().min(1).max(16_384).default(26),
  cellData: z.record(z.string(), z.record(z.string(), sheetCellSchema)).default({}),
  mergeData: z
    .array(
      z.object({
        startRow: z.number().int().min(0),
        startColumn: z.number().int().min(0),
        endRow: z.number().int().min(0),
        endColumn: z.number().int().min(0),
      }),
    )
    .default([]),
  rowData: z
    .record(z.string(), z.object({ h: z.number().optional(), hd: z.number().optional() }))
    .default({}),
  columnData: z
    .record(z.string(), z.object({ w: z.number().optional(), hd: z.number().optional() }))
    .default({}),
  freeze: z
    .object({
      xSplit: z.number().int().min(0),
      ySplit: z.number().int().min(0),
      startRow: z.number().int().min(0),
      startColumn: z.number().int().min(0),
    })
    .optional(),
});
export type SheetWorksheet = z.infer<typeof sheetWorksheetSchema>;

export const sheetWorkbookSchema = z.object({
  id: z.string().min(1).max(128),
  name: z.string().min(1).max(300),
  appVersion: z.string().max(32).default('1.7.0'),
  locale: z.string().max(32).default('enUS'),
  styles: z.record(z.string(), z.unknown()).default({}),
  sheetOrder: z.array(z.string()).min(1).max(256),
  sheets: z.record(z.string(), sheetWorksheetSchema),
});
export type SheetWorkbook = z.infer<typeof sheetWorkbookSchema>;

export function blankWorkbook(name = 'Untitled workbook'): SheetWorkbook {
  const sheetId = 'sheet-1';
  return {
    id: `workbook-${Date.now().toString(36)}`,
    name,
    appVersion: '1.7.0',
    locale: 'enUS',
    styles: {},
    sheetOrder: [sheetId],
    sheets: {
      [sheetId]: {
        id: sheetId,
        name: 'Sheet1',
        rowCount: 1000,
        columnCount: 26,
        cellData: {},
        mergeData: [],
        rowData: {},
        columnData: {},
      },
    },
  };
}

/** A1 column letters to zero-based index (A=0). */
export function columnIndex(letters: string): number {
  let n = 0;
  for (const ch of letters.toUpperCase()) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

export function columnLetters(index: number): string {
  let n = index + 1;
  let out = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}
