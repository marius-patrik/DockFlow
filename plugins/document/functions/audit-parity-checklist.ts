import { type ChecklistAudit, NAMED_VERIFICATION } from './verification';

/**
 * Named-verification gate: every checked parity box must name its
 * evidence (fixture, test, manual check with date) on the same line.
 */
export function auditParityChecklist(markdown: string): ChecklistAudit {
  let checked = 0;
  let open = 0;
  const unnamed: string[] = [];
  for (const line of markdown.split('\n')) {
    const match = line.match(/^\s*- \[(x| )\] (.+)$/);
    if (!match) continue;
    if (match[1] === ' ') {
      open += 1;
    } else {
      checked += 1;
      if (!NAMED_VERIFICATION.test(match[2] ?? '')) unnamed.push(match[2]!.trim());
    }
  }
  return { checked, open, unnamed, pass: unnamed.length === 0 };
}
