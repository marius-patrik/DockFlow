import { describe, expect, test } from 'bun:test';
import { disambiguatedTabLabel } from '@/lib/disambiguated-tab-label';

describe('vscode next25 tab label disambiguation (§6)', () => {
  test('unique basename stays short', () => {
    const open = ['packages/client/src/App.tsx', 'packages/client/src/lib/layout.ts'];
    expect(disambiguatedTabLabel('packages/client/src/App.tsx', open, 'short')).toBe('App.tsx');
    expect(disambiguatedTabLabel('packages/client/src/lib/layout.ts', open, 'short')).toBe(
      'layout.ts',
    );
  });

  test('same basename prepends parent until unique', () => {
    const open = [
      'packages/client/src/components/index.ts',
      'packages/client/src/lib/index.ts',
      'packages/client/src/App.tsx',
    ];
    expect(disambiguatedTabLabel('packages/client/src/components/index.ts', open, 'short')).toBe(
      'components/index.ts',
    );
    expect(disambiguatedTabLabel('packages/client/src/lib/index.ts', open, 'short')).toBe(
      'lib/index.ts',
    );
  });

  test('deeper collision walks further up', () => {
    const open = ['a/b/index.ts', 'c/b/index.ts'];
    expect(disambiguatedTabLabel('a/b/index.ts', open, 'short')).toBe('a/b/index.ts');
    expect(disambiguatedTabLabel('c/b/index.ts', open, 'short')).toBe('c/b/index.ts');
  });

  test('medium and long formats pass through', () => {
    const open = ['packages/client/src/components/index.ts', 'packages/client/src/lib/index.ts'];
    expect(disambiguatedTabLabel('packages/client/src/components/index.ts', open, 'medium')).toBe(
      'components/index.ts',
    );
    expect(disambiguatedTabLabel('packages/client/src/components/index.ts', open, 'long')).toBe(
      'packages/client/src/components/index.ts',
    );
  });

  test('root file and self-only open list', () => {
    expect(disambiguatedTabLabel('README.md', ['README.md'], 'short')).toBe('README.md');
    expect(disambiguatedTabLabel('README.md', ['docs/README.md', 'README.md'], 'short')).toBe(
      'README.md',
    );
    expect(disambiguatedTabLabel('docs/README.md', ['docs/README.md', 'README.md'], 'short')).toBe(
      'docs/README.md',
    );
  });

  test('labels are unique across a colliding set (invariant)', () => {
    const open = ['a/x/index.ts', 'b/x/index.ts', 'a/y/index.ts', 'main.ts', 'a/main.ts'];
    const labels = open.map((path) => disambiguatedTabLabel(path, open, 'short'));
    expect(new Set(labels).size).toBe(labels.length);
  });
});
