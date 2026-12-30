export function isFix(subject: string): boolean {
  return /^fix(\(|:)/.test(subject) || /\bfix(es|ed)?\b/i.test(subject.split(':')[0] ?? '');
}
