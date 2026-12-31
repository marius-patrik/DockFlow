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
