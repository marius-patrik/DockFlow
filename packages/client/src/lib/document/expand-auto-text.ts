import { BUILTIN_AUTOTEXT } from './autocorrect';

export function expandAutoText(name: string, userEntries: Record<string, string>): string | null {
  const entries = { ...BUILTIN_AUTOTEXT, ...userEntries };
  const exact = entries[name];
  if (exact !== undefined) return exact;
  const lower = name.toLowerCase();
  for (const [key, value] of Object.entries(entries)) {
    if (key.toLowerCase() === lower) return value;
  }
  // F3 expands a unique prefix, as in Word.
  const prefixes = Object.entries(entries).filter(([key]) => key.toLowerCase().startsWith(lower));
  return prefixes.length === 1 ? (prefixes[0]?.[1] ?? null) : null;
}
