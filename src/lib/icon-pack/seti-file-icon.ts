/**
 * Bundled Seti file-icon pack (TODO row 52, Patrik approved
 * 2026-12-28): `seti-icons` (MIT) SVG glyphs + colour names, the
 * Seti-UI set VS Code ships. The package loads lazily in
 * `file-icons.tsx`; this module only maps its colour names to hex
 * and makes the glyph inherit `currentColor`.
 */
const SETI_COLORS: Record<string, string> = {
  blue: '#519aba',
  green: '#8dc149',
  grey: '#6d8086',
  'grey-light': '#a074c4',
  ignore: '#41535b',
  orange: '#e37933',
  pink: '#f55385',
  purple: '#a074c4',
  red: '#cc3e44',
  white: '#d4d7d6',
  yellow: '#cbcb41',
};

export function setiColor(colorName: string): string {
  return SETI_COLORS[colorName] ?? '#6d8086';
}

/** Seti SVGs carry no fill; force currentColor so colour modes work. */
export function setiSvg(svg: string): string {
  return svg.replace('<svg ', '<svg fill="currentColor" ');
}
