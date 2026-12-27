import {
  characterFormatFromOpenTypeFeatures,
  normalizeCharacterFormat,
  openTypeFeatures,
  typstUnderlineDash,
  underlineStyleFromTypstDash,
} from '../lib/document/character-format';
import { coverTemplate } from '../lib/document/insert-pages';
import {
  listFormatFromTypstSet,
  normalizeListFormat,
  typstListSetRule,
} from '../lib/document/list-format';
import {
  borderSides,
  INDENT_STEP_CM,
  lineSpacingFromTypstLeading,
  normalizeParagraphFormat,
  tabStopsFromMarker,
  tabStopsToMarker,
  typstLeading,
} from '../lib/document/paragraph-format';
import {
  DOCUMENT_STYLES,
  type DocumentStyle,
  normalizeCustomStyles,
  normalizeStyleId,
  styleCatalogue,
  stylesInUse,
  typstStyleDefinitions,
  typstStyleFunction,
} from '../lib/document/styles';
import { DEFAULT_PAGE_SETUP, type PageSetup, type TiptapNode } from '../lib/document-types';

/**
 * WYSIWYG (Tiptap JSON) <-> Typst conversion, written for the node/mark
 * set the Document editor produces. No tiptap imports: operates on the
 * plain JSON document; runs on the server behind the
 * `document.typst.*` tRPC procedures (docs/plans/server-processing-phase-1.md).
 *
 * Supported nodes: doc, paragraph, heading (1-6), blockquote, bulletList,
 * orderedList, taskList/taskItem, listItem, codeBlock, horizontalRule,
 * hardBreak, image, table/tableRow/tableHeader/tableCell, text.
 * Supported marks: bold, italic, underline, strike, doubleStrike, code,
 * link, highlight, subscript, superscript, textColour, allCaps,
 * smallCaps, hiddenText, characterFormat (font family/size, underline
 * style/colour, advanced, OpenType features, run language, enclose
 * characters, phonetic guide, fit text), paragraph styles (`styleId`
 * attr) and character styles (`characterStyle` mark), which serialise
 * as named `#dockflow-style-<id>` functions defined once per document.
 * Text alignment (paragraph/heading `textAlign` attr) maps to
 * `#align(center|right)[…]` / `#par(justify: true)[…]`. Cover page
 * blocks (`coverField`/`coverTemplate` attrs, Insert > Pages) ride a
 * `// dockflow-cover: <template>/<field>` marker comment per block;
 * cover spacers serialise as `#v(…)`, the accent rule as a coloured
 * `#line`, and an empty page-break-before paragraph (blank page /
 * page break) as `#pagebreak()`.
 *
 * Unsupported nodes/marks are dropped with their text kept where possible
 * (see `unsupported` in the result). The reverse parser understands the
 * subset this serializer emits plus common hand-written Typst (headings,
 * emphasis, lists, links, tables, images, quotes, raw blocks); anything
 * else degrades to a plain paragraph of the raw line — full Typst is a
 * programming language and is NOT parsed. For arbitrary documents the
 * server pandoc typst reader/writer is the fallback path.
 */

export type { TiptapNode };

/**
 * Catalogue for the current synchronous serialize/parse pass
 * (built-ins + the document's custom styles). Both entry points are
 * synchronous with no awaits inside, so a module slot is safe and
 * avoids threading the catalogue through every recursive helper.
 */
let activeCatalogue: DocumentStyle[] = DOCUMENT_STYLES;

// ---------------------------------------------------------------------------
// Escaping
// ---------------------------------------------------------------------------

