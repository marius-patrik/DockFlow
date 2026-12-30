import { type MultilevelDef, NUMFMT } from './lists';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

export function abstractNumXml(
  def: MultilevelDef,
  abstractId = 0,
  overrides: Record<number, number> = {},
): string {
  const levels = def.levels
    .map(
      (l, i) =>
        `<w:lvl w:ilvl="${i}"><w:start w:val="1"/><w:numFmt w:val="${NUMFMT[l.style]}"/>` +
        (l.restartAfter !== null ? `<w:lvlRestart w:val="${l.restartAfter + 1}"/>` : '') +
        `<w:lvlText w:val="${esc(l.style === 'bullet' ? l.bullet : l.format)}"/>` +
        `<w:lvlJc w:val="left"/><w:pPr><w:ind w:left="${Math.round(l.indentCm * 567)}" w:hanging="${Math.round(l.hangingCm * 567)}"/></w:pPr>` +
        `<w:rPr><w:rFonts w:ascii="${esc(l.bulletFont)}"/><w:color w:val="${l.bulletColour.slice(1)}"/><w:sz w:val="${Math.round(l.bulletSizePt * 2)}"/></w:rPr></w:lvl>`,
    )
    .join('');
  const ov = Object.entries(overrides)
    .map(
      ([lvlIdx, start]) =>
        `<w:lvlOverride w:ilvl="${lvlIdx}"><w:startOverride w:val="${start}"/></w:lvlOverride>`,
    )
    .join('');
  return (
    `<w:abstractNum w:abstractNumId="${abstractId}"><w:name w:val="${esc(def.name)}"/>${levels}</w:abstractNum>` +
    `<w:num w:numId="${abstractId + 1}"><w:abstractNumId w:val="${abstractId}"/>${ov}</w:num>`
  );
}
