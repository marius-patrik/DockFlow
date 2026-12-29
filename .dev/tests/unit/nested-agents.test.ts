import { describe, expect, test } from 'bun:test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(import.meta.dir, '..', '..', '..');
const NESTED = [
  'packages/server/src/AGENTS.md',
  'packages/client/src/components/AGENTS.md',
  'packages/client/src/lib/AGENTS.md',
  'packages/client/src/panels/AGENTS.md',
  '.dev/AGENTS.md',
  '.dev/scripts/AGENTS.md',
  '.dev/tests/AGENTS.md',
];

/** Autonomy plan item 10: nested per-area AGENTS.md, minimal + pointers. */
describe('nested per-area AGENTS.md', () => {
  test('every area file exists, points at root rules, stays minimal', () => {
    for (const rel of NESTED) {
      const path = join(ROOT, rel);
      expect(existsSync(path), rel).toBe(true);
      const text = readFileSync(path, 'utf8');
      expect(text, rel).toContain('.agents/AGENTS.md');
      const lines = text.trimEnd().split('\n').length;
      expect(lines, `${rel} lines`).toBeLessThanOrEqual(45);
      expect(lines, `${rel} lines`).toBeGreaterThanOrEqual(10);
    }
  });
});
