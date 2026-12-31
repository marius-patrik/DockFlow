import type { DocumentDesign } from '@dockflow/lib/document-types';
import { DEFAULT_DOCUMENT_DESIGN } from './design-catalogue';
import { THEME_COLOUR_SLOTS } from './design-storage';
import { normalizeDocumentDesign } from './normalize-document-design';

/** Parse an OOXML theme document; null when it carries no scheme. */
export function parseThmxXml(xml: string): DocumentDesign | null {
  if (!/<[^>]*clrScheme[\s>]/.test(xml)) return null;
  const name = /<a:theme[^>]*\sname="([^"]*)"/.exec(xml)?.[1] ?? 'Custom theme';
  const slotColour = (slot: string): string | null => {
    const block = new RegExp(`<a:${slot}>([\\s\\S]*?)</a:${slot}>`).exec(xml)?.[1];
    if (!block) return null;
    const srgb = /srgbClr val="([0-9a-fA-F]{6})"/.exec(block)?.[1];
    if (srgb) return `#${srgb.toLowerCase()}`;
    const sys = /sysClr[^>]*lastClr="([0-9a-fA-F]{6})"/.exec(block)?.[1];
    return sys ? `#${sys.toLowerCase()}` : null;
  };
  const coloursRaw: Record<string, string> = {};
  for (const [key, slot] of THEME_COLOUR_SLOTS) {
    const value = slotColour(slot);
    if (value) coloursRaw[key] = value;
  }
  const major = /<a:majorFont>[\s\S]*?<a:latin typeface="([^"]*)"/.exec(xml)?.[1];
  const minor = /<a:minorFont>[\s\S]*?<a:latin typeface="([^"]*)"/.exec(xml)?.[1];
  const effects = /<a:fmtScheme name="(none|subtle|moderate|intense)"/.exec(xml)?.[1];
  return normalizeDocumentDesign({
    ...DEFAULT_DOCUMENT_DESIGN,
    themeId: 'custom',
    themeName: name,
    colours: coloursRaw,
    fonts: {
      heading: major || DEFAULT_DOCUMENT_DESIGN.fonts.heading,
      body: minor || DEFAULT_DOCUMENT_DESIGN.fonts.body,
    },
    effects: effects ?? 'subtle',
    defaults: {
      ...DEFAULT_DOCUMENT_DESIGN.defaults,
      fontFamily: minor || DEFAULT_DOCUMENT_DESIGN.defaults.fontFamily,
    },
  });
}
