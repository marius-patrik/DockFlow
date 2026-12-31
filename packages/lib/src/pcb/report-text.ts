import type { ConversionReport } from '@dockflow/lib/pcb/import-export';

export function reportText(report: ConversionReport): string {
  const section = (title: string, items: string[]) =>
    items.length ? [`${title}:`, ...items.map((item) => `  - ${item}`)] : [`${title}: none`];
  return [
    `Conversion report (${report.format})`,
    ...section('Mapped', report.mapped),
    ...section('Approximated', report.approximated),
    ...section('Dropped', report.dropped),
    '',
  ].join('\n');
}
