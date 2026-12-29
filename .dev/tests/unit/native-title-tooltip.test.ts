import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

/**
 * Native-tooltip gate (row 42): tooltips go through the custom Tip
 * system (appearance settings, delay, shortcut chips) — never the
 * browser's native `title=` tooltip, which ignores all of that.
 * Component `title` props are fine (they render headings, not
 * tooltips); only lowercase DOM elements count. `<iframe title>` is
 * the one exception: it is the frame's accessible name, not a
 * tooltip, and screen readers require it.
 */

const root = path.resolve(import.meta.dir, '../../..');

/** DOM tags carrying a native title= attribute in one TSX source. */
export function nativeTitleTags(source: string): string[] {
  const found: string[] = [];
  const tagStart = /<([a-z][a-z0-9]*)\b/g;
  for (const match of source.matchAll(tagStart)) {
    const tag = match[1] ?? '';
    if (tag === 'iframe') continue;
    // Scan the opening tag brace/quote-aware: attribute expressions
    // contain `>` (arrows, comparisons) that must not end the tag.
    let depth = 0;
    let quote: string | null = null;
    let hasTitle = false;
    for (let i = match.index + match[0].length; i < source.length; i++) {
      const ch = source[i] ?? '';
      if (quote) {
        if (ch === quote && source[i - 1] !== '\\') quote = null;
        continue;
      }
      if (ch === '"' || ch === "'" || ch === '`') quote = ch;
      else if (ch === '{') depth++;
      else if (ch === '}') depth--;
      else if (ch === '>' && depth === 0) break;
      else if (depth === 0 && /^\s+title=/.test(source.slice(i, i + 16))) hasTitle = true;
    }
    if (hasTitle) found.push(tag);
  }
  return found;
}

function tsxFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'hairline' || entry.name === 'react-bits') continue;
      out.push(...tsxFiles(full));
    } else if (entry.name.endsWith('.tsx')) out.push(full);
  }
  return out;
}

describe('native title= tooltips', () => {
  test('scanner catches DOM title, incl. after an arrow handler', () => {
    expect(nativeTitleTags('<span title="x">y</span>')).toEqual(['span']);
    expect(nativeTitleTags('<button onClick={() => go()} title={url}>y</button>')).toEqual([
      'button',
    ]);
    expect(nativeTitleTags('<div\n  title="x"\n/>')).toEqual(['div']);
  });

  test('scanner allows component props, iframe names, data attrs', () => {
    expect(nativeTitleTags('<PanelError title="x" />')).toEqual([]);
    expect(nativeTitleTags('<iframe title="preview" />')).toEqual([]);
    expect(nativeTitleTags('<span data-window-title="">x</span>')).toEqual([]);
    expect(nativeTitleTags('<Tip content="x"><span>y</span></Tip>')).toEqual([]);
  });

  test('no native title= tooltip in src (vendor dirs excluded)', () => {
    const offenders: string[] = [];
    for (const file of tsxFiles(path.join(root, 'packages/client/src'))) {
      const tags = nativeTitleTags(readFileSync(file, 'utf8'));
      if (tags.length) offenders.push(`${path.relative(root, file)}: ${tags.join(', ')}`);
    }
    expect(offenders).toEqual([]);
  });
});
