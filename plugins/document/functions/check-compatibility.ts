import { fidelityOutcome } from './fidelity-outcome';
import type { CompatibilityIssue, CompatibilityReport, FidelityFeature } from './file-formats';
import { formatById } from './format-by-id';

export function checkCompatibility(
  formatId: string,
  presentFeatures: readonly FidelityFeature[],
): CompatibilityReport {
  const format = formatById(formatId);
  const present = [...new Set(presentFeatures)];
  const issues: CompatibilityIssue[] = [];
  let score = 0;
  for (const feature of present) {
    const outcome = fidelityOutcome(formatId, feature);
    if (outcome === 'preserved') score += 1;
    else if (outcome === 'flattened') score += 0.5;
    if (outcome !== 'preserved') {
      issues.push({
        feature,
        outcome,
        severity: outcome === 'dropped' ? 'loss' : 'warning',
      });
    }
  }
  issues.sort((a, b) => (a.severity === b.severity ? 0 : a.severity === 'loss' ? -1 : 1));
  return {
    formatId,
    writable: format !== undefined && format.write !== 'none',
    issues,
    fidelityScore: present.length === 0 ? 100 : Math.round((score / present.length) * 100),
    requiresConfirmation: issues.some((issue) => issue.severity === 'loss'),
  };
}
