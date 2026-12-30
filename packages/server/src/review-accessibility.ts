import { checkAccessibility } from '@dockflow/client/lib/check-accessibility';
import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';

/** Accessibility pane data: checker findings + chart alt text + reading order. */
export function reviewAccessibility(workbook: SheetWorkbook) {
  const findings = checkAccessibility(workbook).map((f) => ({ ...f }));
  for (const sheet of Object.values(workbook.sheets))
    for (const chart of sheet.charts)
      if (!chart.altText?.trim())
        findings.push({
          kind: 'chart-missing-alt-text',
          severity: 'warning' as const,
          message: `Chart “${chart.title || chart.id}” on ${sheet.name} has no alt text`,
          location: sheet.name,
        });
  const seen = new Set<string>();
  return {
    findings: findings.filter((f) => {
      const key = `${f.kind}|${f.severity}|${f.location ?? ''}|${f.message}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    }),
    readingOrder: workbook.sheetOrder.map((id) => workbook.sheets[id]?.name ?? id),
  };
}
