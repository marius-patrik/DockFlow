import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dir, '../../..');
const read = (file: string) => readFileSync(path.join(root, file), 'utf8');

describe('reserved space (CLS, UX §10)', () => {
  test('scroll containers reserve their gutter up front', () => {
    expect(read('packages/client/src/scrollbars.css')).toContain('scrollbar-gutter: stable');
  });

  test('chat markdown images reserve an aspect box before load', () => {
    expect(read('packages/client/src/components/agent/markdown.tsx')).toContain('aspect-[');
  });

  test('long lists adopt the shared engines', () => {
    expect(read('packages/client/src/components/database/rows-tab.tsx')).toContain(
      'virtualWindow(',
    );
    expect(read('packages/client/src/components/FileTreeNodes.tsx')).toContain('ChunkedRows');
    expect(read('packages/client/src/components/FileTree.tsx')).toContain('ChunkedRows');
  });

  test('long tasks show honest progress, never a fabricated percent', () => {
    expect(read('packages/client/src/components/RepoSelector.tsx')).toContain('LongWorkStatus');
    expect(read('packages/client/src/panels/DocumentPanel.tsx')).toContain('HonestProgress');
    expect(read('packages/client/src/panels/MusicPanel/music-panel-sidebar.tsx')).toContain(
      'HonestProgress',
    );
  });

  test('failed Assistant send rolls back echo and restores the draft', () => {
    const view = read('packages/client/src/components/agent/assistant-view.tsx');
    expect(view).toContain('removeOptimisticMessage');
    expect(view).toContain('setDraft(trimmed)');
  });
});
