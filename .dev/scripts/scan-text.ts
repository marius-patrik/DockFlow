import { credentialFilenameRule } from './credential-filename-rule';
import { PLACEHOLDER, RULES, type SecretFinding } from './secret-scan';
import { fingerprint } from './secret-scan-fingerprint';

export function scanText(filePath: string, text: string): SecretFinding[] {
  const findings: SecretFinding[] = [];
  const nameRule = credentialFilenameRule(filePath);
  if (nameRule) {
    findings.push({ rule: nameRule, path: filePath, line: 0, fingerprint: fingerprint(filePath) });
  }
  if (text.includes('\0')) return findings;
  const lines = text.split('\n');
  const lower = text.toLowerCase();
  for (const rule of RULES) {
    const triggers = Array.isArray(rule.trigger) ? rule.trigger : [rule.trigger];
    if (!triggers.some((t) => lower.includes(t.toLowerCase()))) continue;
    rule.pattern.lastIndex = 0;
    for (const match of text.matchAll(rule.pattern)) {
      if (rule.accept && !rule.accept(match)) continue;
      const index = match.index ?? 0;
      const line = text.slice(0, index).split('\n').length;
      // A match on a line that itself says "example/placeholder" is
      // documentation, unless it is a real-format provider token.
      if (rule.id === 'generic-assignment' && PLACEHOLDER.test(lines[line - 1] ?? '')) continue;
      findings.push({
        rule: rule.id,
        path: filePath,
        line,
        fingerprint: fingerprint(match[0]),
      });
    }
  }
  return findings;
}
