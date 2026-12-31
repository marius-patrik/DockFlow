export interface CommitMessageVerdict {
  errors: string[];
  warnings: string[];
}

/** Commit-message validation: empty blocks; subject/body shape warns, never blocks. */
export function validateCommitMessage(message: string): CommitMessageVerdict {
  const errors: string[] = [];
  const warnings: string[] = [];
  const trimmed = message.trim();
  if (!trimmed) {
    errors.push('Commit message is required.');
    return { errors, warnings };
  }
  const lines = trimmed.split('\n');
  const subject = lines[0] ?? '';
  if (subject.length > 72)
    warnings.push(`Subject is ${subject.length} characters; 72 or fewer reads best in logs.`);
  if (subject.endsWith('.')) warnings.push('Subject usually has no trailing period.');
  if (lines.length > 1 && (lines[1] ?? '').trim() !== '')
    warnings.push('Leave a blank line between the subject and the body.');
  return { errors, warnings };
}
