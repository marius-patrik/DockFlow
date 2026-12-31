import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { parseCss } from '../../scripts/css-rules';
import { tsStructure } from '../../scripts/ts-structure';

const root = path.resolve(import.meta.dir, '../../..');
const structure = (file: string) => tsStructure(readFileSync(path.join(root, file), 'utf8'));

describe('reserved space (CLS, UX §10)', () => {
  test('scroll containers reserve their gutter up front', () => {
    const sheet = parseCss(
      readFileSync(path.join(root, 'packages/client/src/scrollbars.css'), 'utf8'),
    );
    const gutter = sheet.rules.filter((rule) => rule.declarations['scrollbar-gutter']);
    expect(gutter.map((rule) => rule.declarations['scrollbar-gutter'])).toEqual(['stable']);
    expect(gutter[0]?.selectors).toEqual([
      'html',
      '.overflow-auto',
      '.overflow-y-auto',
      '.overflow-x-auto',
      '.overflow-scroll',
      '.overflow-y-scroll',
      '.overflow-x-scroll',
      '.xterm .xterm-viewport',
    ]);
  });

  test('chat markdown images reserve an aspect box before load', () => {
    expect(
      structure('plugins/agent/components/agent/markdown.tsx').stringLiterals.filter((literal) =>
        literal.includes('aspect-['),
      ),
    ).toEqual([
      'my-1 aspect-[4/3] max-h-80 w-full max-w-xl rounded-md border border-border object-contain',
    ]);
  });

  test('long lists adopt the shared engines', () => {
    const rows = structure('packages/client/src/components/database/rows-tab.tsx');
    expect(rows.imports).toContain('@/lib/perf/virtual-window:virtualWindow');
    expect(rows.calls).toContain('virtualWindow');
    for (const file of [
      'plugins/explorer/components/FileTreeNodes.tsx',
      'plugins/explorer/components/FileTree.tsx',
    ]) {
      const tree = structure(file);
      expect(tree.imports.some((entry) => entry.endsWith(':ChunkedRows'))).toBe(true);
      expect(tree.jsxTags).toContain('ChunkedRows');
    }
  });

  test('long tasks show honest progress, never a fabricated percent', () => {
    expect(structure('plugins/forge/components/RepoSelector.tsx').jsxTags).toContain(
      'LongWorkStatus',
    );
    for (const [file, progressImport] of [
      [
        'plugins/document/components/DocumentPanel.tsx',
        '@dockflow/lib/components/ui/progress:HonestProgress',
      ],
      [
        'plugins/music/components/MusicPanel/music-panel-sidebar.tsx',
        '@dockflow/lib/components/ui/progress:HonestProgress',
      ],
    ] as const) {
      const panel = structure(file);
      expect(panel.imports).toContain(progressImport);
      expect(panel.jsxTags).toContain('HonestProgress');
    }
  });

  test('failed Assistant send rolls back echo and restores the draft', () => {
    const view = structure('plugins/agent/components/agent/assistant-view.tsx');
    expect(view.calls).toContain('removeOptimisticMessage');
    expect(view.callArgs).toContain('setDraft(trimmed)');
  });
});