/** Escape Typst markup specials in plain text. */
export function escapeTypst(text: string): string {
  return text.replace(/([\\#*_`$<>[\]@~])/g, '\\$1');
}

function escapeTypstString(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

function unescapeTypst(text: string): string {
  return text.replace(/\\([\\#*_`$<>[\]@~"'])/g, '$1');
}

// ---------------------------------------------------------------------------
// Tiptap JSON -> Typst
// ---------------------------------------------------------------------------

function inlineToTypst(node: TiptapNode, unsupported: Set<string>): string {
  if (node.type === 'hardBreak') return ' \\\n';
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
    activeCatalogue,
  );
  if (characterStyleId) out = `#${typstStyleFunction(characterStyleId)}[${out}]`;
  const link = marks.find((mark) => mark.type === 'link');
  if (link) {
    const href = String(link.attrs?.href ?? '');
    if (href) out = `#link("${escapeTypstString(href)}")[${out}]`;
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

function inlinesToTypst(node: TiptapNode, unsupported: Set<string>): string {
  return (node.content ?? []).map((child) => inlineToTypst(child, unsupported)).join('');
}

function aligned(node: TiptapNode, body: string): string {
  const align = node.attrs?.textAlign;
  if (align === 'center' || align === 'right') return `#align(${align})[${body}]`;
  // Typst alignment has no justify value; justification is a par option.
  if (align === 'justify') return `#par(justify: true)[${body}]`;
  return body;
}

/** Wrap a block body in its paragraph format (line spacing, space
 * before/after, indents, keep/widow/page-break controls) as Typst
 * par/block calls; inverse is unwrapParagraphFormat below. Fields
 * Typst cannot express (widow control, outline level, suppress line
 * numbers, dialog left indent vs indent steps) ride a marker comment
 * in the block args, like double border style. */
function paragraphFormatted(node: TiptapNode, body: string): string {
  const format = normalizeParagraphFormat(node.attrs);
  let out =
    format.distributedAlign && node.attrs?.textAlign === 'justify' ? body : aligned(node, body);
  if (format.distributedAlign) {
    // Typst justifies every line except the last; distributed also
    // stretches the last line, which rides the marker.
    out = `#par(justify: true)[/* distributed-align */${out}]`;
  }
  if (format.dontHyphenate) out = `#text(hyphenate: false)[${out}]`;
  if (format.textDirection) out = `#text(dir: ${format.textDirection})[${out}]`;
  const parArgs: string[] = [];
  const leading = typstLeading(format);
  if (leading) parArgs.push(`leading: ${leading}`);
  if (format.firstLineIndentCm) {
    parArgs.push(`first-line-indent: ${format.firstLineIndentCm.toFixed(2)}cm`);
  }
  if (parArgs.length) out = `#par(${parArgs.join(', ')})[${out}]`;
  const blockArgs: string[] = [];
  const blockMarkers: string[] = [];
  if (format.spaceBeforePt) blockArgs.push(`above: ${format.spaceBeforePt}pt`);
  if (format.spaceAfterPt) blockArgs.push(`below: ${format.spaceAfterPt}pt`);
  if (format.shadingColor) blockArgs.push(`fill: rgb("${format.shadingColor}")`);
  const sides = borderSides(format.borderPreset);
  if (sides.length) {
    const dash =
      format.borderStyle && format.borderStyle !== 'solid'
        ? `, dash: "${format.borderStyle === 'double' ? 'solid' : format.borderStyle}"`
        : '';
    const stroke = `(paint: rgb("${format.borderColor ?? '#000000'}"), thickness: ${format.borderWidthPt ?? 0.5}pt${dash})`;
    blockArgs.push(
      sides.length === 4
        ? `stroke: ${stroke}`
        : `stroke: (${sides.map((side) => `${side}: ${stroke}`).join(', ')})`,
    );
    if (format.borderStyle === 'double') blockMarkers.push('border-style: double');
  }
  if (format.keepWithNext) blockArgs.push('sticky: true');
  if (format.keepLines) blockArgs.push('breakable: false');
  const insetParts: string[] = [];
  const insetLeftCm = (format.indentLevel ?? 0) * INDENT_STEP_CM + (format.indentLeftCm ?? 0);
  if (insetLeftCm) insetParts.push(`left: ${insetLeftCm.toFixed(2)}cm`);
  if (format.indentRightCm) insetParts.push(`right: ${format.indentRightCm.toFixed(2)}cm`);
  if (format.shadingColor || sides.length) insetParts.push('rest: 6pt');
  if (insetParts.length) blockArgs.push(`inset: (${insetParts.join(', ')})`);
  const marker: string[] = [];
  if (format.indentLeftCm) marker.push(`indent-left=${format.indentLeftCm.toFixed(2)}`);
  if (format.widowControl !== null) marker.push(`widow=${format.widowControl}`);
  if (format.outlineLevel) marker.push(`outline=${format.outlineLevel}`);
  if (format.suppressLineNumbers) marker.push('suppress-line-numbers=true');
  if (format.lineBreakRules) marker.push(`line-break=${format.lineBreakRules}`);
  if (format.hangingPunctuation) marker.push('hanging-punctuation=true');
  if (format.allowLatinWrap) marker.push('latin-wrap=true');
  if (format.tabStops?.length) marker.push(`tab-stops=${tabStopsToMarker(format.tabStops)}`);
  if (marker.length) blockMarkers.push(`paragraph: ${marker.join('; ')}`);
  if (blockArgs.length || blockMarkers.length) {
    const markers = blockMarkers.map((entry) => ` /* ${entry} */`).join('');
    out = `#block(${blockArgs.join(', ')}${markers})[${out}]`;
  }
  if (format.pageBreakBefore) out = `#pagebreak()\n${out}`;
  return out;
}

function listToTypst(node: TiptapNode, unsupported: Set<string>, depth: number): string {
  const ordered = node.type === 'orderedList';
  const task = node.type === 'taskList';
  const indent = '  '.repeat(depth);
  const lines: string[] = [];
  for (const item of node.content ?? []) {
    const marker = ordered ? '+' : '-';
    const checked = item.attrs?.checked === true;
    const prefix = task ? `${indent}${marker} [${checked ? 'x' : ' '}] ` : `${indent}${marker} `;
    const blocks = item.content ?? [];
    let first = true;
    for (const block of blocks) {
      if (
        block.type === 'bulletList' ||
        block.type === 'orderedList' ||
        block.type === 'taskList'
      ) {
        lines.push(listToTypst(block, unsupported, depth + 1));
      } else if (block.type === 'paragraph') {
        const text = inlinesToTypst(block, unsupported);
        lines.push(first ? `${prefix}${text}` : `${indent}  ${text}`);
        first = false;
      } else {
        const text = blockToTypst(block, unsupported, depth + 1);
        lines.push(first ? `${prefix}${text}` : `${indent}  ${text}`);
        first = false;
      }
    }
    if (first) lines.push(prefix.trimEnd());
  }
  const body = lines.join('\n');
  // Styled top-level lists scope a #set rule in a block so the marker /
  // numbering format / start value survives; nested lists inherit it
  // (legal multilevel numbering needs the nested `+` items inside).
  if (depth === 0 && !task) {
    const rule = typstListSetRule(normalizeListFormat(node.attrs), ordered);
    if (rule) return `#block[\n${rule}\n${body}\n]`;
  }
  return body;
}

function tableToTypst(node: TiptapNode, unsupported: Set<string>): string {
  const rows = node.content ?? [];
  const columns = Math.max(1, ...rows.map((row) => (row.content ?? []).length));
  const cells: string[] = [];
  for (const row of rows) {
    for (const cell of row.content ?? []) {
      const body = (cell.content ?? [])
        .map((block) =>
          block.type === 'paragraph'
            ? inlinesToTypst(block, unsupported)
            : blockToTypst(block, unsupported, 0),
        )
        .join(' ');
      cells.push(cell.type === 'tableHeader' ? `[*${body}*]` : `[${body}]`);
    }
  }
  return `#table(columns: ${columns}, ${cells.join(', ')})`;
}

function coverMarker(node: TiptapNode): string | null {
  const field = node.attrs?.coverField;
  if (typeof field !== 'string') return null;
  const template = coverTemplate(node.attrs?.coverTemplate).id;
  return `// dockflow-cover: ${template}/${field}`;
}

function blockToTypst(node: TiptapNode, unsupported: Set<string>, depth: number): string {
  switch (node.type) {
    case 'paragraph': {
      const body = inlinesToTypst(node, unsupported);
      const marker = coverMarker(node);
      if (!body) {
        const format = normalizeParagraphFormat(node.attrs);
        if (node.attrs?.coverField === 'spacer' && marker) {
          const pageBreak = format.pageBreakBefore ? '#pagebreak()\n' : '';
          return `${pageBreak}${marker}\n#v(${format.spaceBeforePt ?? 0}pt)`;
        }
        if (node.attrs?.coverField === 'rule' && marker) {
          const colour = format.borderColor ?? coverTemplate(node.attrs?.coverTemplate).accent;
          const width = format.borderWidthPt ?? 2.25;
          return `${marker}\n#line(length: 100%, stroke: ${width}pt + rgb("${colour}"))`;
        }
        // Blank page / page break: an empty page-break-before
        // paragraph is one Typst page break.
        if (format.pageBreakBefore) return '#pagebreak()';
        return '';
      }
      const styleId = normalizeStyleId(node.attrs?.styleId, 'paragraph', activeCatalogue);
      const styled =
        styleId && styleId !== 'normal' && !styleId.startsWith('heading-')
          ? `#${typstStyleFunction(styleId)}[${body}]`
          : body;
      const formatted = paragraphFormatted(node, styled);
      return marker ? `${marker}\n${formatted}` : formatted;
    }
    case 'heading': {
      const level = Math.min(6, Math.max(1, Number(node.attrs?.level ?? 1)));
      const formatted = paragraphFormatted(
        node,
        `${'='.repeat(level)} ${inlinesToTypst(node, unsupported)}`,
      );
      const marker = coverMarker(node);
      return marker ? `${marker}\n${formatted}` : formatted;
    }
    case 'blockquote': {
      const body = (node.content ?? [])
        .map((child) => blockToTypst(child, unsupported, depth))
        .filter(Boolean)
        .join('\n\n');
      return `#quote(block: true)[${body}]`;
    }
    case 'bulletList':
    case 'orderedList':
    case 'taskList':
      return listToTypst(node, unsupported, depth);
    case 'codeBlock': {
      const language = String(node.attrs?.language ?? '');
      const code = (node.content ?? []).map((child) => child.text ?? '').join('');
      return `\`\`\`${language}\n${code}\n\`\`\``;
    }
    case 'horizontalRule':
      return '#line(length: 100%)';
    case 'image':
      return inlineToTypst(node, unsupported);
    case 'table':
      return tableToTypst(node, unsupported);
    default:
      unsupported.add(node.type);
      return (node.content ?? [])
        .map((child) => blockToTypst(child, unsupported, depth))
        .filter(Boolean)
        .join('\n\n');
  }
}

export interface TypstSerializeResult {
  source: string;
  unsupported: string[];
}

export function tiptapToTypst(
  doc: unknown,
  customStyles: DocumentStyle[] = [],
): TypstSerializeResult {
  const custom = normalizeCustomStyles(customStyles);
  activeCatalogue = styleCatalogue(custom);
  try {
    const unsupported = new Set<string>();
    const root = doc as TiptapNode | null;
    const blocks = (root?.content ?? [])
      .map((node) => blockToTypst(node, unsupported, 0))
      .filter((block) => block.trim().length > 0);
    // Heading styles render as Typst headings, so they need no function.
    const definitions = typstStyleDefinitions(
      [...stylesInUse(doc, activeCatalogue)].filter((id) => !id.startsWith('heading-')),
      activeCatalogue,
    );
    // Custom definitions ride a marker comment so parse can restore
    // them exactly (the #let functions carry the rendering).
    const marker = custom.length ? [`// dockflow-styles: ${JSON.stringify(custom)}`] : [];
    const source = [...marker, ...definitions, ...blocks].join('\n\n');
    return { source: `${source}\n`, unsupported: [...unsupported] };
  } finally {
    activeCatalogue = DOCUMENT_STYLES;
  }
}

// ---------------------------------------------------------------------------
// Page setup preamble (headers/footers/fonts via Typst template settings)
// ---------------------------------------------------------------------------

export function typstPreamble(setup: PageSetup = DEFAULT_PAGE_SETUP): string {
  const header = setup.header.trim()
    ? `header: align(center)[${escapeTypst(setup.header.trim())}],`
    : '';
  // Custom footer replaces the numbering display, so fold the counter
  // into it (needs `context`); otherwise plain numbering suffices.
  const numbering = setup.pageNumbers && !setup.footer.trim() ? 'numbering: "1",' : '';
  const footer = setup.footer.trim()
    ? `footer: context align(center)[${escapeTypst(setup.footer.trim())}${
        setup.pageNumbers ? ' · #counter(page).display()' : ''
      }],`
    : '';
  return [
    `#set page(paper: "${setup.paper}", margin: ${setup.marginCm}cm, ${numbering} ${header} ${footer})`,
    `#set text(font: "${escapeTypstString(setup.fontFamily)}", size: ${setup.fontSizePt}pt)`,
    '#set par(justify: true)',
    '',
  ].join('\n');
}

/** Full compilable source: preamble + body (body may already carry one). */
export function withTypstPreamble(body: string, setup: PageSetup): string {
  if (/^\s*#set page\(/m.test(body)) return body;
  return `${typstPreamble(setup)}\n${body}`;
}

// ---------------------------------------------------------------------------
// Typst -> Tiptap JSON (subset parser; see header comment)
// ---------------------------------------------------------------------------

function textNode(text: string, marks?: TiptapNode['marks']): TiptapNode {
  return marks?.length ? { type: 'text', text, marks } : { type: 'text', text };
}

/** Parse inline Typst markup into text nodes with marks. */
export function parseTypstInlines(input: string): TiptapNode[] {
  const out: TiptapNode[] = [];
  let rest = input;
  const push = (text: string, marks?: TiptapNode['marks']) => {
    const clean = unescapeTypst(text);
    if (clean) out.push(textNode(clean, marks));
  };
  while (rest.length > 0) {
    const patterns: Array<{
      re: RegExp;
      handle: (m: RegExpExecArray) => void;
    }> = [
      {
        // Tab character spacing emitted by the serializer.
        re: /^#h\(1\.27cm\)/,
        handle: () => out.push(textNode('\t')),
      },
      {
        re: /^#link\("((?:[^"\\]|\\.)*)"\)\[([^\]]*)\]/,
        handle: (m) =>
          out.push(
            ...parseTypstInlines(m[2]).map((node) => ({
              ...node,
              marks: [...(node.marks ?? []), { type: 'link', attrs: { href: m[1] } }],
            })),
          ),
      },
      {
        // Character style call emitted by the serializer.
        re: /^#dockflow-style-([a-z0-9-]+)\[((?:[^[\]]|\[(?:[^[\]]|\[[^\]]*\])*\])*)\]/,
        handle: (m) => {
          const styleId = normalizeStyleId(m[1], 'character', activeCatalogue);
          out.push(
            ...parseTypstInlines(m[2]).map((node) =>
              styleId
                ? {
                    ...node,
                    marks: [...(node.marks ?? []), { type: 'characterStyle', attrs: { styleId } }],
                  }
                : node,
            ),
          );
        },
      },
      {
        re: /^#strike\[#strike\[([^\]]*)\]\]/,
        handle: (m) =>
          out.push(
            ...parseTypstInlines(m[1]).map((node) => ({
              ...node,
              marks: [...(node.marks ?? []), { type: 'doubleStrike' }],
            })),
          ),
      },
      {
        re: /^#(underline|strike|highlight|sub|super|upper|smallcaps|hide)\[([^\]]*)\]/,
        handle: (m) => {
          const type =
            m[1] === 'sub'
              ? 'subscript'
              : m[1] === 'super'
                ? 'superscript'
                : m[1] === 'upper'
                  ? 'allCaps'
                  : m[1] === 'smallcaps'
                    ? 'smallCaps'
                    : m[1] === 'hide'
                      ? 'hiddenText'
                      : m[1];
          out.push(
            ...parseTypstInlines(m[2]).map((node) => ({
              ...node,
              marks: [...(node.marks ?? []), { type }],
            })),
          );
        },
      },
      {
        // Styled underline emitted by the serializer (double = nested
        // offset underline; wavy = marker comment inside).
        re: /^#underline\(offset: [0-9.]+pt\)\[#underline(?:\(stroke: \(((?:[^()]|\([^)]*\))*)\)\))?\[([^\]]*)\]\]/,
        handle: (m) => {
          const colour = /paint: rgb\("(#[0-9a-fA-F]{6})"\)/.exec(m[1] ?? '')?.[1];
          out.push(
            ...parseTypstInlines(m[2]).map((node) => ({
              ...node,
              marks: [
                ...(node.marks ?? []),
                { type: 'underline' },
                {
                  type: 'characterFormat',
                  attrs: {
                    fontFamily: null,
                    fontSizePt: null,
                    underlineStyle: 'double',
                    underlineColor: colour?.toLowerCase() ?? null,
                  },
                },
              ],
            })),
          );
        },
      },
      {
        re: /^#underline\(stroke: \(((?:[^()]|\([^)]*\))*)\)\)\[(?:\/\* underline-style: wavy \*\/)?((?:[^[\]]|\[[^\]]*\])*)\]/,
        handle: (m) => {
          const colour = /paint: rgb\("(#[0-9a-fA-F]{6})"\)/.exec(m[1])?.[1];
          const dash = /dash: "([a-z-]+)"/.exec(m[1])?.[1] ?? null;
          const wavy = m[0].includes('underline-style: wavy');
          out.push(
            ...parseTypstInlines(m[2]).map((node) => ({
              ...node,
              marks: [
                ...(node.marks ?? []),
                { type: 'underline' },
                {
                  type: 'characterFormat',
                  attrs: {
                    fontFamily: null,
                    fontSizePt: null,
                    underlineStyle: wavy ? 'wavy' : underlineStyleFromTypstDash(dash),
                    underlineColor: colour?.toLowerCase() ?? null,
                  },
                },
              ],
            })),
          );
        },
      },
      {
        // #text(font: "…", size: Npt, fill: rgb("…"))[…] in any subset/order.
        re: /^#text\(((?:[^()]|\([^)]*\))*)\)\[((?:[^[\]]|\[(?:[^[\]]|\[[^\]]*\])*\])*)\]/,
        handle: (m) => {
          const font = /font: "((?:[^"\\]|\\.)*)"/.exec(m[1])?.[1];
          const size = /size: ([0-9.]+)pt/.exec(m[1])?.[1];
          const tracking = /tracking: (-?[0-9.]+)pt/.exec(m[1])?.[1];
          const kerning = /kerning: true/.test(m[1]);
          const fill = /fill: rgb\("(#[0-9a-fA-F]{6})"\)/.exec(m[1])?.[1];
          const featureDict = /features: \(([^)]*)\)/.exec(m[1])?.[1];
          const featureMap: Record<string, number> = {};
          if (featureDict) {
            for (const entry of featureDict.matchAll(/"([a-z0-9]{4})":\s*([01])/g)) {
              featureMap[entry[1]] = Number(entry[2]);
            }
          }
          const openType = characterFormatFromOpenTypeFeatures(featureMap);
          const lang = /lang: "([a-z]{2,3})"/.exec(m[1])?.[1];
          const region = /region: "([A-Z]{2})"/.exec(m[1])?.[1];
          const language = lang ? (region ? `${lang}-${region}` : lang) : null;
          out.push(
            ...parseTypstInlines(m[2]).map((node) => {
              const marks = [...(node.marks ?? [])];
              if (font || size || tracking || kerning || featureDict || language) {
                marks.push({
                  type: 'characterFormat',
                  attrs: {
                    fontFamily: font ? unescapeTypst(font) : null,
                    fontSizePt: size ? Number(size) : null,
                    underlineStyle: null,
                    underlineColor: null,
                    spacingPt: tracking ? Number(tracking) : null,
                    // Typst kerning is boolean; Word's size threshold
                    // re-imports as the 12pt dialog default.
                    kerningPt: kerning ? 12 : null,
                    ...openType,
                    language,
                  },
                });
              }
              if (fill) marks.push({ type: 'textColour', attrs: { color: fill } });
              return { ...node, marks };
            }),
          );
        },
      },
      {
        re: /^#(highlight|text)\(fill: rgb\("(#[0-9a-fA-F]{6})"\)\)\[([^\]]*)\]/,
        handle: (m) =>
          out.push(
            ...parseTypstInlines(m[3]).map((node) => ({
              ...node,
              marks:
                m[1] === 'highlight'
                  ? [...(node.marks ?? []), { type: 'highlight', attrs: { color: m[2] } }]
                  : [...(node.marks ?? []), { type: 'textColour', attrs: { color: m[2] } }],
            })),
          ),
      },
      {
        re: /^#image\("((?:[^"\\]|\\.)*)"(?:\s*,\s*alt:\s*"((?:[^"\\]|\\.)*)")?\)/,
        handle: (m) => out.push({ type: 'image', attrs: { src: m[1], alt: m[2] ?? '' } }),
      },
      {
        re: /^\*([^*]+)\*/,
        handle: (m) =>
          out.push(
            ...parseTypstInlines(m[1]).map((node) => ({
              ...node,
              marks: [...(node.marks ?? []), { type: 'bold' }],
            })),
          ),
      },
      {
        re: /^_([^_]+)_/,
        handle: (m) =>
          out.push(
            ...parseTypstInlines(m[1]).map((node) => ({
              ...node,
              marks: [...(node.marks ?? []), { type: 'italic' }],
            })),
          ),
      },
      {
        re: /^`([^`]+)`/,
        handle: (m) => out.push(textNode(m[1], [{ type: 'code' }])),
      },
    ];
    // Character-advanced wrappers (#box effect/shading/border, #scale,
    // #move) nest arbitrarily deep, so scan balanced brackets instead
    // of matching content with a regex.
    const wrapperHead = /^#(box|scale|move|par)/.exec(rest);
    let wrapper: { name: string; args: string; open: number } | null = null;
    if (wrapperHead) {
      let i = wrapperHead[0].length;
      let args = '';
      if (rest[i] === '(') {
        let parenDepth = 0;
        const start = i;
        for (; i < rest.length; i++) {
          if (rest[i] === '(') parenDepth++;
          else if (rest[i] === ')' && --parenDepth === 0) {
            i++;
            break;
          }
        }
        args = rest.slice(start, i);
      }
      if (rest[i] === '[') wrapper = { name: wrapperHead[1], args, open: i };
    }
    if (wrapper) {
      const open = wrapper.open;
      let depth = 0;
      let close = -1;
      for (let i = open; i < rest.length; i++) {
        if (rest[i] === '[') depth++;
        else if (rest[i] === ']' && --depth === 0) {
          close = i;
          break;
        }
      }
      if (close > open) {
        let inner = rest.slice(open + 1, close);
        const args = wrapper.args;
        let attrs: Record<string, unknown> | null = null;
        const effect =
          /^\/\* text-effect: (outline|shadow|reflection|glow) (#[0-9a-fA-F]{6}) \*\//.exec(inner);
        const enclose = /^\/\* enclose: (circle|box|triangle|diamond) (shrink|enlarge) \*\//.exec(
          inner,
        );
        const ruby = /^\/\* ruby: (left|center|right|distributed) (\S+) \*\//.exec(inner);
        const eastAsian = /^\/\* east-asian: (horizontal-in-vertical|combine-characters) \*\//.exec(
          inner,
        );
        if (wrapper.name === 'par') {
          // Fit Text justification wrapper: transparent inline.
          attrs = {};
        } else if (wrapper.name === 'box' && ruby) {
          // Inner is the serializer's guide stack; the base run is
          // its last content argument. Scan balanced brackets from
          // the stack's opening paren, splitting top-level commas.
          const stack = inner.slice(ruby[0].length);
          const openParen = stack.indexOf('(');
          let base = stack;
          if (stack.startsWith('#stack') && openParen > 0) {
            let paren = 0;
            let bracket = 0;
            let argStart = openParen + 1;
            const argsList: string[] = [];
            for (let i = openParen; i < stack.length; i++) {
              const ch = stack[i];
              if (ch === '(') paren++;
              else if (ch === ')') {
                if (--paren === 0) {
                  argsList.push(stack.slice(argStart, i));
                  break;
                }
              } else if (ch === '[') bracket++;
              else if (ch === ']') bracket--;
              else if (ch === ',' && paren === 1 && bracket === 0) {
                argsList.push(stack.slice(argStart, i));
                argStart = i + 1;
              }
            }
            const last = (argsList[argsList.length - 1] ?? '').trim();
            if (last.startsWith('[') && last.endsWith(']')) base = last.slice(1, -1);
          }
          attrs = { rubyText: decodeURIComponent(ruby[2]), rubyAlign: ruby[1] };
          inner = base;
        } else if (wrapper.name === 'box' && eastAsian) {
          attrs = { eastAsianLayout: eastAsian[1] };
          inner = inner.slice(eastAsian[0].length);
        } else if (wrapper.name === 'box' && enclose) {
          attrs = { enclose: enclose[1], encloseStyle: enclose[2] };
          inner = inner.slice(enclose[0].length);
        } else if (wrapper.name === 'box' && effect) {
          attrs = { textEffect: effect[1], effectColor: effect[2].toLowerCase() };
          inner = inner.slice(effect[0].length);
        } else if (wrapper.name === 'box' && args) {
          const fill = /fill: rgb\("(#[0-9a-fA-F]{6})"\)/.exec(args)?.[1];
          const stroke = /stroke: \(paint: rgb\("(#[0-9a-fA-F]{6})"\)/.exec(args)?.[1];
          const fitWidth = /width: ([0-9.]+)cm/.exec(args)?.[1];
          if (fill || stroke || fitWidth) {
            attrs = {
              shadingColor: fill?.toLowerCase() ?? null,
              borderColor: stroke?.toLowerCase() ?? null,
              fitTextWidthCm: fitWidth ? Number(fitWidth) : null,
            };
          }
        } else if (wrapper.name === 'scale') {
          const scale = /x: ([0-9.]+)%/.exec(args)?.[1];
          if (scale) attrs = { scalePercent: Number(scale) };
        } else if (wrapper.name === 'move') {
          const dy = /dy: (-?[0-9.]+)pt/.exec(args)?.[1];
          if (dy) attrs = { positionPt: -Number(dy) };
        }
        if (attrs) {
          out.push(
            ...parseTypstInlines(inner).map((node) => ({
              ...node,
              marks: [...(node.marks ?? []), { type: 'characterFormat', attrs }],
            })),
          );
          rest = rest.slice(close + 1);
          continue;
        }
      }
    }
    let matched = false;
    for (const { re, handle } of patterns) {
      const m = re.exec(rest);
      if (m) {
        handle(m);
        rest = rest.slice(m[0].length);
        matched = true;
        break;
      }
    }
    if (matched) continue;
    // Consume up to the next markup starter.
    const next = rest.slice(1).search(/[#*_`]/);
    const take = next === -1 ? rest.length : next + 1;
    push(rest.slice(0, take));
    rest = rest.slice(take);
  }
  // Nested #text/#underline wrappers each contribute a characterFormat
  // mark; merge them into one (non-null attrs win) per text node.
  return out.map((node) => {
    const character = (node.marks ?? []).filter((mark) => mark.type === 'characterFormat');
    if (character.length < 2) return node;
    const merged: Record<string, unknown> = {};
    for (const mark of character) {
      for (const [key, value] of Object.entries(mark.attrs ?? {})) {
        if (value !== null && value !== undefined) merged[key] = value;
      }
    }
    return {
      ...node,
      marks: [
        ...(node.marks ?? []).filter((mark) => mark.type !== 'characterFormat'),
        { type: 'characterFormat', attrs: merged },
      ],
    };
  });
}

function paragraphNode(text: string): TiptapNode {
  const content = parseTypstInlines(text.trim());
  return content.length ? { type: 'paragraph', content } : { type: 'paragraph' };
}

/**
 * Peel serializer paragraph-format wrappers (#block above/below/inset/
 * sticky/breakable + paragraph marker, #par leading/first-line-indent,
 * #text hyphenate, #align) off one line, returning inner text + attrs.
 * Null when the line carries no wrapper.
 */
function unwrapParagraphFormat(
  line: string,
): { text: string; attrs: Record<string, unknown> } | null {
  let text = line;
  const attrs: Record<string, unknown> = {};
  let wrapped = false;
  for (;;) {
    const block = /^#block\((.*?)\)\[(.*)\]\s*$/.exec(text);
    if (block) {
      const above = /above:\s*([0-9.]+)pt/.exec(block[1]);
      const below = /below:\s*([0-9.]+)pt/.exec(block[1]);
      const inset = /inset:\s*\(left:\s*([0-9.]+)cm/.exec(block[1]);
      const insetRight = /right:\s*([0-9.]+)cm/.exec(block[1]);
      const markerIndentLeft = /indent-left=([0-9.]+)/.exec(block[1]);
      if (above) attrs.spaceBeforePt = Number(above[1]);
      if (below) attrs.spaceAfterPt = Number(below[1]);
      if (markerIndentLeft) attrs.indentLeftCm = Number(markerIndentLeft[1]);
      if (inset) {
        const level = Math.round(
          (Number(inset[1]) - Number(markerIndentLeft?.[1] ?? 0)) / INDENT_STEP_CM,
        );
        if (level > 0) attrs.indentLevel = level;
      }
      if (insetRight) attrs.indentRightCm = Number(insetRight[1]);
      if (/sticky:\s*true/.test(block[1])) attrs.keepWithNext = true;
      if (/breakable:\s*false/.test(block[1])) attrs.keepLines = true;
      const markerWidow = /widow=(true|false)/.exec(block[1]);
      if (markerWidow) attrs.widowControl = markerWidow[1] === 'true';
      const markerOutline = /outline=([1-9])/.exec(block[1]);
      if (markerOutline) attrs.outlineLevel = Number(markerOutline[1]);
      if (block[1].includes('suppress-line-numbers=true')) attrs.suppressLineNumbers = true;
      const markerLineBreak = /line-break=(standard|strict)/.exec(block[1]);
      if (markerLineBreak) attrs.lineBreakRules = markerLineBreak[1];
      if (block[1].includes('hanging-punctuation=true')) attrs.hangingPunctuation = true;
      if (block[1].includes('latin-wrap=true')) attrs.allowLatinWrap = true;
      const markerTabStops = /tab-stops=([0-9.:a-z,-]+)/.exec(block[1]);
      if (markerTabStops) attrs.tabStops = tabStopsFromMarker(markerTabStops[1]);
      const fill = /fill:\s*rgb\("(#[0-9a-fA-F]{6})"\)/.exec(block[1]);
      if (fill) attrs.shadingColor = fill[1].toLowerCase();
      const strokeSide =
        /(top|right|bottom|left):\s*\(paint:\s*rgb\("(#[0-9a-fA-F]{6})"\),\s*thickness:\s*([0-9.]+)pt(?:,\s*dash:\s*"(dashed|dotted|solid)")?\)/.exec(
          block[1],
        );
      const strokeAll =
        /stroke:\s*\(paint:\s*rgb\("(#[0-9a-fA-F]{6})"\),\s*thickness:\s*([0-9.]+)pt(?:,\s*dash:\s*"(dashed|dotted|solid)")?\)/.exec(
          block[1],
        );
      if (strokeSide) {
        attrs.borderPreset = strokeSide[1];
        attrs.borderColor = strokeSide[2].toLowerCase();
        attrs.borderWidthPt = Number(strokeSide[3]);
        attrs.borderStyle = strokeSide[4] ?? 'solid';
      } else if (strokeAll) {
        attrs.borderPreset = 'all';
        attrs.borderColor = strokeAll[1].toLowerCase();
        attrs.borderWidthPt = Number(strokeAll[2]);
        attrs.borderStyle = strokeAll[3] ?? 'solid';
      }
      if (block[1].includes('border-style: double')) attrs.borderStyle = 'double';
      text = block[2];
      wrapped = true;
      continue;
    }
    const par = /^#par\((.*?)\)\[(.*)\]\s*$/.exec(text);
    if (par) {
      const leading = /leading:\s*([0-9.]+)(em|pt)/.exec(par[1]);
      if (leading) {
        Object.assign(
          attrs,
          lineSpacingFromTypstLeading(Number(leading[1]), leading[2] as 'em' | 'pt'),
        );
      }
      const firstLine = /first-line-indent:\s*(-?[0-9.]+)cm/.exec(par[1]);
      if (firstLine) attrs.firstLineIndentCm = Number(firstLine[1]);
      text = par[2];
      if (text.startsWith('/* distributed-align */')) {
        attrs.distributedAlign = true;
        attrs.textAlign = 'justify';
        text = text.slice('/* distributed-align */'.length);
      } else if (/justify:\s*true/.test(par[1])) {
        attrs.textAlign = 'justify';
      }
      wrapped = true;
      continue;
    }
    const direction = /^#text\(dir:\s*(ltr|rtl)\)\[(.*)\]\s*$/.exec(text);
    if (direction) {
      attrs.textDirection = direction[1];
      text = direction[2];
      wrapped = true;
      continue;
    }
    const hyphenate = /^#text\(hyphenate:\s*false\)\[(.*)\]\s*$/.exec(text);
    if (hyphenate) {
      attrs.dontHyphenate = true;
      text = hyphenate[1];
      wrapped = true;
      continue;
    }
    const styled = /^#dockflow-style-([a-z0-9-]+)\[(.*)\]\s*$/.exec(text);
    if (styled) {
      const styleId = normalizeStyleId(styled[1], 'paragraph', activeCatalogue);
      if (styleId) attrs.styleId = styleId;
      text = styled[2];
      wrapped = true;
      continue;
    }
    const align = /^#align\((center|right|justify)\)\[(.*)\]\s*$/.exec(text);
    if (align) {
      attrs.textAlign = align[1];
      text = align[2];
      wrapped = true;
      continue;
    }
    break;
  }
  return wrapped ? { text, attrs } : null;
}

interface ParsedListItem {
  depth: number;
  text: string;
  checked: boolean | null;
  ordered: boolean;
}

/** Build a (possibly nested) list node from `-`/`+` markup lines. */
function listNodeFromLines(lines: string[], attrs?: Record<string, unknown>): TiptapNode | null {
  const items: ParsedListItem[] = [];
  for (const line of lines) {
    const m = /^(\s*)([-+])\s+(?:\[([ xX])\]\s+)?(.*)$/.exec(line);
    if (!m) continue;
    items.push({
      depth: Math.floor(m[1].length / 2),
      text: m[4],
      checked: m[3] === undefined ? null : m[3].toLowerCase() === 'x',
      ordered: m[2] === '+',
    });
  }
  if (items.length === 0) return null;
  const task = items.some((item) => item.checked !== null);
  const build = (start: number, depth: number): { node: TiptapNode; next: number } => {
    const ordered = items[start]?.ordered === true;
    const content: TiptapNode[] = [];
    let index = start;
    while (index < items.length && items[index].depth >= depth) {
      if (items[index].depth > depth) {
        // Nested list belongs to the previous item.
        const nested = build(index, items[index].depth);
        const parent = content[content.length - 1];
        if (parent) parent.content = [...(parent.content ?? []), nested.node];
        index = nested.next;
        continue;
      }
      const item = items[index];
      content.push({
        type: task ? 'taskItem' : 'listItem',
        ...(task ? { attrs: { checked: item.checked === true } } : {}),
        content: [paragraphNode(item.text)],
      });
      index += 1;
    }
    return {
      node: {
        type: task ? 'taskList' : ordered ? 'orderedList' : 'bulletList',
        ...(depth === 0 && attrs && Object.keys(attrs).length ? { attrs } : {}),
        content,
      },
      next: index,
    };
  };
  return build(0, items[0].depth).node;
}

export function typstToTiptap(source: string): {
  doc: TiptapNode;
  unsupported: string[];
  styles: DocumentStyle[];
} {
  const marker = /^\/\/ dockflow-styles: (.+)$/m.exec(source);
  let styles: DocumentStyle[] = [];
  if (marker) {
    try {
      styles = normalizeCustomStyles(JSON.parse(marker[1]));
    } catch {
      styles = [];
    }
  }
  activeCatalogue = styleCatalogue(styles);
  try {
    return { ...parseTypstDocument(source), styles };
  } finally {
    activeCatalogue = DOCUMENT_STYLES;
  }
}

function parseTypstDocument(source: string): { doc: TiptapNode; unsupported: string[] } {
  const unsupported = new Set<string>();
  const blocks: TiptapNode[] = [];
  const lines = source.split('\n');
  let i = 0;
  // Serializer emits `#pagebreak()` before a pageBreakBefore block.
  let pendingPageBreak = false;
  // Cover markers precede their block; record the target block index
  // and merge the attrs in after the parse (blocks are pushed from
  // many branches below).
  const coverMarkers: Array<{ index: number; attrs: Record<string, unknown> }> = [];
  const isBlank = (line: string) => line.trim() === '';
  while (i < lines.length) {
    const line = lines[i];
    if (isBlank(line)) {
      i += 1;
      continue;
    }
    // Styled list wrapper emitted by the serializer:
    // #block[ / #set list|enum(…) / - items / ]
    if (line.trim() === '#block[' && i + 1 < lines.length) {
      const format = listFormatFromTypstSet(lines[i + 1].trim());
      if (format) {
        const listLines: string[] = [];
        let j = i + 2;
        while (j < lines.length && lines[j].trim() !== ']') {
          listLines.push(lines[j]);
          j += 1;
        }
        const attrs: Record<string, unknown> = {};
        if (format.bulletStyle) attrs.listStyle = format.bulletStyle;
        if (format.bulletSymbol) attrs.bulletSymbol = format.bulletSymbol;
        if (format.numberFormat) attrs.listStyle = format.numberFormat;
        if (format.multilevel) attrs.multilevel = true;
        if (format.start !== null && format.start !== undefined) attrs.start = format.start;
        const node = listNodeFromLines(listLines, attrs);
        if (node) blocks.push(node);
        i = j + 1;
        continue;
      }
    }
    const cover = /^\/\/ dockflow-cover: ([a-z-]+)\/([a-z]+)$/.exec(line.trim());
    if (cover) {
      coverMarkers.push({
        index: blocks.length,
        attrs: { coverTemplate: coverTemplate(cover[1]).id, coverField: cover[2] },
      });
      i += 1;
      continue;
    }
    // Style definitions emitted by the serializer: the catalogue in
    // src/lib/document/styles.ts is the source of truth on re-import.
    if (/^\/\/ dockflow-styles:/.test(line.trim())) {
      i += 1;
      continue;
    }
    if (/^\s*#let dockflow-style-[a-z0-9-]+\(body\)/.test(line)) {
      i += 1;
      continue;
    }
    // Preamble / set rules: page setup lives in settings, not content.
    if (/^\s*#(set|show|import|let)\b/.test(line)) {
      unsupported.add('typst-rule');
      i += 1;
      continue;
    }
    if (line.trim() === '#pagebreak()') {
      if (pendingPageBreak) {
        // Two breaks in a row: the first tops a blank page (empty
        // page-break-before paragraph), the second still applies to
        // the next block.
        blocks.push({ type: 'paragraph', attrs: { pageBreakBefore: true }, content: [] });
      }
      pendingPageBreak = true;
      i += 1;
      continue;
    }
    const verticalSpace = /^#v\(([0-9.]+)pt\)$/.exec(line.trim());
    if (verticalSpace) {
      const attrs: Record<string, unknown> = {};
      if (Number(verticalSpace[1]) > 0) attrs.spaceBeforePt = Number(verticalSpace[1]);
      if (pendingPageBreak) attrs.pageBreakBefore = true;
      pendingPageBreak = false;
      blocks.push({ type: 'paragraph', attrs, content: [] });
      i += 1;
      continue;
    }
    const heading = /^(={1,6})\s+(.*)$/.exec(line);
    if (heading) {
      blocks.push({
        type: 'heading',
        attrs: {
          level: heading[1].length,
          ...(pendingPageBreak ? { pageBreakBefore: true } : {}),
        },
        content: parseTypstInlines(heading[2].trim()),
      });
      pendingPageBreak = false;
      i += 1;
      continue;
    }
    if (/^```/.test(line)) {
      const language = line.slice(3).trim();
      const code: string[] = [];
      i += 1;
      while (i < lines.length && !/^```/.test(lines[i])) {
        code.push(lines[i]);
        i += 1;
      }
      i += 1; // closing fence
      blocks.push({
        type: 'codeBlock',
        attrs: { language: language || null },
        content: code.length ? [{ type: 'text', text: code.join('\n') }] : [],
      });
      continue;
    }
    if (/^#line\(/.test(line.trim())) {
      const ruleMarker = coverMarkers.find(
        (entry) => entry.index === blocks.length && entry.attrs.coverField === 'rule',
      );
      if (ruleMarker) {
        const stroke = /stroke:\s*([0-9.]+)pt \+ rgb\("(#[0-9a-fA-F]{6})"\)/.exec(line);
        blocks.push({
          type: 'paragraph',
          attrs: {
            textAlign: coverTemplate(ruleMarker.attrs.coverTemplate).align,
            spaceBeforePt: 12,
            spaceAfterPt: 12,
            borderPreset: 'bottom',
            borderColor: stroke?.[2].toLowerCase() ?? '#000000',
            borderWidthPt: stroke ? Number(stroke[1]) : 2.25,
            borderStyle: 'solid',
          },
          content: [],
        });
      } else {
        blocks.push({ type: 'horizontalRule' });
      }
      i += 1;
      continue;
    }
    const quote = /^#quote\(block:\s*true\)\[(.*)\]\s*$/.exec(line.trim());
    if (quote) {
      blocks.push({ type: 'blockquote', content: [paragraphNode(quote[1])] });
      i += 1;
      continue;
    }
    const unwrapped = unwrapParagraphFormat(line.trim());
    if (unwrapped) {
      const innerHeading = /^(={1,6})\s+(.*)$/.exec(unwrapped.text);
      const node: TiptapNode = innerHeading
        ? {
            type: 'heading',
            attrs: { level: innerHeading[1].length },
            content: parseTypstInlines(innerHeading[2].trim()),
          }
        : paragraphNode(unwrapped.text);
      node.attrs = {
        ...node.attrs,
        ...unwrapped.attrs,
        ...(pendingPageBreak ? { pageBreakBefore: true } : {}),
      };
      pendingPageBreak = false;
      blocks.push(node);
      i += 1;
      continue;
    }
    const table = /^#table\(columns:\s*(\d+),\s*(.*)\)\s*$/.exec(line.trim());
    if (table) {
      const columns = Number(table[1]);
      const cells = [...table[2].matchAll(/\[([^\]]*)\]/g)].map((m) => m[1]);
      const rows: TiptapNode[] = [];
      for (let r = 0; r < cells.length; r += columns) {
        const rowCells = cells.slice(r, r + columns).map((cell, index) => {
          const header = /^\*(.*)\*$/.exec(cell.trim());
          return {
            type: r === 0 && header ? 'tableHeader' : 'tableCell',
            content: [paragraphNode(header ? header[1] : cell)],
            ...(index === -1 ? {} : {}),
          } as TiptapNode;
        });
        rows.push({ type: 'tableRow', content: rowCells });
      }
      blocks.push({ type: 'table', content: rows });
      i += 1;
      continue;
    }
    // Lists, nested by two-space indent levels.
    if (/^\s*[-+]\s+/.test(line)) {
      const listLines: string[] = [];
      while (i < lines.length && /^\s*[-+]\s+/.test(lines[i])) {
        listLines.push(lines[i]);
        i += 1;
      }
      const node = listNodeFromLines(listLines);
      if (node) blocks.push(node);
      continue;
    }
    // Plain paragraph: gather until blank line / block starter.
    const para: string[] = [line.trim()];
    i += 1;
    while (
      i < lines.length &&
      !isBlank(lines[i]) &&
      !/^(={1,6}\s|```|\s*[-+]\s|#)/.test(lines[i])
    ) {
      para.push(lines[i].trim());
      i += 1;
    }
    const text = para.join(' ');
    if (/^#image\(/.test(text)) {
      const inlines = parseTypstInlines(text);
      blocks.push(...inlines.filter((node) => node.type === 'image'));
    } else {
      if (text.includes('#')) unsupported.add('typst-inline-function');
      const node = paragraphNode(text);
      if (pendingPageBreak) node.attrs = { ...node.attrs, pageBreakBefore: true };
      pendingPageBreak = false;
      blocks.push(node);
    }
  }
  if (blocks.length === 0) blocks.push({ type: 'paragraph' });
  for (const marker of coverMarkers) {
    const block = blocks[marker.index];
    if (block) block.attrs = { ...block.attrs, ...marker.attrs };
  }
  return { doc: { type: 'doc', content: blocks }, unsupported: [...unsupported] };
}
