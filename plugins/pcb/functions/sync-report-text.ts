import type { SyncReport } from './board-sync';

export function syncReportText(report: SyncReport, direction: 'forward' | 'back'): string {
  const lines = [
    direction === 'forward'
      ? 'Update PCB from schematic — change report'
      : 'Back-annotate schematic from PCB — change report',
    '',
    `Added: ${report.added.length ? report.added.join(', ') : 'none'}`,
    `Removed: ${report.removed.length ? report.removed.join(', ') : 'none'}`,
    `Kept extra: ${report.keptExtra.length ? report.keptExtra.join(', ') : 'none'}`,
    `Unchanged: ${report.unchanged.length}`,
    '',
    'Changes:',
    ...(report.changed.length
      ? report.changed.map((c) => `  ${c.reference} ${c.field}: ${c.from} → ${c.to}`)
      : ['  none']),
    '',
    'Warnings:',
    ...(report.warnings.length ? report.warnings.map((w) => `  ${w}`) : ['  none']),
  ];
  return lines.join('\n');
}
