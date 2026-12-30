import type { RestrictEditingIssue, RestrictEditingSettings } from './restrict-editing';

export function validateRestrictEditing(settings: RestrictEditingSettings): RestrictEditingIssue[] {
  const issues: RestrictEditingIssue[] = [];
  const seen = new Set<string>();
  settings.editableRanges.forEach((range, index) => {
    if (range.from > range.to)
      issues.push({
        code: 'inverted-range',
        message:
          `Editable range ${index} starts after it ends (${range.from} > ${range.to}); ` +
          'it grants nothing.',
        index,
      });
    if (range.principals.length === 0)
      issues.push({
        code: 'range-open-to-everyone',
        message: `Editable range ${index} names no user or group, so everyone may edit it.`,
        index,
      });
    const key = `${range.from}:${range.to}:${[...range.principals].sort().join(',')}`;
    if (seen.has(key))
      issues.push({
        code: 'duplicate-range',
        message: `Editable range ${index} duplicates an earlier range.`,
        index,
      });
    seen.add(key);
    for (const principal of range.principals) {
      if (settings.blockedAuthors.includes(principal))
        issues.push({
          code: 'blocked-author-has-range',
          message: `Blocked author ${principal} is named on editable range ${index}; the block wins.`,
          index,
        });
    }
  });
  for (let i = 0; i < settings.editableRanges.length; i++) {
    for (let j = i + 1; j < settings.editableRanges.length; j++) {
      const a = settings.editableRanges[i];
      const b = settings.editableRanges[j];
      if (!a || !b) continue;
      const shared = a.principals.filter((p) => b.principals.includes(p));
      if (shared.length > 0 && a.from <= b.to && b.from <= a.to)
        issues.push({
          code: 'overlapping-ranges',
          message: `Editable ranges ${i} and ${j} overlap for ${shared.join(', ')}.`,
          index: j,
        });
    }
  }
  if (settings.mode === 'none' && settings.allowedStyles.length > 0)
    issues.push({
      code: 'allowed-styles-without-protection',
      message: 'Allowed styles only restrict formatting while a protect mode is on.',
    });
  return issues;
}
