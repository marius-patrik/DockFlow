import { isNonConsumptionFile } from './is-non-consumption-file';
import type { SourceFile } from './settings-dead-keys';

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Comment lines (//, /*, *) mention keys without consuming them. */
function codeLines(content: string): string[] {
  return content.split('\n').filter((line) => {
    const trimmed = line.trimStart();
    return !trimmed.startsWith('//') && !trimmed.startsWith('*') && !trimmed.startsWith('/*');
  });
}

/**
 * Keys consumed by the given source files: literal occurrences plus
 * last-segment template completions (see header). Non-consumption
 * files are skipped even when passed in.
 */
export function findConsumedKeys(keys: string[], files: SourceFile[]): Set<string> {
  const consumed = new Set<string>();
  if (keys.length === 0) return consumed;
  // Longest first so a key that prefixes another wins the match;
  // boundaries stop `general.quietHours` claiming `...quietHoursStart`
  // and stop suffix matches inside longer identifiers.
  const literal = new RegExp(
    `(?<![A-Za-z0-9_.])(?:${[...keys]
      .sort((a, b) => b.length - a.length)
      .map(escapeRegExp)
      .join('|')})(?![A-Za-z0-9_])`,
    'g',
  );
  // `appearance.density${region}` — prefix ends mid-segment.
  const templatePrefix = /`([a-z][a-zA-Z0-9]*(?:\.[a-zA-Z0-9]+)+)\$\{/g;
  for (const { file, content } of files) {
    if (isNonConsumptionFile(file)) continue;
    for (const line of codeLines(content)) {
      for (const match of line.matchAll(literal)) consumed.add(match[0]);
      for (const match of line.matchAll(templatePrefix)) {
        const prefix = match[1]!;
        for (const key of keys) {
          if (key.startsWith(prefix) && /^[A-Z][a-zA-Z0-9]*$/.test(key.slice(prefix.length))) {
            consumed.add(key);
          }
        }
      }
    }
  }
  return consumed;
}
