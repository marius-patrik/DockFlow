import { parseAuthor } from './parse-author';
import type { CitationOptions, CitationStyle, SourceRecord } from './references';

export function formatCitation(
  source: SourceRecord,
  style: CitationStyle,
  options: CitationOptions = {},
  number = 1,
): string {
  const surnames = source.authors.map((a) => parseAuthor(a).surname);
  const authorPart = options.suppressAuthor
    ? ''
    : surnames.length === 0
      ? ''
      : surnames.length === 1
        ? surnames[0]
        : surnames.length === 2
          ? `${surnames[0]} & ${surnames[1]}`
          : `${surnames[0]} et al.`;
  const yearPart = options.suppressYear ? '' : source.year || 'n.d.';
  const pagesPart = options.pages ? `, p. ${options.pages}` : '';
  let core: string;
  switch (style) {
    case 'ieee':
      core = `[${number}]`;
      break;
    case 'mla':
      core = `(${[authorPart, options.pages].filter(Boolean).join(' ')})`;
      break;
    case 'chicago':
    case 'turabian':
      core = `(${[authorPart, yearPart, options.pages].filter(Boolean).join(' ')})`;
      break;
    default:
      core = `(${[authorPart, yearPart].filter(Boolean).join(', ')}${pagesPart})`;
  }
  if (!options.suppressTitle && surnames.length === 0 && style !== 'ieee' && source.title) {
    core = `("${source.title}"${yearPart ? `, ${yearPart}` : ''})`;
  }
  return [options.prefix, core, options.suffix].filter(Boolean).join(' ');
}
