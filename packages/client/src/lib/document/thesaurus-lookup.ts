import { THESAURUS } from './review';

export function thesaurusLookup(word: string): {
  word: string;
  synonyms: string[];
  antonyms: string[];
  found: boolean;
} {
  const key = word
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}'-]/gu, '');
  const entry = THESAURUS[key];
  // Reverse lookup: a word listed as a synonym suggests its headword back.
  const reverse = Object.entries(THESAURUS)
    .filter(([, v]) => v.synonyms.includes(key))
    .map(([k]) => k);
  const synonyms = [...new Set([...(entry?.synonyms ?? []), ...reverse])].filter((s) => s !== key);
  return {
    word: key,
    synonyms,
    antonyms: entry?.antonyms ?? [],
    found: Boolean(entry || reverse.length),
  };
}
