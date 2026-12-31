/** A dead-letter is only valid with task, step, reason and next action. */
export function validateDeadLetter(record: unknown): string[] {
  if (!record || typeof record !== 'object') return ['not an object'];
  const r = record as Record<string, unknown>;
  const problems: string[] = [];
  for (const field of ['task', 'step', 'reason', 'nextAction']) {
    if (
      typeof r[field] !== 'string' ||
      !(r[field] as string).trim() ||
      r[field] === 'unspecified'
    ) {
      problems.push(`missing ${field}`);
    }
  }
  if (!['transient', 'model-fixable', 'permanent', 'budget'].includes(String(r.class))) {
    problems.push('unknown class');
  }
  if (typeof r.attempts !== 'number' || r.attempts < 1) problems.push('attempts < 1');
  return problems;
}
