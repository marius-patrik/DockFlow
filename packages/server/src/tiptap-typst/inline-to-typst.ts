import { contentControlTypst } from '@dockflow/client/lib/document/content-control-typst';
import { formatCitation } from '@dockflow/client/lib/document/format-citation';
import { normalizeCharacterFormat } from '@dockflow/client/lib/document/normalize-character-format';
import { normalizeSource } from '@dockflow/client/lib/document/normalize-source';
import { openTypeFeatures } from '@dockflow/client/lib/document/open-type-features';
import { normalizeStyleId, typstStyleFunction } from '@dockflow/client/lib/document/styles';
import { equationTypst, normalizeEquation } from '@dockflow/client/lib/document/symbols';
import { typstUnderlineDash } from '@dockflow/client/lib/document/typst-underline-dash';
import type { TiptapNode } from '@dockflow/client/lib/document-types';
import { omitUndefined } from '@dockflow/client/lib/omit-undefined';
import type { TiptapNode } from '@dockflow/lib/document-types';
import { getActiveCatalogue } from './active-catalogue';
import { escapeTypst } from './escape-typst';
import { escapeTypstString } from './escape-typst-string';

export function inlineToTypst(node: TiptapNode, unsupported: Set<string>): string {
  if (node.type === 'hardBreak') return ' \\\n';
  if (node.type === 'bookmark') {
    const name = String(node.attrs?.name ?? '');
    // Bookmark anchor: metadata element carrying the label.
    return /^[\p{L}_][\p{L}\p{N}_]*$/u.test(name) ? `#metadata(none) <${name}>` : '';
  }
  if (node.type === 'equation') {
    const equation = normalizeEquation(node.attrs);
    if (!equation.source) return '';
    // Metadata marker carries the linear source for exact round-trip;
    // the math span renders in the PDF (display = block spacing).
    const marker = encodeURIComponent(JSON.stringify(equation));
    const math = equationTypst(equation.source);
    return equation.display
      ? `#metadata("dockflow-equation:${marker}") $ ${math} $`
      : `#metadata("dockflow-equation:${marker}") $${math}$`;
  }
  if (node.type === 'contentControl') {
    // Structured document tag: metadata marker carries the full
    // model, the box renders the value (never the placeholder).
    return contentControlTypst(node.attrs?.control);
  }
  if (node.type === 'footnoteReference') {
    const text = String(node.attrs?.text ?? '');
    const marker = encodeURIComponent(JSON.stringify(node.attrs ?? {}));
    // Endnotes render as footnotes in Typst (no endnote primitive);
    // the marker preserves kind for round-trip.
    return `#metadata("dockflow-note:${marker}");#footnote[${escapeTypst(text)}]`;
  }
  if (node.type === 'contentControl') {
    // Structured document tag: metadata marker carries the full
    // model, the box renders the value (never the placeholder).
    return contentControlTypst(node.attrs?.control);
  }
  if (node.type === 'citation') {
    const source = normalizeSource(node.attrs?.source);
    const style = (
      ['apa', 'mla', 'chicago', 'harvard', 'ieee', 'turabian'].includes(
        String(node.attrs?.style ?? ''),
      )
        ? String(node.attrs?.style)
        : 'apa'
    ) as never;
    const marker = encodeURIComponent(JSON.stringify(node.attrs ?? {}));
    const rendered = formatCitation(
      source,
      style,
      omitUndefined({
        pages: String(node.attrs?.pages ?? '') || undefined,
        prefix: String(node.attrs?.prefix ?? '') || undefined,
        suffix: String(node.attrs?.suffix ?? '') || undefined,
      }),
    );
    return `#metadata("dockflow-citation:${marker}");${escapeTypst(rendered)}`;
  }
  if (node.type === 'contentControl') {
    // Structured document tag: metadata marker carries the full
    // model, the box renders the value (never the placeholder).
    return contentControlTypst(node.attrs?.control);
  }
  if (node.type === 'tocEntryMark' || node.type === 'indexMark' || node.type === 'authorityMark') {
    const marker = encodeURIComponent(JSON.stringify(node.attrs ?? {}));
    return `#metadata("dockflow-${node.type}:${marker}");`;
  }
  if (node.type === 'contentControl') {
    // Structured document tag: metadata marker carries the full
    // model, the box renders the value (never the placeholder).
    return contentControlTypst(node.attrs?.control);
  }
  if (node.type === 'image') {
    const src = String(node.attrs?.src ?? '');
    const alt = String(node.attrs?.alt ?? '');
    if (!src) return '';
    // data: URLs cannot be referenced from a compiled .typ file.
    if (src.startsWith('data:')) {
      unsupported.add('image(data-url)');
      return alt ? escapeTypst(`[image: ${alt}]`) : '';
    }
    const format = node.attrs?.pictureFormat as { widthCm?: number | null } | null | undefined;
    const width =
      format && typeof format.widthCm === 'number' && format.widthCm > 0
        ? `, width: ${format.widthCm}cm`
        : '';
    return `#image("${escapeTypstString(src)}"${width}${alt ? `, alt: "${escapeTypstString(alt)}"` : ''})`;
  }
  if (node.type !== 'text') {
    unsupported.add(node.type);
    return (node.content ?? []).map((child) => inlineToTypst(child, unsupported)).join('');
  }
  // Keep edge whitespace outside mark wrappers: `*bold* ` not `*bold *`.
  const raw = node.text ?? '';
  const leading = /^\s*/.exec(raw)?.[0] ?? '';
  const trailing = /\s*$/.exec(raw)?.[0] ?? '';
  const core = raw.slice(leading.length, raw.length - trailing.length || undefined);
  // Tab characters become horizontal spacing (custom tab stops ride
  // the paragraph marker; Typst has no tab-stop layout).
  let out = escapeTypst(core).replace(/\t/g, '#h(1.27cm)');
  const marks = node.marks ?? [];
  const has = (type: string) => marks.some((mark) => mark.type === type);
  // Code first: no other markup applies inside raw text.
  if (has('code')) return `\`${(node.text ?? '').replace(/`/g, '\\`')}\``;
  if (has('bold')) out = `*${out}*`;
  if (has('italic')) out = `_${out}_`;
  const character = normalizeCharacterFormat(
    marks.find((mark) => mark.type === 'characterFormat')?.attrs,
  );
  if (character.underlineStyle) {
    const dash = typstUnderlineDash(character.underlineStyle);
    const strokeParts: string[] = [];
    if (character.underlineColor) strokeParts.push(`paint: rgb("${character.underlineColor}")`);
    if (dash) strokeParts.push(`dash: "${dash}"`);
    const stroke = strokeParts.length ? `(stroke: (${strokeParts.join(', ')}))` : '';
    if (character.underlineStyle === 'double') {
      out = `#underline(offset: 2.5pt)[#underline${stroke}[${out}]]`;
    } else if (character.underlineStyle === 'wavy') {
      // No wave stroke in Typst: densely-dotted renders, marker round-trips.
      out = `#underline${stroke}[/* underline-style: wavy */${out}]`;
    } else {
      out = `#underline${stroke}[${out}]`;
    }
  } else if (has('underline')) {
    out = `#underline[${out}]`;
  }
  if (has('strike')) out = `#strike[${out}]`;
  if (has('doubleStrike')) out = `#strike[#strike[${out}]]`;
  const highlight = marks.find((mark) => mark.type === 'highlight');
  if (highlight) {
    const colour = String(highlight.attrs?.color ?? '');
    out = /^#[0-9a-f]{6}$/i.test(colour)
      ? `#highlight(fill: rgb("${colour}"))[${out}]`
      : `#highlight[${out}]`;
  }
  if (has('subscript')) out = `#sub[${out}]`;
  if (has('superscript')) out = `#super[${out}]`;
  if (has('allCaps')) out = `#upper[${out}]`;
  if (has('smallCaps')) out = `#smallcaps[${out}]`;
  if (has('hiddenText')) out = `#hide[${out}]`;
  const textArgs: string[] = [];
  if (character.fontFamily) textArgs.push(`font: "${escapeTypstString(character.fontFamily)}"`);
  if (character.fontSizePt) textArgs.push(`size: ${character.fontSizePt}pt`);
  if (character.spacingPt) textArgs.push(`tracking: ${character.spacingPt}pt`);
  if (character.kerningPt) textArgs.push('kerning: true');
  const features = openTypeFeatures(character);
  if (features.length) {
    textArgs.push(`features: (${features.map(([tag, value]) => `"${tag}": ${value}`).join(', ')})`);
  }
  if (character.language) {
    const [lang, region] = character.language.split('-');
    textArgs.push(`lang: "${lang}"`);
    if (region && region.length === 2) textArgs.push(`region: "${region}"`);
  }
  const textColour = marks.find((mark) => mark.type === 'textColour');
  if (textColour) {
    const colour = String(textColour.attrs?.color ?? '');
    if (/^#[0-9a-f]{6}$/i.test(colour)) textArgs.push(`fill: rgb("${colour}")`);
  }
  if (textArgs.length) out = `#text(${textArgs.join(', ')})[${out}]`;
  // Character shading/border: inline box around the run.
  if (character.shadingColor || character.borderColor) {
    const boxArgs: string[] = [];
    if (character.shadingColor) boxArgs.push(`fill: rgb("${character.shadingColor}")`);
    if (character.borderColor) {
      boxArgs.push(`stroke: (paint: rgb("${character.borderColor}"), thickness: 0.5pt)`);
    }
    boxArgs.push('inset: (x: 2pt)', 'outset: (y: 2pt)');
    out = `#box(${boxArgs.join(', ')})[${out}]`;
  }
  if (character.scalePercent) {
    out = `#scale(x: ${character.scalePercent}%, reflow: true)[${out}]`;
  }
  if (character.positionPt) {
    // Raised text moves up: Typst dy grows downward.
    out = `#move(dy: ${-character.positionPt}pt)[${out}]`;
  }
  if (character.textEffect) {
    // Typst has no text shadow/glow/reflection/outline: the marker
    // round-trips the effect; PDF rendering omits it.
    out = `#box[/* text-effect: ${character.textEffect} ${character.effectColor ?? '#808080'} */${out}]`;
  }
  if (character.fitTextWidthCm) {
    // Fixed-width box + justified paragraph stretches the run to the
    // Fit Text width; the width arg round-trips.
    out = `#box(width: ${character.fitTextWidthCm}cm)[#par(justify: true)[${out}]]`;
  }
  if (character.enclose) {
    // Circle/box are native box stroke+radius; triangle/diamond have
    // no Typst symbol form and render as the box, marker round-trips.
    const radius = character.enclose === 'circle' ? '50%' : '1pt';
    const inset = character.encloseStyle === 'enlarge' ? '(x: 6pt, y: 3pt)' : '(x: 4pt, y: 2pt)';
    out =
      `#box(stroke: 0.75pt, radius: ${radius}, inset: ${inset})` +
      `[/* enclose: ${character.enclose} ${character.encloseStyle ?? 'shrink'} */${out}]`;
  }
  if (character.eastAsianLayout) {
    // Typst has no vertical-text / combine-characters layout: the
    // marker round-trips the mode; PDF renders the run normally.
    out = `#box[/* east-asian: ${character.eastAsianLayout} */${out}]`;
  }
  if (character.rubyText) {
    // No ruby primitive in Typst: a two-row stack renders the guide
    // above the base; the marker carries alignment + guide text
    // (URI-encoded) for exact round-trip.
    const align = character.rubyAlign ?? 'center';
    const typstAlign = align === 'distributed' ? 'center' : align;
    out =
      `#box[/* ruby: ${align} ${encodeURIComponent(character.rubyText)} */` +
      `#stack(dir: ttb, spacing: 0pt, align(${typstAlign})` +
      `[#text(size: 0.55em)[${escapeTypst(character.rubyText)}]], [${out}])]`;
  }
  const characterStyleId = normalizeStyleId(
    marks.find((mark) => mark.type === 'characterStyle')?.attrs?.styleId,
    'character',
    getActiveCatalogue(),
  );
  if (characterStyleId) out = `#${typstStyleFunction(characterStyleId)}[${out}]`;
  const link = marks.find((mark) => mark.type === 'link');
  if (link) {
    const href = String(link.attrs?.href ?? '');
    const title = typeof link.attrs?.title === 'string' ? link.attrs.title : '';
    const marker = title ? `/* link-title: ${encodeURIComponent(title)} */` : '';
    if (href.startsWith('#') && /^[\p{L}_][\p{L}\p{N}_-]*$/u.test(href.slice(1))) {
      // Place in this document: link to the heading/bookmark label.
      out = `#link(<${href.slice(1)}>)[${marker}${out}]`;
    } else if (href) {
      out = `#link("${escapeTypstString(href)}")[${marker}${out}]`;
    }
  }
  out = `${leading.replace(/\t/g, '#h(1.27cm)')}${out}${trailing.replace(/\t/g, '#h(1.27cm)')}`;
  for (const mark of marks) {
    if (
      ![
        'bold',
        'italic',
        'underline',
        'strike',
        'doubleStrike',
        'code',
        'link',
        'highlight',
        'subscript',
        'superscript',
        'textColour',
        'allCaps',
        'smallCaps',
        'hiddenText',
        'characterFormat',
        'characterStyle',
      ].includes(mark.type)
    ) {
      unsupported.add(`mark:${mark.type}`);
    }
  }
  return out;
}
