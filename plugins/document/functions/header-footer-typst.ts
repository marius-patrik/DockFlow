import type { HeaderFooterConfig } from '@dockflow/lib/document-types';
import { typstZones } from './header-footer-typst-zones';

function typstVariant(
  config: HeaderFooterConfig,
  escapeText: (text: string) => string,
  kind: 'header' | 'footer',
): string {
  const position = config.pageNumber.position;
  const numberHere =
    (kind === 'header' && position === 'top') || (kind === 'footer' && position === 'bottom');
  const primary = typstZones(config[kind], config, escapeText, numberHere);
  const branches: Array<{ condition: string; content: string }> = [];
  if (config.differentFirstPage) {
    branches.push({
      condition: 'here().page() == 1',
      content: typstZones(config.firstPage[kind], config, escapeText, false),
    });
  }
  if (config.differentOddEven) {
    branches.push({
      condition: 'calc.even(here().page())',
      content: typstZones(config.evenPage[kind], config, escapeText, false),
    });
  }
  if (!branches.length) return `context ${primary}`;
  const chain = branches
    .map((branch) => `if ${branch.condition} { ${branch.content} }`)
    .join(' else ');
  return `context { ${chain} else { ${primary} } }`;
}

/**
 * Typst `#set page(…)` header/footer clauses plus an optional
 * page-counter start line. Margin page numbers ride in the header
 * grid's outer zone (Typst has no margin content area).
 */
export function headerFooterTypst(
  config: HeaderFooterConfig,
  escapeText: (text: string) => string,
): { clauses: string; counterStart: string } {
  const marginConfig: HeaderFooterConfig =
    config.pageNumber.enabled &&
    (config.pageNumber.position === 'margin-left' || config.pageNumber.position === 'margin-right')
      ? {
          ...config,
          pageNumber: {
            ...config.pageNumber,
            position: 'top',
            alignment: config.pageNumber.position === 'margin-left' ? 'left' : 'right',
          },
        }
      : config;
  const header = typstVariant(marginConfig, escapeText, 'header');
  const footer = typstVariant(marginConfig, escapeText, 'footer');
  return {
    clauses: `header: ${header}, footer: ${footer},`,
    counterStart:
      config.pageNumber.startAt === null
        ? ''
        : `#counter(page).update(${config.pageNumber.startAt})`,
  };
}
