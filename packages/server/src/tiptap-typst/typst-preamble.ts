import { DEFAULT_PAGE_SETUP, type PageSetup } from '@dockflow/lib/document-types';
import { designTypst, normalizeDocumentDesign } from '@dockflow/plugin-document/functions/design';
import { gutterMarginAdjust } from '@dockflow/plugin-document/functions/gutter-margin-adjust';
import {
  headerFooterTypst,
  normalizeHeaderFooter,
} from '@dockflow/plugin-document/functions/header-footer';
import { layoutTypst } from '@dockflow/plugin-document/functions/layout-typst';
import { escapeTypst } from './escape-typst';
import { escapeTypstString } from './escape-typst-string';

export function typstPreamble(setup: PageSetup = DEFAULT_PAGE_SETUP): string {
  const { pageClauses, lines: layoutLines } = layoutTypst(setup);
  const gutter = gutterMarginAdjust({
    gutterCm: setup.gutterCm ?? 0,
    gutterPosition: setup.gutterPosition ?? 'left',
  });
  const margin =
    gutter.leftCm || gutter.topCm
      ? `(top: ${setup.marginCm + gutter.topCm}cm, bottom: ${setup.marginCm}cm, left: ${setup.marginCm + gutter.leftCm}cm, right: ${setup.marginCm}cm)`
      : `${setup.marginCm}cm`;
  const paperClause = setup.customPaperCm ? '' : `paper: "${setup.paper}", `;
  // Design tab (.agents/requirements/document-design.md): theme colours/fonts,
  // spacing and print background/watermark/border. Absent design
  // emits nothing, keeping stock preambles byte-identical.
  const _designLines = setup.design
    ? designTypst(normalizeDocumentDesign(setup.design), escapeTypst)
    : [];
  const layoutClause = pageClauses.length ? `${pageClauses.join(', ')}, ` : '';
  // Insert > Header & Footer config (.agents/requirements/document-header-footer.md):
  // three-zone grids, variant selection and page-number formats via the
  // shared engine. Without a config the legacy centred strings emit
  // exactly as before.
  // Design tab (.agents/requirements/document-design.md): theme colours/fonts,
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
      `#set page(${paperClause}${layoutClause}margin: ${margin}, ${clauses})`,
      `#set text(font: "${escapeTypstString(setup.fontFamily)}", size: ${setup.fontSizePt}pt)`,
      '#set par(justify: true)',
      ...layoutLines,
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
    `#set page(${paperClause}${layoutClause}margin: ${margin}, ${numbering} ${header} ${footer})`,
    `#set text(font: "${escapeTypstString(setup.fontFamily)}", size: ${setup.fontSizePt}pt)`,
    '#set par(justify: true)',
    ...layoutLines,
    ...designLines,
    '',
  ].join('\n');
}
