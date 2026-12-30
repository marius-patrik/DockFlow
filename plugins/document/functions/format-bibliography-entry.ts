import { parseAuthor } from './parse-author';
import type { CitationStyle, SourceRecord } from './references';
import { initials } from './references-initials';

function authorList(source: SourceRecord, style: CitationStyle): string {
  const parsed = source.authors.map(parseAuthor);
  if (parsed.length === 0) return '';
  switch (style) {
    case 'apa':
    case 'harvard':
      return parsed
        .map((a, i) =>
          i === parsed.length - 1 && parsed.length > 1
            ? `& ${a.surname}, ${initials(a.given)}`
            : `${a.surname}, ${initials(a.given)}`,
        )
        .join(', ');
    case 'mla':
    case 'chicago':
    case 'turabian': {
      const first = parsed[0] as { surname: string; given: string };
      if (parsed.length === 1) return `${first.surname}, ${first.given}`;
      if (parsed.length === 2) {
        const second = parsed[1] as { surname: string; given: string };
        return `${first.surname}, ${first.given}, and ${second.given} ${second.surname}`;
      }
      return `${first.surname}, ${first.given}, et al.`;
    }
    case 'ieee':
      return parsed.map((a) => `${initials(a.given)} ${a.surname}`).join(', ');
  }
}

export function formatBibliographyEntry(source: SourceRecord, style: CitationStyle): string {
  const authors = authorList(source, style);
  const year = source.year || 'n.d.';
  const title = source.title || '(untitled)';
  const tail = [source.journal, source.publisher, source.city, source.url]
    .filter(Boolean)
    .join(', ');
  switch (style) {
    case 'apa':
    case 'harvard':
      return [authors && `${authors} (${year}).`, `${title}.`, tail && `${tail}.`]
        .filter(Boolean)
        .join(' ');
    case 'mla':
      return [authors && `${authors}.`, `"${title}."`, tail && `${tail},`, `${year}.`]
        .filter(Boolean)
        .join(' ');
    case 'chicago':
    case 'turabian':
      return [authors && `${authors}.`, `${title}.`, tail && `${tail},`, `${year}.`]
        .filter(Boolean)
        .join(' ');
    case 'ieee':
      return [
        authors && `${authors},`,
        `"${title},"`,
        source.journal && `${source.journal},`,
        source.volume && `vol. ${source.volume},`,
        source.pages && `pp. ${source.pages},`,
        `${year}.`,
      ]
        .filter(Boolean)
        .join(' ');
  }
}
