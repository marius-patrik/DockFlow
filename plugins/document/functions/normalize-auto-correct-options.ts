import { type AutoCorrectOptions, DEFAULT_AUTOCORRECT_OPTIONS } from './autocorrect';

export function normalizeAutoCorrectOptions(raw: unknown): AutoCorrectOptions {
  const value = (raw ?? {}) as Partial<AutoCorrectOptions>;
  const bool = (v: unknown, fallback: boolean) => (typeof v === 'boolean' ? v : fallback);
  const exceptions = Array.isArray(value.exceptions)
    ? [
        ...new Set(
          value.exceptions.filter((v) => typeof v === 'string' && v.trim()).map((v) => v.trim()),
        ),
      ].slice(0, 500)
    : [...DEFAULT_AUTOCORRECT_OPTIONS.exceptions];
  const replacements: Record<string, string> = {};
  if (value.replacements && typeof value.replacements === 'object') {
    for (const [from, to] of Object.entries(value.replacements).slice(0, 500)) {
      if (from.trim() && typeof to === 'string' && to) replacements[from.trim()] = to;
    }
  }
  return {
    capitalizeSentences: bool(value.capitalizeSentences, true),
    capitalizeDays: bool(value.capitalizeDays, true),
    twoInitialCapitals: bool(value.twoInitialCapitals, true),
    accidentalCapsLock: bool(value.accidentalCapsLock, true),
    replaceTextAsYouType: bool(value.replaceTextAsYouType, true),
    mathAutoCorrect: bool(value.mathAutoCorrect, true),
    exceptions,
    replacements,
  };
}
