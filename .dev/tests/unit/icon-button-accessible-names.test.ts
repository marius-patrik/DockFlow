import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

// UX checklist §7 (TODO row 42): every icon-only control has an accessible
// name. A Tip tooltip is not one — screen readers need aria-label/title or
// sr-only text. This gate scans every icon-size Button in packages/client/src/.
function tsxFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) return tsxFiles(path);
    return path.endsWith('.tsx') ? [path] : [];
  });
}

// Opening tag text: scan to the closing `>` at brace depth 0, honouring
// quotes, so `onClick={() => …}` arrows do not end the tag early.
function openingTag(source: string, start: number): string {
  let depth = 0;
  let quote = '';
  for (let i = start; i < Math.min(source.length, start + 1600); i++) {
    const char = source[i] ?? '';
    if (quote) {
      if (char === quote) quote = '';
    } else if (char === '"' || char === "'" || char === '`') quote = char;
    else if (char === '{') depth++;
    else if (char === '}') depth--;
    else if (char === '>' && depth === 0) return source.slice(start, i + 1);
  }
  return source.slice(start, start + 1600);
}

describe('icon-only buttons have accessible names', () => {
  test('no size="icon*" Button without aria-label, title or sr-only text', () => {
    const unnamed: string[] = [];
    for (const file of [...tsxFiles('packages/client/src'), ...tsxFiles('packages/lib/src')]) {
      // Toast close puts aria-label on the ToastPrimitive.Close wrapper that
      // renders this Button; the name exists, just not on the Button tag.
      if (file.endsWith('packages/lib/src/components/ui/toast.tsx')) continue;
      const source = readFileSync(file, 'utf8');
      for (const match of source.matchAll(/<Button\b/g)) {
        const start = match.index;
        const tag = openingTag(source, start);
        if (!/size="icon(-sm|-xs)?"/.test(tag)) continue;
        if (/aria-label|aria-labelledby|title=/.test(tag)) continue;
        const rest = source.slice(start + tag.length, start + tag.length + 400);
        if (rest.includes('sr-only')) continue;
        const line = source.slice(0, start).split('\n').length;
        unnamed.push(`${file}:${line}`);
      }
    }
    expect(unnamed).toEqual([]);
  });
});
