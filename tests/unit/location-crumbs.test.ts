import { describe, expect, test } from 'bun:test';
import { resolveLocationCrumbs } from '@/lib/location/resolve-location-crumbs';

describe('resolveLocationCrumbs', () => {
  test('workspace then panel, panel current and focusable', () => {
    expect(
      resolveLocationCrumbs({
        workspace: 'dockflow',
        panelId: 'database',
        panelTitle: 'Database',
        filePath: null,
      }),
    ).toEqual([
      { id: 'workspace', kind: 'workspace', label: 'dockflow', target: 'palette', current: false },
      { id: 'panel:database', kind: 'panel', label: 'Database', target: 'database', current: true },
    ]);
  });

  test('open file shows path segments instead of repeating the file name', () => {
    const crumbs = resolveLocationCrumbs({
      workspace: 'dockflow',
      panelId: 'editor:src/lib/layout.ts',
      panelTitle: 'layout.ts',
      filePath: 'src/lib/layout.ts',
    });
    expect(crumbs.map((crumb) => crumb.label)).toEqual(['dockflow', 'src', 'lib', 'layout.ts']);
    expect(crumbs.map((crumb) => crumb.target)).toEqual([
      'palette',
      'files',
      'files',
      'editor:src/lib/layout.ts',
    ]);
    expect(crumbs.filter((crumb) => crumb.current)).toHaveLength(1);
    expect(crumbs.at(-1)?.current).toBe(true);
  });

  test('database panel trail extends to the selected schema.table', () => {
    const crumbs = resolveLocationCrumbs({
      workspace: 'dockflow',
      panelId: 'data',
      panelTitle: 'Database',
      filePath: null,
      databaseTable: { schema: 'public', table: 'users' },
    });
    expect(crumbs.map((crumb) => crumb.label)).toEqual(['dockflow', 'Database', 'public.users']);
    expect(crumbs.map((crumb) => crumb.kind)).toEqual(['workspace', 'panel', 'table']);
    expect(crumbs.filter((crumb) => crumb.current)).toHaveLength(1);
    expect(crumbs.at(-1)).toMatchObject({ target: 'data', current: true });
    expect(crumbs[1]?.current).toBe(false);
  });

  test('no active panel leaves the workspace as the current location', () => {
    expect(
      resolveLocationCrumbs({
        workspace: 'dockflow',
        panelId: null,
        panelTitle: null,
        filePath: null,
      }),
    ).toEqual([
      { id: 'workspace', kind: 'workspace', label: 'dockflow', target: 'palette', current: true },
    ]);
  });
});
