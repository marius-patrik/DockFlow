import type { MathAutoCorrectOptions } from './equations';

export function normalizeMathAutoCorrectOptions(value: unknown): MathAutoCorrectOptions {
  const raw = (value ?? {}) as Partial<MathAutoCorrectOptions>;
  const replacements: Record<string, string> = {};
  if (raw.replacements && typeof raw.replacements === 'object') {
    for (const [key, entry] of Object.entries(raw.replacements).slice(0, 200)) {
      if (key.length <= 32 && typeof entry === 'string' && entry.length <= 32) {
        replacements[key] = entry;
      }
    }
  }
  return { enabled: raw.enabled !== false, replacements };
}
