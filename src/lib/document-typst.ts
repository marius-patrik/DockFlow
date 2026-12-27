import { DEFAULT_PAGE_SETUP, type PageSetup } from '@/lib/document';

/**
 * WYSIWYG (Tiptap JSON) <-> Typst conversion, written for the node/mark
 * set the Document editor produces. No tiptap imports: operates on the
 * plain JSON document so it runs in the browser, in tests and in the
 * smoke script.
 *
 * Supported nodes: doc, paragraph, heading (1-6), blockquote, bulletList,
 * orderedList, taskList/taskItem, listItem, codeBlock, horizontalRule,
 * hardBreak, image, table/tableRow/tableHeader/tableCell, text.
 * Supported marks: bold, italic, underline, strike, code, link, highlight.
 * Text alignment (paragraph/heading `textAlign` attr) maps to
 * `#align(center|right|justify)[…]`.
 *
 * Unsupported nodes/marks are dropped with their text kept where possible
 * (see `unsupported` in the result). The reverse parser understands the
 * subset this serializer emits plus common hand-written Typst (headings,
 * emphasis, lists, links, tables, images, quotes, raw blocks); anything
 * else degrades to a plain paragraph of the raw line — full Typst is a
 * programming language and is NOT parsed. For arbitrary documents the
 * server pandoc typst reader/writer is the fallback path.
 */

