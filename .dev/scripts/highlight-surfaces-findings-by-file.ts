import type { HighlightFinding } from './highlight-surfaces';

/** Findings grouped as the exact file -> count map the gate pins. */
export function findingsByFile(findings: HighlightFinding[]): Record<string, number> {
  const byFile: Record<string, number> = {};
  for (const finding of findings) byFile[finding.file] = (byFile[finding.file] ?? 0) + 1;
  return Object.fromEntries(Object.entries(byFile).sort(([a], [b]) => a.localeCompare(b)));
}

