import type { SecretFinding } from './secret-scan';

export function findingKey(finding: SecretFinding): string {
  return `${finding.rule}:${finding.path}:${finding.fingerprint}`;
}
