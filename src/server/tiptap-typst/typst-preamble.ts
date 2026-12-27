import { DEFAULT_PAGE_SETUP, type PageSetup } from '../../lib/document-types';
import { escapeTypst } from './escape-typst';
import { escapeTypstString } from './escape-typst-string';

export function typstPreamble(setup: PageSetup = DEFAULT_PAGE_SETUP): string {
  const header = setup.header.trim()
    ? `header: align(center)[${escapeTypst(setup.header.trim())}],`
    : '';
  // Custom footer replaces the numbering display, so fold the counter
  // into it (needs `context`); otherwise plain numbering suffices.
  const numbering = setup.pageNumbers && !setup.footer.trim() ? 'numbering: "1",' : '';
  const footer = setup.footer.trim()
    ? `footer: context align(center)[${escapeTypst(setup.footer.trim())}${
        setup.pageNumbers ? ' · #counter(page).display()' : ''
      }],`
    : '';
  return [
    `#set page(paper: "${setup.paper}", margin: ${setup.marginCm}cm, ${numbering} ${header} ${footer})`,
    `#set text(font: "${escapeTypstString(setup.fontFamily)}", size: ${setup.fontSizePt}pt)`,
    '#set par(justify: true)',
    '',
  ].join('\n');
}
