import type { HeaderFooterConfig, HeaderFooterZones } from '@dockflow/lib/document-types';
import { typstZoneContent } from './header-footer-typst-zone-content';

export function typstZones(
  zones: HeaderFooterZones,
  config: HeaderFooterConfig,
  escapeText: (text: string) => string,
  pageNumberHere: boolean,
): string {
  const rendered = { ...zones };
  if (pageNumberHere && config.pageNumber.enabled) {
    const alignment = config.pageNumber.alignment;
    if (!rendered[alignment].includes('{page}')) {
      rendered[alignment] = rendered[alignment] ? `${rendered[alignment]} · {page}` : '{page}';
    }
  }
  if (!rendered.left && !rendered.center && !rendered.right) return '[]';
  const cell = (alignment: string, text: string) =>
    `align(${alignment})[${typstZoneContent(text, config, escapeText)}]`;
  return `grid(columns: (1fr, auto, 1fr), ${cell('left', rendered.left)}, ${cell('center', rendered.center)}, ${cell('right', rendered.right)})`;
}
