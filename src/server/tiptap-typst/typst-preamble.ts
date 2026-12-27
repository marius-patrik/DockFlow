import { DEFAULT_PAGE_SETUP, type PageSetup } from '../../lib/document-types';
import { designTypst, normalizeDocumentDesign } from '../../lib/document/design';
import { headerFooterTypst, normalizeHeaderFooter } from '../../lib/document/header-footer';
import { escapeTypst } from './escape-typst';
import { escapeTypstString } from './escape-typst-string';

export function typstPreamble(setup: PageSetup = DEFAULT_PAGE_SETUP): string {
  // Insert > Header & Footer config (docs/plans/document-header-footer.md):
  // three-zone grids, variant selection and page-number formats via the
  // shared engine. Without a config the legacy centred strings emit
  // exactly as before.
  // Design tab (docs/plans/document-design.md): theme colours/fonts,
  // spacing and print background/watermark/border. Absent design
  // emits nothing, keeping stock preambles byte-identical.
  const designLines = setup.design
    ? designTypst(normalizeDocumentDesign(setup.design), escapeTypst)
    : [];
  if (setup.headerFooter) {
    const { clauses, counterStart } = headerFooterTypst(
      normalizeHeaderFooter(setup.headerFooter, setup),
      escapeTypst,
    );
    return [
      `#set page(paper: "${setup.paper}", margin: ${setup.marginCm}cm, ${clauses})`,
      `#set text(font: "${escapeTypstString(setup.fontFamily)}", size: ${setup.fontSizePt}pt)`,
      '#set par(justify: true)',
      ...designLines,
      ...(counterStart ? [counterStart] : []),
      '',
    ].join('\n');
  }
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
    ...designLines,
    '',
  ].join('\n');
}
