import { auditSourcePins } from './audit-source-pins';
import type { SourcePinAudit } from './source-pin-audit';

/** Audit a set of test files, worst pin counts first. */
export function auditSourcePinFiles(files: { path: string; text: string }[]): SourcePinAudit {
  const audited = files
    .map((file) => auditSourcePins(file.path, file.text))
    .filter((file) => file.snippetPins > 0 || file.absenceAssertions > 0 || file.scannerGate)
    .sort(
      (a, b) =>
        b.snippetPins - a.snippetPins ||
        b.absenceAssertions - a.absenceAssertions ||
        a.path.localeCompare(b.path),
    );
  return {
    files: audited,
    totals: {
      files: files.length,
      filesWithPins: audited.filter((file) => file.snippetPins > 0).length,
      snippetPins: audited.reduce((sum, file) => sum + file.snippetPins, 0),
      absenceAssertions: audited.reduce((sum, file) => sum + file.absenceAssertions, 0),
      scannerGates: audited.filter((file) => file.scannerGate).length,
    },
  };
}
