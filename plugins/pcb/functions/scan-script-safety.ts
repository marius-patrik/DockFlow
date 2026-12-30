import { FORBIDDEN_PATTERNS, type SafetyFinding } from './scripting';

/**
 * Static scan reported before a run. The server sandbox (audit
 * hooks + resource limits + no network) is the enforcement; this
 * scan just tells the user up front what will be refused.
 */
export function scanScriptSafety(source: string): SafetyFinding[] {
  const findings: SafetyFinding[] = [];
  source.split('\n').forEach((text, index) => {
    const code = text.replace(/#.*$/, '');
    for (const { pattern, reason } of FORBIDDEN_PATTERNS) {
      // `if __name__ == "__main__":` is idiomatic and harmless.
      if (reason === 'dunder access' && /__name__|__main__/.test(code)) continue;
      if (pattern.test(code)) findings.push({ line: index + 1, reason, text: text.trim() });
    }
  });
  return findings;
}
