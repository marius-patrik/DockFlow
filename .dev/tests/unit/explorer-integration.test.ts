import { describe, expect, test } from 'bun:test';
import { PANEL_IDS } from '../../../packages/lib/src/panel-ids';
import { exploreLiveCell, type LivePageDriver } from '../../explorer/live';
import { createMemorySandbox, type ExplorerAction } from '../../explorer/runner';
import { createServerSandbox } from '../../explorer/sandbox-server';
import {
  EXPLORER_DATA_CLASSES,
  EXPLORER_PANELS,
  EXPLORER_PROFILES,
  explorerCells,
  explorerShardCount,
  explorerShards,
  parseShardSelector,
} from '../../explorer/space';
import { VISUAL_PROFILE_IDS } from '../../scripts/visual-regression';

describe('explorer space', () => {
  test('panels and profiles pin to the canonical lists', () => {
    expect([...EXPLORER_PANELS]).toEqual([...PANEL_IDS]);
    expect([...EXPLORER_PROFILES]).toEqual([...VISUAL_PROFILE_IDS]);
  });

  test('full space is the whole cross product, sharded exactly once', () => {
    const cells = explorerCells();
    expect(cells.length).toBe(
      EXPLORER_PANELS.length * EXPLORER_PROFILES.length * EXPLORER_DATA_CLASSES.length,
    );
    const count = explorerShardCount(cells);
    const shards = explorerShards(count);
    const union = shards.flatMap((shard) =>
      shard.cells.map((cell) => `${cell.panel}/${cell.profile}/${cell.dataClass}`),
    );
    expect(union.length).toBe(cells.length);
    expect(new Set(union).size).toBe(cells.length);
  });

  test('shard selector parses and fails closed', () => {
    expect(parseShardSelector(undefined)).toBeNull();
    expect(parseShardSelector('2/16')).toEqual({ index: 2, count: 16 });
    expect(() => parseShardSelector('16/16')).toThrow();
    expect(() => parseShardSelector('bogus')).toThrow();
  });
});

describe('live exploration', () => {
  test('frontier-empty over a fake two-state panel, replay restores each time', async () => {
    let dialogOpen = false;
    let restores = 0;
    const sandbox = createMemorySandbox({ dialogOpen: false });
    const counting = {
      ...sandbox,
      restore: async (handle: Parameters<typeof sandbox.restore>[0]) => {
        restores++;
        dialogOpen = false;
        await sandbox.restore(handle);
      },
    };
    const driver: LivePageDriver = {
      openCell: async () => {
        dialogOpen = false;
      },
      a11yTree: async () => [
        {
          role: 'button',
          name: dialogOpen ? 'Close' : 'Open',
          path: 'button',
          index: 0,
        },
      ],
      perform: async (action: ExplorerAction) => {
        dialogOpen = action.name === 'Open';
      },
      abstractState: async (cell) => ({
        panel: cell.panel,
        profile: cell.profile,
        contextKeys: {},
        dialogStack: dialogOpen ? ['dialog'] : [],
        focus: null,
        selection: [],
        dataClass: cell.dataClass,
        settingsClass: 'default',
        viewport: { width: 1600, height: 1000 },
      }),
      drainFindings: () => [],
    };
    const snapshot = await counting.snapshot('cell');
    const exploration = await exploreLiveCell(
      driver,
      counting,
      snapshot,
      { panel: 'problems', profile: 'dockflow', dataClass: 'empty' },
      {},
    );
    expect(exploration.certificate.kind).toBe('frontier-empty');
    expect(exploration.result.visitedCount).toBe(2);
    expect(exploration.findings).toEqual([]);
    expect(restores).toBeGreaterThan(2);
  });

  test('budget exhaustion names the remainder, never coverage', async () => {
    const sandbox = createMemorySandbox({});
    const driver: LivePageDriver = {
      openCell: async () => undefined,
      a11yTree: async () => [{ role: 'button', name: 'More', path: 'button', index: 0 }],
      perform: async () => undefined,
      abstractState: async (cell) => ({
        panel: cell.panel,
        profile: cell.profile,
        contextKeys: { depth: Math.random() },
        dialogStack: [],
        focus: null,
        selection: [],
        dataClass: cell.dataClass,
        settingsClass: 'default',
        viewport: { width: 1600, height: 1000 },
      }),
      drainFindings: () => [],
    };
    const snapshot = await sandbox.snapshot('cell');
    const exploration = await exploreLiveCell(
      driver,
      sandbox,
      snapshot,
      { panel: 'problems', profile: 'dockflow', dataClass: 'empty' },
      { maxExpanded: 2 },
    );
    expect(exploration.certificate.kind).toBe('remainder');
    if (exploration.certificate.kind === 'remainder')
      expect(exploration.certificate.remainder.length).toBeGreaterThan(0);
  });
});

describe('server sandbox', () => {
  test('fails closed without DATABASE_URL when required', () => {
    expect(() =>
      createServerSandbox({ snapshotDir: '/tmp/explorer-sandbox-test', requireDatabase: true }),
    ).toThrow(/DATABASE_URL/);
  });

  test('files snapshot/restore/verify round-trips', async () => {
    const { mkdtempSync, readFileSync, writeFileSync } = await import('node:fs');
    const { tmpdir } = await import('node:os');
    const path = await import('node:path');
    const root = mkdtempSync(path.join(tmpdir(), 'explorer-sandbox-'));
    const filesDir = path.join(root, 'files');
    const { mkdirSync } = await import('node:fs');
    mkdirSync(filesDir, { recursive: true });
    writeFileSync(path.join(filesDir, 'a.txt'), 'before');
    const sandbox = createServerSandbox({
      filesDir,
      snapshotDir: path.join(root, 'snapshots'),
      requireDatabase: false,
    });
    const handle = await sandbox.snapshot('cell');
    writeFileSync(path.join(filesDir, 'a.txt'), 'after');
    await sandbox.restore(handle);
    expect(readFileSync(path.join(filesDir, 'a.txt'), 'utf8')).toBe('before');
    expect(await sandbox.verify(handle)).toBe(true);
    await sandbox.discard(handle);
    expect(await sandbox.verify(handle)).toBe(false);
  });
});

describe('aria snapshot parser', () => {
  test('parses roles, names, attrs, nesting; fails closed on garbage', async () => {
    const { parseAriaSnapshot } = await import('../../explorer/aria-snapshot');
    const tree = parseAriaSnapshot(
      [
        '- generic:',
        '  - button "Open"',
        '  - button "Close" [disabled]',
        '  - checkbox "Done" [checked]',
        '  - textbox "Search"',
        '  - text: hello',
      ].join('\n'),
    );
    expect(tree?.children?.map((node) => `${node.role}:${node.name ?? ''}`)).toEqual([
      'button:Open',
      'button:Close',
      'checkbox:Done',
      'textbox:Search',
      'text:hello',
    ]);
    expect(tree?.children?.[1]?.disabled).toBe(true);
    expect(tree?.children?.[2]?.checked).toBe(true);
    expect(() => parseAriaSnapshot('not yaml at all')).toThrow(/unparseable/);
    expect(parseAriaSnapshot('')).toBeNull();
  });
});
