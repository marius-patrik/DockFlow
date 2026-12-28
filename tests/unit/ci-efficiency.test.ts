import { describe, expect, test } from 'bun:test';
import { mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { hasSymlink, isDocsOnly } from '../../scripts/ci-changes';
import {
  NAMED_JOB_SECTIONS,
  sectionsForShard,
  VERIFY_SECTIONS,
  VERIFY_SHARDS,
} from '../../scripts/verify-shards';

describe('verify shard partition', () => {
  test('every section runs exactly once across CI shards + named jobs', () => {
    const assigned = [...Object.values(VERIFY_SHARDS).flat(), ...NAMED_JOB_SECTIONS];
    expect([...assigned].sort()).toEqual([...VERIFY_SECTIONS].sort());
    expect(new Set(assigned).size).toBe(assigned.length);
  });

  test('no shard means every section; unknown shard is rejected', () => {
    expect(sectionsForShard(null)).toEqual(new Set(VERIFY_SECTIONS));
    expect(sectionsForShard('all')).toEqual(new Set(VERIFY_SECTIONS));
    expect(sectionsForShard('docs')).toEqual(new Set(['docs']));
    expect(sectionsForShard('nope')).toBeNull();
  });

  test('docs shard is the dependency-free gate docs-only CI relies on', () => {
    expect(VERIFY_SHARDS.docs).toEqual(['docs']);
    expect(VERIFY_SHARDS.headless).toEqual(['headless']);
  });
});

describe('docs-only classification', () => {
  test('all-Markdown change is docs-only', () => {
    expect(isDocsOnly(['.agents/TODO.md'])).toBe(true);
    expect(isDocsOnly(['README.md', '.agents/notes/plans/x.md', 'src/lib/AGENTS.md'])).toBe(true);
  });

  test('any non-Markdown file, or no files, is full CI', () => {
    expect(isDocsOnly([])).toBe(false);
    expect(isDocsOnly(['README.md', 'src/lib/x.ts'])).toBe(false);
    expect(isDocsOnly(['.github/workflows/ci.yml'])).toBe(false);
    expect(isDocsOnly(['docs/diagram.png'])).toBe(false);
    expect(isDocsOnly(['notes.md.txt'])).toBe(false);
  });

  test('symlinked Markdown never fast-paths; deleted files are fine', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'ci-changes-'));
    writeFileSync(path.join(dir, 'real.md'), '# hi\n');
    symlinkSync(path.join(dir, 'real.md'), path.join(dir, 'link.md'));
    expect(hasSymlink(['link.md'], dir)).toBe(true);
    expect(hasSymlink(['real.md', 'gone.md'], dir)).toBe(false);
  });
});
