import { describe, expect, test } from 'bun:test';
import { featureReachabilityOrphans } from '../../src/lib/discoverability/feature-reachability-orphans';
import { panelCatalogueIds } from '../../src/lib/discoverability/panel-catalogue-ids';
import { PANEL_IDS } from '../../src/lib/layout/panel-ids';
import { buildSwitcherEntries } from '../../src/lib/switcher/build-switcher-entries';
import { mergeRecentEntity } from '../../src/lib/switcher/merge-recent-entity';

const base = {
  openIds: ['files', 'editor:docs/a.md', 'agent'],
  mru: ['agent', 'editor:docs/a.md', 'files'],
  activeId: 'agent',
  favourites: [] as string[],
  recentFiles: ['docs/a.md', 'diagrams/flow.mmd', 'notes/todo.md'],
  conversations: [{ id: 7, title: 'Plan the launch' }],
  recentEntities: [
    { kind: 'table' as const, id: 'public.tasks', label: 'tasks', at: 2 },
    { kind: 'site' as const, id: 'https://example.com/docs', label: 'Docs', at: 1 },
  ],
  panelIds: [...PANEL_IDS],
};

describe('buildSwitcherEntries', () => {
  test('open panels in MRU order, then closed files/chats/tables/sites', () => {
    const entries = buildSwitcherEntries(base);
    expect(entries.map((entry) => entry.key)).toEqual([
      'editor:docs/a.md',
      'files',
      'file:diagrams/flow.mmd',
      'file:notes/todo.md',
      'conversation:7',
      'table:public.tasks',
      'site:https://example.com/docs',
    ]);
    // The open file does not repeat as a closed recent; kinds label rows.
    expect(entries.map((entry) => entry.kind)).toEqual([
      'panel',
      'panel',
      'file',
      'file',
      'conversation',
      'table',
      'site',
    ]);
    expect(entries[2]?.label).toBe('flow.mmd');
    expect(entries[2]?.detail).toBe('diagrams');
  });

  test('favourites pin first open or closed, closed favourite panel reopens', () => {
    const entries = buildSwitcherEntries({
      ...base,
      favourites: ['table:public.tasks', 'data', 'files', 'agent'],
    });
    expect(entries.slice(0, 3).map((entry) => entry.key)).toEqual([
      'table:public.tasks',
      'data',
      'files',
    ]);
    expect(entries[1]).toMatchObject({ kind: 'panel', open: false });
    // Active favourite drops out; no key repeats.
    const keys = entries.map((entry) => entry.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys).not.toContain('agent');
  });
});

describe('mergeRecentEntity', () => {
  test('newest first, deduped by kind+id, capped', () => {
    const merged = mergeRecentEntity(
      [
        { kind: 'site', id: 'https://a.example', label: 'A', at: 1 },
        { kind: 'table', id: 'public.t', label: 't', at: 1 },
      ],
      { kind: 'site', id: 'https://a.example', label: 'A again', at: 2 },
      2,
    );
    expect(merged).toEqual([
      { kind: 'site', id: 'https://a.example', label: 'A again', at: 2 },
      { kind: 'table', id: 'public.t', label: 't', at: 1 },
    ]);
  });
});

describe('featureReachabilityOrphans', () => {
  test('names the missing legs per feature', () => {
    expect(
      featureReachabilityOrphans({
        featureIds: ['files', 'data', 'agent'],
        visibleIds: ['files', 'data'],
        paletteIds: ['files', 'agent'],
        contextIds: ['files'],
      }),
    ).toEqual(['data:palette+context', 'agent:visible+context']);
  });

  test('every catalogue panel is reachable visible + palette + context', () => {
    // All three surfaces enumerate panelCatalogueIds(): the tab-group
    // "+" menu, the command palette and View → Panels in the context
    // menu, so the legs are the catalogue itself.
    const catalogue = panelCatalogueIds();
    expect(catalogue).toEqual([...PANEL_IDS]);
    expect(
      featureReachabilityOrphans({
        featureIds: catalogue,
        visibleIds: catalogue,
        paletteIds: catalogue,
        contextIds: catalogue,
      }),
    ).toEqual([]);
    expect(catalogue.length).toBeGreaterThanOrEqual(24);
  });
});
