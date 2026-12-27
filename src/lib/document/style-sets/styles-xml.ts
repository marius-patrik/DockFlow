import { type DocumentStyle, resolveDocumentStyle } from '../styles';
import type { StyleDocDefaults } from './style-set-types';

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Word styleId form: "Heading 1" -> "Heading1", user ids verbatim. */
export function wordStyleId(style: DocumentStyle): string {
  if (style.id.startsWith('user-')) return style.id;
  return style.name.replace(/[^A-Za-z0-9]/g, '');
}

function runProperties(style: DocumentStyle, catalogue: DocumentStyle[]): string {
  const resolved = resolveDocumentStyle(style.id, catalogue);
  if (!resolved) return '';
  const { character } = resolved;
  const parts: string[] = [];
  if (character.format.fontFamily) {
    const font = escapeXml(character.format.fontFamily);
    parts.push(`<w:rFonts w:ascii="${font}" w:hAnsi="${font}" w:cs="${font}"/>`);
  }
  if (character.bold) parts.push('<w:b/>');
  if (character.italic) parts.push('<w:i/>');
  if (character.allCaps) parts.push('<w:caps/>');
  if (character.smallCaps) parts.push('<w:smallCaps/>');
  if (character.color) parts.push(`<w:color w:val="${character.color.slice(1).toUpperCase()}"/>`);
  if (character.format.fontSizePt) {
    parts.push(`<w:sz w:val="${Math.round(character.format.fontSizePt * 2)}"/>`);
    parts.push(`<w:szCs w:val="${Math.round(character.format.fontSizePt * 2)}"/>`);
  }
  if (character.underline) parts.push('<w:u w:val="single"/>');
  return parts.length ? `<w:rPr>${parts.join('')}</w:rPr>` : '';
}

function paragraphProperties(style: DocumentStyle, catalogue: DocumentStyle[]): string {
  if (style.kind !== 'paragraph') return '';
  const resolved = resolveDocumentStyle(style.id, catalogue);
  if (!resolved) return '';
  const { paragraph } = resolved;
  const parts: string[] = [];
  if (paragraph.keepWithNext) parts.push('<w:keepNext/>');
  if (paragraph.keepLines) parts.push('<w:keepLines/>');
  if (paragraph.pageBreakBefore) parts.push('<w:pageBreakBefore/>');
  const spacing: string[] = [];
  if (paragraph.spaceBeforePt) spacing.push(`w:before="${Math.round(paragraph.spaceBeforePt * 20)}"`);
  if (paragraph.spaceAfterPt !== null && paragraph.spaceAfterPt !== undefined) {
    spacing.push(`w:after="${Math.round(paragraph.spaceAfterPt * 20)}"`);
  }
  if (paragraph.lineSpacingMultiple) {
    spacing.push(`w:line="${Math.round(paragraph.lineSpacingMultiple * 240)}" w:lineRule="auto"`);
  }
  if (spacing.length) parts.push(`<w:spacing ${spacing.join(' ')}/>`);
  const ind: string[] = [];
  if (paragraph.indentLeftCm) ind.push(`w:left="${Math.round(paragraph.indentLeftCm * 567)}"`);
  if (paragraph.indentRightCm) ind.push(`w:right="${Math.round(paragraph.indentRightCm * 567)}"`);
  if (paragraph.firstLineIndentCm) {
    ind.push(
      paragraph.firstLineIndentCm > 0
        ? `w:firstLine="${Math.round(paragraph.firstLineIndentCm * 567)}"`
        : `w:hanging="${Math.round(-paragraph.firstLineIndentCm * 567)}"`,
    );
  }
  if (ind.length) parts.push(`<w:ind ${ind.join(' ')}/>`);
  if (resolved.textAlign) {
    const jc = resolved.textAlign === 'justify' ? 'both' : resolved.textAlign;
    parts.push(`<w:jc w:val="${jc}"/>`);
  }
  if (paragraph.outlineLevel) {
    parts.push(`<w:outlineLvl w:val="${Math.min(9, paragraph.outlineLevel) - 1}"/>`);
  }
  return parts.length ? `<w:pPr>${parts.join('')}</w:pPr>` : '';
}

