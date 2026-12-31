import type { ConversionReport } from '@dockflow/lib/pcb/import-export';
import { newReport } from '@dockflow/lib/pcb/new-report';

/* ------------------------------------------------------------------ */
export function importAltiumProject(text: string): {
  documents: Array<{ path: string; kind: string }>;
  report: ConversionReport;
} {
  const report = newReport('Altium project (.PrjPcb)');
  const documents: Array<{ path: string; kind: string }> = [];
  for (const match of text.matchAll(/DocumentPath=(.+)/g)) {
    const path = (match[1] as string).trim();
    const ext = path.split('.').pop()?.toLowerCase() ?? '';
    const kind =
      ext === 'schdoc'
        ? 'schematic'
        : ext === 'pcbdoc'
          ? 'board'
          : ext === 'schlib'
            ? 'symbol-library'
            : ext === 'pcblib'
              ? 'footprint-library'
              : 'other';
    documents.push({ path, kind });
    if (kind === 'schematic' || kind === 'board') {
      report.approximated.push(
        `${path}: Altium binary ${kind} — import its ASCII/netlist export for geometry`,
      );
    }
  }
  if (documents.length === 0) throw new Error('No DocumentPath entries (not a .PrjPcb?)');
  report.mapped.push(`${documents.length} project documents inventoried`);
  return { documents, report };
}