export interface TiptapNode {
  type: string;
  attrs?: Record<string, unknown>;
  content?: TiptapNode[];
  text?: string;
  marks?: Array<{ type: string; attrs?: Record<string, unknown> }>;
}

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
    return `#image("${escapeTypstString(src)}"${alt ? `, alt: "${escapeTypstString(alt)}"` : ''})`;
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
  let out = escapeTypst(core);
  const marks = node.marks ?? [];
  const has = (type: string) => marks.some((mark) => mark.type === type);
  // Code first: no other markup applies inside raw text.
  if (has('code')) return `\`${(node.text ?? '').replace(/`/g, '\\`')}\``;
  if (has('bold')) out = `*${out}*`;
  if (has('italic')) out = `_${out}_`;
  if (has('underline')) out = `#underline[${out}]`;
  if (has('strike')) out = `#strike[${out}]`;
  if (has('highlight')) out = `#highlight[${out}]`;
  const link = marks.find((mark) => mark.type === 'link');
  if (link) {
    const href = String(link.attrs?.href ?? '');
    if (href) out = `#link("${escapeTypstString(href)}")[${out}]`;
  }
  out = `${leading}${out}${trailing}`;
  for (const mark of marks) {
    if (
      !['bold', 'italic', 'underline', 'strike', 'code', 'link', 'highlight'].includes(mark.type)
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
  if (align === 'center' || align === 'right' || align === 'justify') {
    return `#align(${align})[${body}]`;
  }
  return body;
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
  return lines.join('\n');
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

function blockToTypst(node: TiptapNode, unsupported: Set<string>, depth: number): string {
  switch (node.type) {
    case 'paragraph': {
      const body = inlinesToTypst(node, unsupported);
      return body ? aligned(node, body) : '';
    }
    case 'heading': {
      const level = Math.min(6, Math.max(1, Number(node.attrs?.level ?? 1)));
      return `${'='.repeat(level)} ${inlinesToTypst(node, unsupported)}`;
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

export function tiptapToTypst(doc: unknown): TypstSerializeResult {
  const unsupported = new Set<string>();
  const root = doc as TiptapNode | null;
  const blocks = (root?.content ?? [])
    .map((node) => blockToTypst(node, unsupported, 0))
    .filter((block) => block.trim().length > 0);
  return { source: `${blocks.join('\n\n')}\n`, unsupported: [...unsupported] };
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
        re: /^#(underline|strike|highlight)\[([^\]]*)\]/,
        handle: (m) =>
          out.push(
            ...parseTypstInlines(m[2]).map((node) => ({
              ...node,
              marks: [...(node.marks ?? []), { type: m[1] }],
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
  return out;
}

function paragraphNode(text: string): TiptapNode {
  const content = parseTypstInlines(text.trim());
  return content.length ? { type: 'paragraph', content } : { type: 'paragraph' };
}

export function typstToTiptap(source: string): { doc: TiptapNode; unsupported: string[] } {
  const unsupported = new Set<string>();
  const blocks: TiptapNode[] = [];
  const lines = source.split('\n');
  let i = 0;
  const isBlank = (line: string) => line.trim() === '';
  while (i < lines.length) {
    const line = lines[i];
    if (isBlank(line)) {
      i += 1;
      continue;
    }
    // Preamble / set rules: page setup lives in settings, not content.
    if (/^\s*#(set|show|import|let)\b/.test(line)) {
      unsupported.add('typst-rule');
      i += 1;
      continue;
    }
    const heading = /^(={1,6})\s+(.*)$/.exec(line);
    if (heading) {
      blocks.push({
        type: 'heading',
        attrs: { level: heading[1].length },
        content: parseTypstInlines(heading[2].trim()),
      });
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
      blocks.push({ type: 'horizontalRule' });
      i += 1;
      continue;
    }
    const quote = /^#quote\(block:\s*true\)\[(.*)\]\s*$/.exec(line.trim());
    if (quote) {
      blocks.push({ type: 'blockquote', content: [paragraphNode(quote[1])] });
      i += 1;
      continue;
    }
    const align = /^#align\((center|right|justify)\)\[(.*)\]\s*$/.exec(line.trim());
    if (align) {
      const node = paragraphNode(align[2]);
      node.attrs = { textAlign: align[1] };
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
    // Lists (flat + one indent level; deeper nesting flattens).
    if (/^\s*[-+]\s+/.test(line)) {
      const items: Array<{ text: string; checked: boolean | null; ordered: boolean }> = [];
      while (i < lines.length && /^\s*[-+]\s+/.test(lines[i])) {
        const m = /^\s*([-+])\s+(?:\[([ xX])\]\s+)?(.*)$/.exec(lines[i]);
        if (m) {
          items.push({
            text: m[3],
            checked: m[2] === undefined ? null : m[2].toLowerCase() === 'x',
            ordered: m[1] === '+',
          });
        }
        i += 1;
      }
      const task = items.some((item) => item.checked !== null);
      const ordered = items[0]?.ordered === true;
      blocks.push({
        type: task ? 'taskList' : ordered ? 'orderedList' : 'bulletList',
        content: items.map((item) => ({
          type: task ? 'taskItem' : 'listItem',
          ...(task ? { attrs: { checked: item.checked === true } } : {}),
          content: [paragraphNode(item.text)],
        })),
      });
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
      blocks.push(paragraphNode(text));
    }
  }
  if (blocks.length === 0) blocks.push({ type: 'paragraph' });
  return { doc: { type: 'doc', content: blocks }, unsupported: [...unsupported] };
}

// ---------------------------------------------------------------------------
// Outline + plain text from Tiptap JSON
// ---------------------------------------------------------------------------

export interface OutlineEntry {
  level: number;
  text: string;
  /** Index of the top-level block, for scrolling/selection. */
  blockIndex: number;
}

export function nodePlainText(node: TiptapNode): string {
  if (node.type === 'text') return node.text ?? '';
  return (node.content ?? []).map(nodePlainText).join(node.type === 'doc' ? '\n' : '');
}

export function outlineFromDoc(doc: unknown): OutlineEntry[] {
  const root = doc as TiptapNode | null;
  const entries: OutlineEntry[] = [];
  (root?.content ?? []).forEach((node, blockIndex) => {
    if (node.type === 'heading') {
      entries.push({
        level: Number(node.attrs?.level ?? 1),
        text: nodePlainText(node) || '(untitled heading)',
        blockIndex,
      });
    }
  });
  return entries;
}

/** Outline from source text (markdown / typst / latex headings). */
export function outlineFromSource(
  source: string,
  mode: 'markdown' | 'typst' | 'latex',
): Array<{ level: number; text: string; line: number }> {
  const entries: Array<{ level: number; text: string; line: number }> = [];
  source.split('\n').forEach((line, index) => {
    if (mode === 'markdown') {
      const m = /^(#{1,6})\s+(.*)$/.exec(line);
      if (m) entries.push({ level: m[1].length, text: m[2].trim(), line: index + 1 });
    } else if (mode === 'typst') {
      const m = /^(={1,6})\s+(.*)$/.exec(line);
      if (m) entries.push({ level: m[1].length, text: m[2].trim(), line: index + 1 });
    } else {
      const m = /^\\(chapter|section|subsection|subsubsection)\*?\{([^}]*)\}/.exec(line.trim());
      if (m) {
        const level = { chapter: 1, section: 2, subsection: 3, subsubsection: 4 }[m[1]] ?? 2;
        entries.push({ level, text: m[2].trim(), line: index + 1 });
      }
    }
  });
  return entries;
}
