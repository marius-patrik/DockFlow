import { describe, expect, test } from 'bun:test';
import { buildFaviconSvg } from '../../src/lib/window-title/build-favicon-svg';
import { buildWindowTitle } from '../../src/lib/window-title/build-window-title';
import { countDirtyFiles } from '../../src/lib/window-title/count-dirty-files';

describe('window title', () => {
  test('panel, workspace, app — dirty dot only when unsaved', () => {
    expect(
      buildWindowTitle({ panelTitle: 'App.tsx', workspaceLabel: 'dockflow', dirtyCount: 0 }),
    ).toBe('App.tsx — dockflow — Dockflow');
    expect(
      buildWindowTitle({ panelTitle: 'App.tsx', workspaceLabel: 'dockflow', dirtyCount: 2 }),
    ).toBe('● App.tsx — dockflow — Dockflow');
  });

  test('empty and duplicate segments drop out', () => {
    expect(buildWindowTitle({ panelTitle: null, workspaceLabel: null, dirtyCount: 0 })).toBe(
      'Dockflow',
    );
    expect(buildWindowTitle({ panelTitle: '  ', workspaceLabel: 'dockflow', dirtyCount: 0 })).toBe(
      'dockflow — Dockflow',
    );
    expect(
      buildWindowTitle({ panelTitle: 'Dockflow', workspaceLabel: 'Dockflow', dirtyCount: 0 }),
    ).toBe('Dockflow');
  });

  test('dirty counting ignores cleared flags', () => {
    expect(countDirtyFiles({})).toBe(0);
    expect(countDirtyFiles({ 'a.ts': true, 'b.ts': false, 'c.ts': true })).toBe(2);
  });

  test('favicon carries the dirty dot and escapes theme colours', () => {
    const clean = decodeURIComponent(buildFaviconSvg(false, '#111', '#eee'));
    const dirty = decodeURIComponent(buildFaviconSvg(true, '#111', '#eee'));
    expect(clean).not.toContain('<circle');
    expect(dirty).toContain('<circle');
    expect(dirty).toContain('fill="#111"');
    const hostile = decodeURIComponent(buildFaviconSvg(false, '"><script>', '#eee'));
    expect(hostile).not.toContain('<script>');
    expect(buildFaviconSvg(false, '', '')).toContain(encodeURIComponent('#181818'));
  });
});
