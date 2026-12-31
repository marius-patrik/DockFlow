import { officeTheme, type SheetTheme } from '@dockflow/plugin-sheet/functions/sheet-model';
import { THEME_COLOR_SLOTS } from '@dockflow/plugin-sheet/functions/sheet-themes';
import { normalizeThemeHex } from './normalize-theme-hex';

const unescapeXml = (text: string) =>
  text
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');

/** Junk-tolerant parse: missing slots/fonts fall back to Office. */
export function themeFromXml(xml: string): SheetTheme {
  const fallback = officeTheme();
  const name =
    unescapeXml(xml.match(/<a:theme[^>]*\bname="([^"]*)"/)?.[1] ?? '').trim() || fallback.name;
  const colors = { ...fallback.colors };
  for (const slot of THEME_COLOR_SLOTS) {
    const section = xml.match(new RegExp(`<a:${slot}>([\\s\\S]*?)</a:${slot}>`))?.[1];
    if (!section) continue;
    const srgb = section.match(/<a:srgbClr[^>]*\bval="([0-9a-fA-F]{6})"/)?.[1];
    const sys = section.match(/<a:sysClr[^>]*\blastClr="([0-9a-fA-F]{6})"/)?.[1];
    const parsed = normalizeThemeHex(`#${srgb ?? sys ?? ''}`);
    if (parsed) colors[slot] = parsed;
  }
  const font = (kind: 'majorFont' | 'minorFont', fallbackFont: string) => {
    const section = xml.match(new RegExp(`<a:${kind}>([\\s\\S]*?)</a:${kind}>`))?.[1];
    const typeface = section?.match(/<a:latin[^>]*\btypeface="([^"]*)"/)?.[1];
    return unescapeXml(typeface ?? '').trim() || fallbackFont;
  };
  const effectsName = xml.match(/<a:fmtScheme[^>]*\bname="([^"]*)"/)?.[1]?.toLowerCase();
  const effects: SheetTheme['effects'] =
    effectsName === 'subtle' || effectsName === 'moderate' || effectsName === 'intense'
      ? effectsName
      : 'office';
  return {
    name: name.slice(0, 255),
    colors,
    majorFont: font('majorFont', fallback.majorFont).slice(0, 128),
    minorFont: font('minorFont', fallback.minorFont).slice(0, 128),
    effects,
  };
}
