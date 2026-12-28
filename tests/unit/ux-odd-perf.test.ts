import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { expandVirtualWindow } from '../../src/lib/perf/expand-virtual-window';
import { virtualWindow } from '../../src/lib/perf/virtual-window';

const root = path.resolve(import.meta.dir, '../..');
const read = (file: string) => readFileSync(path.join(root, file), 'utf8');

describe('expandVirtualWindow (DB grid pinned row, UX §10)', () => {
  const win = virtualWindow({
    scrollTop: 37 * 200,
    viewportHeight: 370,
    rowHeight: 37,
    count: 500,
  });

  test('the editing row stays mounted when scrolled past', () => {
    const expanded = expandVirtualWindow(win, 3, 37, 500);
    expect(expanded.start).toBe(3);
    expect(expanded.end).toBe(win.end);
    expect(expanded.offsetTop).toBe(3 * 37);
  });

  test('a pinned row inside the window changes nothing', () => {
    expect(expandVirtualWindow(win, win.start + 1, 37, 500)).toBe(win);
    expect(expandVirtualWindow(win, null, 37, 500)).toBe(win);
    expect(expandVirtualWindow(win, 9999, 37, 500)).toBe(win);
  });
});

describe('reserved space (CLS, UX §10)', () => {
  test('scroll containers reserve their gutter up front', () => {
    expect(read('src/scrollbars.css')).toContain('scrollbar-gutter: stable');
  });

  test('chat markdown images reserve an aspect box before load', () => {
    expect(read('src/components/agent/markdown.tsx')).toContain('aspect-video');
  });

  test('long lists adopt the shared engines', () => {
    expect(read('src/components/database/rows-tab.tsx')).toContain('virtualWindow(');
    expect(read('src/components/FileTreeNodes.tsx')).toContain('ChunkedEntryList');
    expect(read('src/components/FileTree.tsx')).toContain('ChunkedEntryList');
  });

  test('long tasks show honest progress, never a fabricated percent', () => {
    expect(read('src/components/RepoSelector.tsx')).toContain('HonestProgress');
    expect(read('src/panels/DocumentPanel.tsx')).toContain('HonestProgress');
    expect(read('src/panels/MusicPanel/music-panel-sidebar.tsx')).toContain('HonestProgress');
  });
});
