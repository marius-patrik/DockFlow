/** External workbook reference: `[Book.xlsx]Sheet1!A1`, `'C:\[Book]Sheet'!A1`. */
export function externalReferences(formula: string): string[] {
  const src = formula.replace(/"[^"]*"/g, '""');
  return [...src.matchAll(/\[([^\]]+)\]/g)].map((m) => m[1] as string);
}
