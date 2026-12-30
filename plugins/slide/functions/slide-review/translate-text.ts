import { GLOSSARY } from './part-01';

export function translateText(text: string, from: string, to: string): string {
  if (from === to) return text;
  return text.replace(/[\p{L}][\p{L}'’-]*/gu, (word) => {
    const entry = GLOSSARY[word.toLowerCase()];
    if (!entry) return word;
    if (to === 'en') return word;
    const translated = entry[to];
    if (!translated) return word;
    return /^[A-Z]/.test(word)
      ? (translated[0] ?? '').toUpperCase() + translated.slice(1)
      : translated;
  });
}
