import { describe, expect, test } from 'bun:test';
import { buildBundle } from '../../scripts/build-bundle';
import { parseNumstat } from '../../scripts/evidence-bundle-parse-numstat';
import { formatBundle } from '../../scripts/format-bundle';

describe('parseNumstat', () => {
  test('parses counts, binary and renames', () => {
    const files = parseNumstat(
      '10\t2\tsrc/lib/a.ts\n-\t-\tassets/logo.png\n3\t1\tsrc/{old => new}/b.ts\n0\t5\told.ts => new.ts\n',
    );
    expect(files).toEqual([
      { path: 'src/lib/a.ts', added: 10, deleted: 2 },
      { path: 'assets/logo.png', added: 0, deleted: 0 },
      { path: 'src/new/b.ts', added: 3, deleted: 1 },
      { path: 'new.ts', added: 0, deleted: 5 },
    ]);
  });
});

describe('buildBundle', () => {
  const clean = buildBundle({
    branch: 'agent/x',
    base: 'main',
    commits: ['abc feat: x'],
    files: [
      { path: 'packages/client/src/lib/x.ts', added: 20, deleted: 1 },
      { path: '.dev/tests/unit/x.test.ts', added: 15, deleted: 0 },
      { path: '.agents/PLAN.md', added: 2, deleted: 2 },
    ],
    diff: '+export const x = 1;\n',
  });

  test('clean slice is merge-ready with areas and tier', () => {
    expect(clean.mergeReady).toBe(true);
    expect(clean.tier).toBe(1);
    expect(clean.areas.lib).toEqual({ files: 1, added: 20, deleted: 1 });
    expect(clean.checks.every((c) => c.status === 'ok')).toBe(true);
    expect(formatBundle(clean)).toContain('no blockers');
  });

  test('missing .dev/tests/docs warn but do not block', () => {
    const bundle = buildBundle({
      branch: 'agent/y',
      base: 'main',
      commits: ['abc feat: y'],
      files: [{ path: 'packages/client/src/panels/Y.tsx', added: 50, deleted: 0 }],
      diff: '+export const Y = () => null;\n',
    });
    expect(bundle.mergeReady).toBe(true);
    expect(bundle.checks.filter((c) => c.status === 'warn').length).toBe(2);
  });

  test('profile special-case and test weakening block', () => {
    const bundle = buildBundle({
      branch: 'agent/z',
      base: 'main',
      commits: ['abc feat: z'],
      files: [{ path: 'packages/client/src/components/Z.tsx', added: 5, deleted: 0 }],
      diff: "+if (profile === 'vscode') return null;\n+test." + "skip('x', () => {});\n",
    });
    expect(bundle.mergeReady).toBe(false);
    expect(bundle.checks.filter((c) => c.status === 'block').length).toBe(2);
    expect(formatBundle(bundle)).toContain('BLOCKED');
  });

  test('test fixtures containing hunted patterns do not block', () => {
    const bundle = buildBundle({
      branch: 'agent/f',
      base: 'main',
      commits: ['abc test: f'],
      files: [{ path: '.dev/tests/unit/f.test.ts', added: 2, deleted: 0 }],
      diff:
        "+++ b/.dev/tests/unit/f.test.ts\n+const d = \"+if (profile === 'vscode') x;\\n+test." +
        "skip('x')\";\n",
    });
    expect(bundle.mergeReady).toBe(true);
  });

  test('secret in added lines blocks without leaking the value', () => {
    const token = ['gh', 'p_', 'A1b2C3d4'.repeat(5)].join('');
    const bundle = buildBundle({
      branch: 'agent/s',
      base: 'main',
      commits: ['abc feat: s'],
      files: [{ path: 'packages/client/src/lib/s.ts', added: 1, deleted: 0 }],
      diff: `+const t = '${token}';\n`,
    });
    expect(bundle.mergeReady).toBe(false);
    expect(bundle.checks.filter((c) => c.status === 'block').map((c) => c.name)).toEqual([
      'no secrets in added lines',
    ]);
    expect(JSON.stringify(bundle).split(token)).toHaveLength(1);
  });

  test('no commits blocks; docs-only is tier 0', () => {
    const bundle = buildBundle({
      branch: 'agent/d',
      base: 'main',
      commits: [],
      files: [{ path: '.agents/requirements/x.md', added: 3, deleted: 0 }],
      diff: '+hello\n',
    });
    expect(bundle.tier).toBe(0);
    expect(bundle.mergeReady).toBe(false);
  });
});
