import {
  type SlideMasterTextStyle,
  slideMasterTextStyleSchema,
} from '@dockflow/plugin-slide/functions/slide-model';
import { decodeXml } from './decode-xml';
import { EMU_PER_INCH } from './emu-per-inch';
import { MASTER_NUMBER_TYPE } from './master-text-styles-xml';

const NUMBER_STYLE_BY_TYPE = Object.fromEntries(
  Object.entries(MASTER_NUMBER_TYPE).map(([style, type]) => [type, style]),
) as Record<string, SlideMasterTextStyle['numberStyle']>;

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, Number.isFinite(value) ? value : min));

/** One `a:lvlNpPr` block -> master text style; junk values clamp, never throw. */
function parseLevel(block: string): SlideMasterTextStyle {
  const style: Record<string, unknown> = {};
  const defRPr = block.match(/<a:defRPr([^>]*)>([\s\S]*?)<\/a:defRPr>/);
  const attrs = defRPr?.[1] ?? '';
  const inner = defRPr?.[2] ?? '';
  const sz = attrs.match(/\bsz="(\d+)"/)?.[1];
  if (sz) style.fontSize = clamp(Number(sz) / 100, 6, 200);
  if (/\bb="1"/.test(attrs)) style.bold = true;
  if (/\bi="1"/.test(attrs)) style.italic = true;
  const color = inner.match(/<a:solidFill>\s*<a:srgbClr val="([0-9A-Fa-f]{6})"/)?.[1];
  if (color) style.color = `#${color.toLowerCase()}`;
  const font = inner.match(/<a:latin typeface="([^"]+)"/)?.[1];
  if (font && !font.startsWith('+')) style.fontFamily = decodeXml(font).slice(0, 100);

  const indent = block.match(/<a:lvl\d+pPr[^>]*\bindent="(-?\d+)"/)?.[1];
  if (indent) style.bulletIndentIn = clamp(-Number(indent) / EMU_PER_INCH, 0, 2);
  const buClr = block.match(/<a:buClr>\s*<a:srgbClr val="([0-9A-Fa-f]{6})"/)?.[1];
  if (buClr) style.bulletColor = `#${buClr.toLowerCase()}`;
  const buSz = block.match(/<a:buSzPct val="(\d+)"/)?.[1];
  if (buSz) style.bulletSizePct = clamp(Number(buSz) / 1000, 25, 400);

  const buAutoNum = block.match(/<a:buAutoNum type="([^"]+)"(?: startAt="(\d+)")?/);
  const buChar = block.match(/<a:buChar char="([^"]*)"/)?.[1];
  if (buAutoNum) {
    style.listType = 'number';
    style.numberStyle = NUMBER_STYLE_BY_TYPE[buAutoNum[1] ?? ''] ?? 'decimalPeriod';
    if (buAutoNum[2]) style.numberStart = clamp(Number(buAutoNum[2]), 0, 9999);
  } else if (buChar !== undefined) {
    style.listType = 'bullet';
    style.bulletChar = (decodeXml(buChar) || '•').slice(0, 8);
  } else if (/<a:buNone\/>/.test(block)) {
    style.listType = 'none';
  }
  return slideMasterTextStyleSchema.parse(style);
}

/**
 * Parse a slideMaster part's `<p:txStyles>` (§12): title style plus body
 * levels 1-9 with their bullet/numbering styles. Returns null when the
 * part carries no bodyStyle, so import keeps its synthesised master.
 */
export function parseMasterTextStyles(
  xml: string,
): { titleStyle: SlideMasterTextStyle; bodyStyles: SlideMasterTextStyle[] } | null {
  const body = xml.match(/<p:bodyStyle>([\s\S]*?)<\/p:bodyStyle>/)?.[1];
  if (!body) return null;
  const bodyStyles = Array.from({ length: 9 }, (_, level) => {
    const block = body.match(
      new RegExp(`<a:lvl${level + 1}pPr[\\s\\S]*?</a:lvl${level + 1}pPr>`),
    )?.[0];
    return block ? parseLevel(block) : slideMasterTextStyleSchema.parse({});
  });
  const titleBlock = xml.match(
    /<p:titleStyle>[\s\S]*?(<a:lvl1pPr[\s\S]*?<\/a:lvl1pPr>)[\s\S]*?<\/p:titleStyle>/,
  )?.[1];
  const titleStyle = titleBlock
    ? parseLevel(titleBlock)
    : slideMasterTextStyleSchema.parse({ listType: 'none', bold: true });
  return { titleStyle, bodyStyles };
}
