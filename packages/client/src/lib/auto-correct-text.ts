import {
  AUTOCORRECT_REPLACEMENTS,
  type AutoCorrectOptions,
  DAYS,
  DEFAULT_AUTOCORRECT,
} from '@dockflow/plugin-slide/functions/slide-editing';

function preserveCase(source: string, replacement: string): string {
  if (source.length > 1 && source === source.toUpperCase()) return replacement.toUpperCase();
  if (source[0] === source[0]?.toUpperCase()) {
    return (replacement[0] ?? '').toUpperCase() + replacement.slice(1);
  }
  return replacement;
}

/** Apply AutoCorrect rules; returns corrected text + change descriptions. */
export function autoCorrectText(
  text: string,
  options: AutoCorrectOptions = DEFAULT_AUTOCORRECT,
): { text: string; changes: string[] } {
  const changes: string[] = [];
  const exceptions = new Set(options.exceptions.map((w) => w.toLowerCase()));
  let next = text;

  if (options.symbols) {
    next = next
      .replace(/\(c\)/gi, '©')
      .replace(/\(r\)/gi, '®')
      .replace(/\(tm\)/gi, '™')
      .replace(/\(p\)/gi, '℗');
    if (next !== text) changes.push('symbols');
  }
  if (options.ellipsis) {
    const before = next;
    next = next.replace(/\.\.\./g, '…');
    if (next !== before) changes.push('ellipsis');
  }
  if (options.smartDashes) {
    const before = next;
    next = next.replace(/(\d)\s*--\s*(\d)/g, '$1–$2').replace(/ -- /g, ' — ');
    if (next !== before) changes.push('dashes');
  }
  if (options.replaceAsYouType) {
    const table = { ...AUTOCORRECT_REPLACEMENTS, ...options.replacements };
    next = next.replace(/[\p{L}']+/gu, (word) => {
      const replacement = table[word.toLowerCase()];
      if (!replacement || exceptions.has(word.toLowerCase())) return word;
      const fixed = preserveCase(word, replacement);
      if (fixed !== word) changes.push(`${word} → ${fixed}`);
      return fixed;
    });
  }
  if (options.smartQuotes) {
    const before = next;
    next = next
      .replace(/"([^"\n]*)"/g, '“$1”')
      .replace(/(\w)'(\w)/g, '$1’$2')
      .replace(/'([^'\n]*)'/g, '‘$1’');
    if (next !== before) changes.push('smart quotes');
  }
  if (options.correctTwoInitialCapitals) {
    next = next.replace(/\b([A-Z])([A-Z])([a-z]+)\b/g, (word, first, second, rest) => {
      if (exceptions.has(word.toLowerCase())) return word;
      changes.push(`${word} → ${first}${second.toLowerCase()}${rest}`);
      return `${first}${second.toLowerCase()}${rest}`;
    });
  }
  if (options.capitaliseDays) {
    next = next.replace(
      new RegExp(`\\b(${DAYS.join('|')})\\b`, 'gi'),
      (word) => (word[0] ?? '').toUpperCase() + word.slice(1).toLowerCase(),
    );
  }
  if (options.capitaliseSentences) {
    next = next.replace(
      /(^|[.!?…]\s+|\n\s*)([a-zà-ž])/g,
      (_m, prefix: string, letter: string) => prefix + letter.toUpperCase(),
    );
    next = next.replace(/\bi\b/g, 'I');
  }
  return { text: next, changes };
}
