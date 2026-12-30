import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { parseCss } from '../../scripts/css-rules';

const read = (path: string) => readFileSync(new URL(`../../../${path}`, import.meta.url), 'utf8');

describe('truncation + hyphenation (UX §5)', () => {
  test('prose hyphenates, headings balance, css wired in entry', () => {
    const sheet = parseCss(read('packages/client/src/text-flow.css'));
    expect(sheet.declaration('[data-prose]', 'hyphens')).toBe('auto');
    expect(sheet.declaration('[data-prose]', 'overflow-wrap')).toBe('break-word');
    expect(sheet.declaration('[data-heading]', 'text-wrap')).toBe('balance');
    const entry = read('packages/client/src/index.tsx');
    expect(entry.indexOf("import './text-flow.css'")).toBeGreaterThan(
      entry.indexOf("import './index.css'"),
    );
  });
});
