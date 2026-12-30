import { SOURCE_TYPES, type SourceRecord } from './references';
import { oneOf } from './references-one-of';
import { str } from './references-str';
import { slugify } from './slugify';

export function normalizeSource(value: unknown): SourceRecord {
  const v = (value ?? {}) as Record<string, unknown>;
  const authors = Array.isArray(v.authors)
    ? v.authors
        .map((a) => str(a, 200))
        .filter(Boolean)
        .slice(0, 50)
    : str(v.authors, 1000)
        .split(/[;\n]/)
        .map((a) => a.trim())
        .filter(Boolean);
  return {
    id: str(v.id, 100) || slugify(`${authors[0] ?? 'source'}-${str(v.year, 20)}`),
    type: oneOf(v.type, SOURCE_TYPES, 'book'),
    authors,
    title: str(v.title, 1000),
    year: str(v.year, 20),
    publisher: str(v.publisher, 500),
    city: str(v.city, 200),
    journal: str(v.journal, 500),
    volume: str(v.volume, 50),
    issue: str(v.issue, 50),
    pages: str(v.pages, 100),
    url: str(v.url, 2000),
    accessed: str(v.accessed, 100),
    placeholder: v.placeholder === true,
  };
}