/**
 * Emit a WordprocessingML `word/styles.xml` part: docDefaults,
 * latentStyles exceptions for every latent style, and a definition
 * per style with basedOn/next/link/uiPriority/qFormat/semiHidden/
 * unhideWhenUsed. `parseStylesXml` reads it back.
 */
export function stylesXml(
  catalogue: DocumentStyle[],
  docDefaults?: StyleDocDefaults,
): string {
  const normal = catalogue.find((style) => style.id === 'normal');
  const defaults: StyleDocDefaults = docDefaults ?? {
    fontFamily: normal?.character.format?.fontFamily ?? null,
    fontSizePt: normal?.character.format?.fontSizePt ?? 11,
    lineSpacingMultiple: normal?.paragraph.lineSpacingMultiple ?? 1.08,
    spaceAfterPt: normal?.paragraph.spaceAfterPt ?? 8,
    color: normal?.character.color ?? null,
  };
  const byId = new Map(catalogue.map((style) => [style.id, style]));
  const ref = (id: string | null | undefined) => {
    const target = id ? byId.get(id) : undefined;
    return target ? escapeXml(wordStyleId(target)) : null;
  };
  const latent = catalogue.filter((style) => style.latent);
  const lines: string[] = [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">',
    '<w:docDefaults><w:rPrDefault><w:rPr>',
  ];
  if (defaults.fontFamily) {
    const font = escapeXml(defaults.fontFamily);
    lines.push(`<w:rFonts w:ascii="${font}" w:hAnsi="${font}" w:cs="${font}"/>`);
  }
  if (defaults.color) lines.push(`<w:color w:val="${defaults.color.slice(1).toUpperCase()}"/>`);
  if (defaults.fontSizePt) {
    lines.push(`<w:sz w:val="${Math.round(defaults.fontSizePt * 2)}"/>`);
  }
  lines.push('</w:rPr></w:rPrDefault><w:pPrDefault><w:pPr>');
  const spacing: string[] = [];
  if (defaults.spaceAfterPt !== null) {
    spacing.push(`w:after="${Math.round(defaults.spaceAfterPt * 20)}"`);
  }
  if (defaults.lineSpacingMultiple) {
    spacing.push(`w:line="${Math.round(defaults.lineSpacingMultiple * 240)}" w:lineRule="auto"`);
  }
  if (spacing.length) lines.push(`<w:spacing ${spacing.join(' ')}/>`);
  lines.push('</w:pPr></w:pPrDefault></w:docDefaults>');
  lines.push(
    `<w:latentStyles w:defLockedState="0" w:defUIPriority="99" w:defSemiHidden="0" w:defUnhideWhenUsed="0" w:defQFormat="0" w:count="${latent.length}">`,
  );
  for (const style of latent) {
    lines.push(
      `<w:lsdException w:name="${escapeXml(style.name)}" w:uiPriority="${style.priority}"` +
        `${style.quickStyle ? ' w:qFormat="1"' : ''} w:semiHidden="1"` +
        `${style.unhideWhenUsed ? ' w:unhideWhenUsed="1"' : ''}/>`,
    );
  }
  lines.push('</w:latentStyles>');
  for (const style of catalogue) {
    const basedOn = ref(style.basedOn);
    const next = ref(style.next);
    const link = ref(style.linkedId);
    lines.push(
      `<w:style w:type="${style.kind}" w:styleId="${escapeXml(wordStyleId(style))}"` +
        `${style.id === 'normal' ? ' w:default="1"' : ''}>` +
        `<w:name w:val="${escapeXml(style.name)}"/>` +
        (basedOn ? `<w:basedOn w:val="${basedOn}"/>` : '') +
        (next ? `<w:next w:val="${next}"/>` : '') +
        (link ? `<w:link w:val="${link}"/>` : '') +
        `<w:uiPriority w:val="${style.priority}"/>` +
        (style.quickStyle ? '<w:qFormat/>' : '') +
        (style.latent || style.hidden ? '<w:semiHidden/>' : '') +
        (style.unhideWhenUsed ? '<w:unhideWhenUsed/>' : '') +
        paragraphProperties(style, catalogue) +
        runProperties(style, catalogue) +
        '</w:style>',
    );
  }
  lines.push('</w:styles>');
  return `${lines.join('\n')}\n`;
}
