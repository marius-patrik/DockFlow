import { THESAURUS } from './part-01';

export function thesaurusLookup(word: string) {
  const entry = THESAURUS[word.toLowerCase().trim()];
  return {
    word: word.trim(),
    synonyms: entry?.synonyms ?? [],
    antonyms: entry?.antonyms ?? [],
    definition: entry?.definition ?? '',
    webSearchUrl: `https://www.google.com/search?q=${encodeURIComponent(`define ${word.trim()}`)}`,
  };
}
