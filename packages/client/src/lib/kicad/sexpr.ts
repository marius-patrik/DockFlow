/**
 * KiCad s-expression parser/serialiser (.agents/requirements/kicad-editor.md §7.5, §8).
 * Unknown nodes survive verbatim in the AST and re-emit on save, so newer
 * KiCad fields round-trip through a Dockflow edit.
 */

export type SAtom = { kind: 'atom'; value: string };
export type SString = { kind: 'string'; value: string };
export type SList = { kind: 'list'; items: SExpr[] };
export type SExpr = SAtom | SString | SList;

export const atom = (value: string | number): SAtom => ({ kind: 'atom', value: String(value) });
export const str = (value: string): SString => ({ kind: 'string', value });
export const list = (...items: SExpr[]): SList => ({ kind: 'list', items });
export const isList = (node: SExpr | undefined): node is SList => node?.kind === 'list';

/** Head symbol of a list node, e.g. `symbol` for `(symbol ...)`. */
export function headOf(node: SExpr | undefined): string | null {
  if (!isList(node)) return null;
  const head = node.items[0];
  return head?.kind === 'atom' ? head.value : null;
}

export function childLists(node: SList, head: string): SList[] {
  return node.items.filter((item): item is SList => headOf(item) === head);
}

export function childList(node: SList, head: string): SList | undefined {
  return childLists(node, head)[0];
}

/** Scalar value of `(head value)` or the nth item's value. */
export function scalarAt(node: SList, index: number): string | null {
  const item = node.items[index];
  return item && item.kind !== 'list' ? item.value : null;
}

export function parseSexpr(text: string): SList {
  let pos = 0;
  const fail = (message: string): never => {
    throw new Error(`s-expression parse error at ${pos}: ${message}`);
  };
  const skipSpace = () => {
    while (pos < text.length && /\s/.test(text[pos] as string)) pos++;
  };
  const parseNode = (): SExpr => {
    skipSpace();
    const ch = text[pos];
    if (ch === undefined) fail('unexpected end of input');
    if (ch === '(') {
      pos++;
      const items: SExpr[] = [];
      for (;;) {
        skipSpace();
        if (pos >= text.length) fail('unclosed list');
        if (text[pos] === ')') {
          pos++;
          return { kind: 'list', items };
        }
        items.push(parseNode());
      }
    }
    if (ch === ')') fail('unexpected )');
    if (ch === '"') {
      pos++;
      let value = '';
      while (pos < text.length && text[pos] !== '"') {
        if (text[pos] === '\\' && pos + 1 < text.length) {
          const next = text[pos + 1] as string;
          value += next === 'n' ? '\n' : next === 't' ? '\t' : next;
          pos += 2;
        } else {
          value += text[pos];
          pos++;
        }
      }
      if (pos >= text.length) fail('unclosed string');
      pos++;
      return { kind: 'string', value };
    }
    const start = pos;
    while (pos < text.length && !/[\s()]/.test(text[pos] as string)) pos++;
    return { kind: 'atom', value: text.slice(start, pos) };
  };
  const root = parseNode();
  skipSpace();
  if (pos < text.length) fail('trailing content after root node');
  if (!isList(root)) fail('root node is not a list');
  return root as SList;
}

function escapeString(value: string): string {
  return value.replaceAll('\\', '\\\\').replaceAll('"', '\\"').replaceAll('\n', '\\n');
}

/**
 * Serialise in KiCad's formatting style: short scalar lists stay on one
 * line, structural lists indent one tab per level, so git diffs stay small.
 */
export function serializeSexpr(node: SExpr, depth = 0): string {
  if (node.kind === 'atom') return node.value;
  if (node.kind === 'string') return `"${escapeString(node.value)}"`;
  const flat = node.items.every((item) => item.kind !== 'list');
  if (flat || node.items.length === 0) {
    return `(${node.items.map((item) => serializeSexpr(item, depth)).join(' ')})`;
  }
  const indent = '\t'.repeat(depth + 1);
  const parts = node.items.map((item, index) => {
    const rendered = serializeSexpr(item, depth + 1);
    if (index === 0) return rendered;
    return item.kind === 'list' ? `\n${indent}${rendered}` : ` ${rendered}`;
  });
  return `(${parts.join('')}\n${'\t'.repeat(depth)})`;
}

export function formatNumber(value: number): string {
  return Number.isInteger(value) ? String(value) : String(Math.round(value * 10000) / 10000);
}
