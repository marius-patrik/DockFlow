import { describe, expect, test } from 'bun:test';
import { globSync, readFileSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dir, '../../..');

describe('canonical buttons', () => {
  // PLAN row 2: the one button system governs every surface tree —
  // client, lib components, plugins and apps — not only the client.
  test('every app button renders through the canonical Button component', () => {
    const offenders: string[] = [];
    let canonical = 0;
    for (const file of globSync('{packages/client/src,packages/lib/src,plugins,apps}/**/*.tsx', {
      cwd: root,
    })) {
      // Vendor UI is lint-exempt and owns its primitives; the canonical
      // Button itself wraps the Base UI primitive.
      if (file.includes('components/hairline/') || file.includes('components/react-bits/')) {
        continue;
      }
      const text = readFileSync(path.join(root, file), 'utf8');
      canonical += text.split('<Button').length - 1;
      text.split('\n').forEach((line, index) => {
        if (/<button(?=[\s>])/.test(line)) offenders.push(`${file}:${index + 1}`);
      });
    }
    expect(canonical).toBeGreaterThan(0);
    expect(offenders).toEqual([]);
  }, 30_000);
});
