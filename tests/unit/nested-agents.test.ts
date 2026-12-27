import { describe, expect, test } from 'bun:test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(import.meta.dir, '..', '..');
const NESTED = [
  'src/server/AGENTS.md',
  'src/components/AGENTS.md',
  'src/lib/AGENTS.md',
  'src/panels/AGENTS.md',
  'scripts/AGENTS.md',
  'tests/AGENTS.md',
  '.data/resourcepacks/AGENTS.md',
];

/** Autonomy plan item 10: nested per-area AGENTS.md, minimal + pointers. */
describe('nested per-area AGENTS.md', () => {
  test('every area file exists, points at root rules, stays minimal', () => {
    for (const rel of NESTED) {
      const path = join(ROOT, rel);
      expect(existsSync(path), rel).toBe(true);
      const text = readFileSync(path, 'utf8');
      expect(text, rel).toContain('.agents/AGENTS.md');
      expect(text, rel).toContain('(binding)');
      const lines = text.trimEnd().split('\n').length;
      expect(lines, `${rel} lines`).toBeLessThanOrEqual(45);
      expect(lines, `${rel} lines`).toBeGreaterThanOrEqual(10);
    }
  });

  test('no secrets or personal data in nested files', () => {
    for (const rel of NESTED) {
      const text = readFileSync(join(ROOT, rel), 'utf8');
      expect(text, rel).not.toMatch(
        /(sk-[A-Za-z0-9]|ghp_[A-Za-z0-9]|password\s*=|api[_-]?key\s*=)/i,
      );
    }
  });
});
