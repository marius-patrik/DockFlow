import { THEME_COLOR_SLOTS } from '@dockflow/plugin-slide/functions/slide-design';
import type { SlideTheme } from '@dockflow/plugin-slide/functions/slide-model';
import { makeTheme } from './slide-design-make-theme';
import { themeColors } from './theme-colors';
import { withThemeColors } from './with-theme-colors';

/** Parse a DrawingML theme (theme1.xml inside .thmx/.potx, or raw XML). */
export function parseThemeXml(xml: string, fallbackName = 'Imported theme'): SlideTheme {
  const name = /<a:theme[^>]*\bname="([^"]+)"/.exec(xml)?.[1] ?? fallbackName;
  const scheme = /<a:clrScheme[\s\S]*?<\/a:clrScheme>/.exec(xml)?.[0] ?? xml;
  const colors = THEME_COLOR_SLOTS.map((slot) => {
    const block = new RegExp(`<a:${slot}>([\\s\\S]*?)</a:${slot}>`).exec(scheme)?.[1] ?? '';
    const srgb = /<a:srgbClr[^>]*\bval="([0-9a-fA-F]{6})"/.exec(block)?.[1];
    const sys = /<a:sysClr[^>]*\blastClr="([0-9a-fA-F]{6})"/.exec(block)?.[1];
    const value = srgb ?? sys;
    return value ? `#${value.toLowerCase()}` : null;
  });
  const font = (tag: string, script = 'latin') => {
    const block = new RegExp(`<a:${tag}>([\\s\\S]*?)</a:${tag}>`).exec(xml)?.[1] ?? '';
    return new RegExp(`<a:${script}[^>]*\\btypeface="([^"]+)"`).exec(block)?.[1] ?? '';
  };
  const base = makeTheme({ name });
  const filled = colors.map((c, i) => c ?? themeColors(base)[i] ?? '');
  return {
    ...withThemeColors(base, filled),
    headingFont: font('majorFont') || base.headingFont,
    bodyFont: font('minorFont') || base.bodyFont,
    headingFontEa: font('majorFont', 'ea'),
    bodyFontEa: font('minorFont', 'ea'),
    headingFontCs: font('majorFont', 'cs'),
    bodyFontCs: font('minorFont', 'cs'),
  };
}
