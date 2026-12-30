export function isRevert(subject: string): boolean {
  return /^Revert\b/.test(subject) || /^revert(\(|:)/.test(subject);
}
