import { PDF_HIGHLIGHT_COLORS } from '@dockflow/lib/document/pdf';

export function highlightColorCss(color: string): string {
  return PDF_HIGHLIGHT_COLORS[color] ?? PDF_HIGHLIGHT_COLORS.yellow ?? '';
}
