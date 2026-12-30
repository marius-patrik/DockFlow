import { iconThemeFontFaces } from '@dockflow/plugin-code/functions/vscode-format/icon-theme-font-faces';

/**
 * Register embedded VS Code icon-theme fonts (PLAN 29) as `@font-face`
 * rules, one style element per family, updated in place when the
 * imported theme changes. Glyph custom icons reference the family by
 * name, so this is the single place the font bytes enter the DOM.
 */
export function ensureIconThemeFonts(documents: unknown): void {
  if (typeof document === 'undefined') return;
  for (const face of iconThemeFontFaces(documents)) {
    const id = `dockflow-icon-font-${face.family}`;
    const format = face.dataUri.includes('woff2')
      ? 'woff2'
      : face.dataUri.includes('woff')
        ? 'woff'
        : 'truetype';
    const css =
      `@font-face{font-family:'${face.family}';src:url(${face.dataUri}) format('${format}');` +
      `font-weight:${face.weight};font-style:${face.style}}`;
    const existing = document.getElementById(id);
    if (existing) {
      if (existing.textContent !== css) existing.textContent = css;
      continue;
    }
    const style = document.createElement('style');
    style.id = id;
    style.textContent = css;
    document.head.append(style);
  }
}
