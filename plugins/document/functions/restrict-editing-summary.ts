import type { RestrictEditingSettings } from './restrict-editing';

export function restrictEditingSummary(settings: RestrictEditingSettings) {
  return {
    mode: settings.mode,
    editableRangeCount: settings.editableRanges.length,
    blockedAuthorCount: settings.blockedAuthors.length,
    allowedStyleCount: settings.allowedStyles.length,
    groupExceptions: [
      ...new Set(
        settings.editableRanges.flatMap((range) =>
          range.principals.filter((p) => p.startsWith('group:')).map((p) => p.slice(6)),
        ),
      ),
    ].sort(),
  };
}
