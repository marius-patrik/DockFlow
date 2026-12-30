import type { HeaderFooterConfig } from '@dockflow/lib/document-types';
import { TYPST_PATTERNS } from './header-footer';

export function typstZoneContent(
  text: string,
  config: HeaderFooterConfig,
  escapeText: (text: string) => string,
): string {
  const pattern = TYPST_PATTERNS[config.pageNumber.format];
  const chapterPrefix = config.pageNumber.chapter
    ? `#counter(heading).display("1")${config.pageNumber.chapterSeparator}`
    : '';
  return text
    .split(/(\{(?:page|pages|title|author|chapter|date|time)\})/g)
    .map((part) => {
      switch (part) {
        case '{page}':
          return `${chapterPrefix}#counter(page).display("${pattern}")`;
        case '{pages}':
          return `#numbering("${pattern}", counter(page).final().first())`;
        case '{date}':
          return '#datetime.today().display()';
        case '{time}':
          return '#datetime.today().display("[hour]:[minute]")';
        case '{title}':
        case '{author}':
        case '{chapter}':
          // Document metadata tokens have no Typst counter; the panel
          // preview resolves them, export keeps the literal token out.
          return '';
        default:
          return escapeText(part);
      }
    })
    .join('');
}
