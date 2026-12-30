import { DICTIONARIES, type SpellIssue } from './type-system';

export function spellcheck(
  text: string,
  language = 'en',
  userDictionary: string[] = [],
): SpellIssue[] {
  const dict = new Set([
    ...(DICTIONARIES[language.slice(0, 2)] ?? DICTIONARIES.en ?? []),
    ...userDictionary.map((w) => w.toLocaleLowerCase()),
  ]);
  const issues: SpellIssue[] = [];
  for (const match of text.matchAll(/[\p{L}][\p{L}'’-]*/gu)) {
    const word = match[0];
    const lower = word.toLocaleLowerCase();
    if (dict.has(lower) || /^\p{Lu}/u.test(word)) continue;
    const suggestions = [...dict]
      .filter((d) => Math.abs(d.length - lower.length) <= 2 && d[0] === lower[0])
      .slice(0, 3);
    issues.push({ word, start: match.index, end: match.index + word.length, suggestions });
  }
  return issues;
}
