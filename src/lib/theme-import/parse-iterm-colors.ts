import type { ImportedTheme } from './imported-theme';
import { isLightHex } from './is-light-hex';
import { rgbToHex } from './rgb-to-hex';
import { terminalSchemeVars } from './terminal-scheme-vars';

/** One plist colour dict (`Red Component` reals…) → hex, or undefined. */
function plistColour(block: string | undefined): string | undefined {
  if (!block) return undefined;
  const component = (name: string): number | null => {
    const match = new RegExp(
      `<key>${name} Component</key>\\s*<(?:real|integer)>([0-9.eE+-]+)</(?:real|integer)>`,
    ).exec(
      block,
    );
    return match ? Number(match[1]) : null;
  };
  const r = component('Red');
  const g = component('Green');
  const b = component('Blue');
  if (r === null || g === null || b === null) return undefined;
  const alpha = component('Alpha') ?? 1;
  return rgbToHex(r * 255, g * 255, b * 255, alpha);
}

/**
 * iTerm2 `.itermcolors` file (macOS XML plist) → imported theme.
 * The file carries no display name, so the caller may pass the
 * filename stem.
 */
export function parseItermColors(text: string, nameHint?: string): ImportedTheme | null {
  if (!text.includes('<plist') || !text.includes('Ansi 0 Color')) return null;
  const blocks = new Map<string, string>();
  for (const match of text.matchAll(/<key>([^<]+)<\/key>\s*<dict>([\s\S]*?)<\/dict>/g)) {
    blocks.set(match[1], match[2]);
  }
  const background = plistColour(blocks.get('Background Color'));
  const foreground = plistColour(blocks.get('Foreground Color'));
  const ansi = Array.from({ length: 16 }, (_, index) =>
    plistColour(blocks.get(`Ansi ${index} Color`)),
  );
  if (!background || !foreground || ansi.filter(Boolean).length < 8) return null;
  return {
    name: nameHint || 'Imported iTerm2 theme',
    description: 'Imported iTerm2 .itermcolors file.',
    light: isLightHex(background),
    vars: terminalSchemeVars({
      background,
      foreground,
      cursor: plistColour(blocks.get('Cursor Color')),
      selection: plistColour(blocks.get('Selection Color')),
      selectedText: plistColour(blocks.get('Selected Text Color')),
      link: plistColour(blocks.get('Link Color')),
      ansi,
    }),
  };
}
