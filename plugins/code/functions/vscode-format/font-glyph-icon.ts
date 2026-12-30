import { iconThemeFontFamily } from '@dockflow/plugin-code/functions/vscode-format/icon-theme-font-family';

/**
 * A VS Code icon-theme font glyph (PLAN 29) as a small SVG custom
 * icon: centred text in the theme font's family. The font itself is
 * stored once per theme (`dockflow.fontFaces` in the preserved
 * document) and registered by `ensureIconThemeFonts`, so glyph icons
 * stay tiny however many definitions share the font. Pure; returns
 * null for a character that is not a single glyph.
 */
export interface FontGlyphIconInput {
  /** VS Code `fontCharacter`, e.g. `\\E001` or a literal character. */
  fontCharacter: string;
  fontId: string;
  fontColor?: string | undefined;
  /** VS Code `fontSize` as a percentage string, e.g. `150%`. */
  fontSize?: string | undefined;
  fontWeight?: string | undefined;
  fontStyle?: string | undefined;
}

const SAFE_TOKEN = /^[a-zA-Z0-9 _-]+$/;
const SAFE_COLOR = /^(#[0-9a-fA-F]{3,8}|[a-zA-Z]+|rgba?\([\d.,\s%]+\)|hsla?\([\d.,\s%deg]+\))$/;

function glyphCharacter(raw: string): string | null {
  const escaped = /^\\([0-9a-fA-F]{1,6})$/.exec(raw.trim());
  if (escaped?.[1]) {
    const code = Number.parseInt(escaped[1], 16);
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : null;
  }
  const chars = [...raw];
  return chars.length === 1 ? (chars[0] ?? null) : null;
}

export function fontGlyphIcon(input: FontGlyphIconInput): string | null {
  const glyph = glyphCharacter(input.fontCharacter);
  if (!glyph) return null;
  const family = iconThemeFontFamily(input.fontId);
  const color =
    input.fontColor && SAFE_COLOR.test(input.fontColor.trim())
      ? input.fontColor.trim()
      : 'currentColor';
  const percent = /^(\d+(?:\.\d+)?)%$/.exec(input.fontSize?.trim() ?? '');
  const size = percent?.[1] ? Math.min(32, Math.max(4, (16 * Number(percent[1])) / 100)) : 16;
  const weight =
    input.fontWeight && SAFE_TOKEN.test(input.fontWeight) ? input.fontWeight : 'normal';
  const style = input.fontStyle && SAFE_TOKEN.test(input.fontStyle) ? input.fontStyle : 'normal';
  const numeric = `&#x${(glyph.codePointAt(0) ?? 0).toString(16)};`;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16">` +
    `<text x="8" y="8" text-anchor="middle" dominant-baseline="central" ` +
    `font-family="'${family}'" font-size="${size}" font-weight="${weight}" ` +
    `font-style="${style}" fill="${color}">${numeric}</text></svg>`
  );
}
