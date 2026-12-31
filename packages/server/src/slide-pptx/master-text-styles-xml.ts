import type {
  SlideMaster,
  SlideMasterTextStyle,
} from '@dockflow/plugin-slide/functions/slide-model';
import { EMU_PER_INCH } from './emu-per-inch';
import { escapeXml } from './escape-xml';
import { hexColor } from './hex-color';
import { isSolidColor } from './is-solid-color';

/** Model numbering style -> DrawingML `buAutoNum` type (§12 master levels). */
export const MASTER_NUMBER_TYPE: Record<SlideMasterTextStyle['numberStyle'], string> = {
  decimalPeriod: 'arabicPeriod',
  decimalParen: 'arabicParenR',
  decimalParenBoth: 'arabicParenBoth',
  lowerAlphaPeriod: 'alphaLcPeriod',
  upperAlphaPeriod: 'alphaUcPeriod',
  lowerRomanPeriod: 'romanLcPeriod',
  upperRomanPeriod: 'romanUcPeriod',
  lowerAlphaParen: 'alphaLcParenR',
  upperAlphaParen: 'alphaUcParenR',
  lowerRomanParen: 'romanLcParenR',
  upperRomanParen: 'romanUcParenR',
};

/** One `a:lvlNpPr` for a master title/body level (0-based level index). */
function levelXml(style: SlideMasterTextStyle, level: number, title: boolean): string {
  const indentEmu = Math.round(style.bulletIndentIn * EMU_PER_INCH);
  const marL = Math.round((level * 0.5 + style.bulletIndentIn) * EMU_PER_INCH);
  const list =
    style.listType === 'none'
      ? '<a:buNone/>'
      : style.listType === 'number'
        ? `<a:buAutoNum type="${MASTER_NUMBER_TYPE[style.numberStyle]}"${style.numberStart !== 1 ? ` startAt="${style.numberStart}"` : ''}/>`
        : `<a:buChar char="${escapeXml(style.bulletChar || '•')}"/>`;
  const bulletExtras =
    (style.listType !== 'none' && style.bulletColor
      ? `<a:buClr><a:srgbClr val="${hexColor(style.bulletColor)}"/></a:buClr>`
      : '') +
    (style.listType !== 'none' && style.bulletSizePct !== 100
      ? `<a:buSzPct val="${Math.round(style.bulletSizePct * 1000)}"/>`
      : '') +
    (style.listType === 'bullet'
      ? '<a:buFont typeface="Arial" pitchFamily="34" charset="0"/>'
      : '');
  const fill = isSolidColor(style.color)
    ? `<a:solidFill><a:srgbClr val="${hexColor(style.color)}"/></a:solidFill>`
    : '';
  const font = style.fontFamily
    ? `<a:latin typeface="${escapeXml(style.fontFamily)}"/><a:ea typeface="${escapeXml(style.fontFamily)}"/><a:cs typeface="${escapeXml(style.fontFamily)}"/>`
    : '';
  return (
    `<a:lvl${level + 1}pPr marL="${title ? 0 : marL}" indent="${title ? 0 : -indentEmu}" ` +
    `algn="${title ? 'ctr' : 'l'}" defTabSz="${EMU_PER_INCH}" rtl="0" eaLnBrk="1" ` +
    `latinLnBrk="0" hangingPunct="1">` +
    `<a:spcBef><a:spcPct val="${title ? 0 : 20000}"/></a:spcBef>` +
    bulletExtras +
    list +
    `<a:defRPr sz="${Math.round(style.fontSize * 100)}" kern="1200"` +
    `${style.bold ? ' b="1"' : ''}${style.italic ? ' i="1"' : ''}>${fill}${font}</a:defRPr>` +
    `</a:lvl${level + 1}pPr>`
  );
}

/**
 * Rewrite a slideMaster part's `<p:txStyles>` title/body styles from the
 * deck master (§12: bullet/numbering styles per level round-trip).
 * `otherStyle` and the rest of the part stay as generated. Levels beyond
 * the model's bodyStyles keep the generated defaults.
 */
export function applyMasterTextStyles(xml: string, master: SlideMaster): string {
  let next = xml.replace(
    /<p:titleStyle>[\s\S]*?<\/p:titleStyle>/,
    `<p:titleStyle>${levelXml(master.titleStyle, 0, true)}</p:titleStyle>`,
  );
  if (master.bodyStyles.length > 0) {
    next = next.replace(/<p:bodyStyle>[\s\S]*?<\/p:bodyStyle>/, (block) => {
      let out = block;
      for (const [level, style] of master.bodyStyles.slice(0, 9).entries()) {
        const lvl = new RegExp(`<a:lvl${level + 1}pPr[\\s\\S]*?</a:lvl${level + 1}pPr>`);
        out = lvl.test(out)
          ? out.replace(lvl, levelXml(style, level, false))
          : out.replace('</p:bodyStyle>', `${levelXml(style, level, false)}</p:bodyStyle>`);
      }
      return out;
    });
  }
  return next;
}
