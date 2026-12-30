import { CS_SK_GLYPHS } from './i18n';

export function diacriticsCoverage(text: string): {
  present: string[];
  missingFromSample: string[];
  hasDiacritics: boolean;
} {
  const present = [...CS_SK_GLYPHS].filter((glyph) => text.toLowerCase().includes(glyph));
  return {
    present,
    missingFromSample: [...CS_SK_GLYPHS].filter((glyph) => !present.includes(glyph)),
    hasDiacritics: present.length > 0,
  };
}
