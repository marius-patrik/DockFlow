import { loadFont } from './illustrator-text-load-font';

/** Glyph browser data: supported codepoints, searchable, paged. */
export async function listGlyphs(
  family: string,
  query: string,
  offset: number,
  limit: number,
): Promise<{
  glyphs: { char: string; codepoint: number; name: string }[];
  total: number;
  features: string[];
  axes: Record<string, unknown>;
}> {
  const { face } = await loadFont(family, {});
  const all = [...face.collectUnicodes()].filter((cp) => cp >= 0x20 && cp !== 0x7f);
  const q = query.trim().toLowerCase();
  const filtered = q
    ? all.filter((cp) => {
        const char = String.fromCodePoint(cp);
        return char.toLowerCase().includes(q) || cp.toString(16).includes(q.replace(/^u\+/, ''));
      })
    : all;
  return {
    glyphs: filtered.slice(offset, offset + limit).map((cp) => ({
      char: String.fromCodePoint(cp),
      codepoint: cp,
      name: `U+${cp.toString(16).toUpperCase().padStart(4, '0')}`,
    })),
    total: filtered.length,
    features: [
      ...new Set([...face.getTableFeatureTags('GSUB'), ...face.getTableFeatureTags('GPOS')]),
    ].sort(),
    axes: face.getAxisInfos() as Record<string, unknown>,
  };
}
