import { describe, expect, test } from 'bun:test';
import { globSync, readFileSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dir, '../../..');

/**
 * `animateOnHover` is an AnimatedIcon-wrapper prop (TODO row 88).
 * Static lucide-react glyphs spread unknown props onto the <svg>,
 * which React rejects as a DOM prop warning. This gate fails if any
 * component imported from lucide-react receives the prop in JSX.
 */
describe('animateOnHover gate', () => {
  test('no lucide-react component receives animateOnHover', () => {
    const files = globSync('packages/client/src/**/*.tsx', { cwd: root }).filter(
      (file) => !file.includes('components/hairline/') && !file.includes('components/react-bits/'),
    );
    const violations: string[] = [];
    for (const file of files) {
      const text = readFileSync(path.join(root, file), 'utf8');
      if (!text.includes('animateOnHover')) continue;
      const staticNames = new Set<string>();
      for (const match of text.matchAll(
        /import\s+(?:type\s+)?\{([^}]+)\}\s+from\s+'lucide-react'/g,
      )) {
        for (const entry of (match[1] ?? '').split(',')) {
          const local = entry
            .trim()
            .split(/\s+as\s+/)
            .pop()
            ?.trim();
          if (local) staticNames.add(local);
        }
      }
      for (const match of text.matchAll(/<([A-Z][\w.]*)\b[^>]*\banimateOnHover\b/g)) {
        const name = match[1] ?? '';
        if (staticNames.has(name)) violations.push(`${file}: <${name} animateOnHover>`);
      }
    }
    expect(violations).toEqual([]);
  });

  test('panel-icons strips animateOnHover for the static pack', () => {
    const text = readFileSync(
      path.join(root, 'packages/client/src/components/panel-icons.tsx'),
      'utf8',
    );
    expect(text).toContain('const { animateOnHover, ...iconProps } = props;');
    expect(text).toContain(
      '...(!isStatic && animateOnHover !== undefined ? { animateOnHover } : {})',
    );
  });
});
