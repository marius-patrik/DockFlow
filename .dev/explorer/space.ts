/**
 * The explorer's full abstract space (issue #1735, integration unit):
 * panel x profile x data class. Pure and dependency-free so
 * `.dev/scripts/ci-changes.ts` can import the shard plan in the
 * `changes` job, which runs without `bun install`.
 *
 * Panels and profiles are pinned copies of the canonical lists
 * (`PANEL_IDS`, `VISUAL_PROFILE_IDS`); unit tests pin them equal, the
 * same pattern `e2e-panels.ts` uses. Data classes are defined here:
 * no existing enumeration covers them. A data class is a seeding
 * obligation, not a label — the runner must seed it or fail by name.
 */
import { partitionShards, type Shard, type ShardCell } from './runner';

export const EXPLORER_PANELS = [
  'files',
  'git',
  'github',
  'flow',
  'data',
  'agent',
  'browser',
  'keychain',
  'document',
  'image',
  'slide',
  'sheet',
  'illustrator',
  'terminal',
  'problems',
  'remote',
  'blender',
  'kicad',
  'cad',
  'music',
  'video',
  'settings',
  'layout',
  'appearance',
] as const;

export const EXPLORER_PROFILES = [
  'dockflow',
  'vscode',
  'macos',
  'windows',
  'windows-xp',
  'claude',
  'chatgpt',
  'zed',
] as const;

/**
 * Data classes every panel/profile cell is explored under. `empty`
 * is the seeded e2e account with no user data; the rest are seeded
 * from the generation unit's descriptors by the runner.
 */
export const EXPLORER_DATA_CLASSES = ['empty', 'seeded', 'generated-files', 'git-states'] as const;

export type ExplorerPanel = (typeof EXPLORER_PANELS)[number];
export type ExplorerProfile = (typeof EXPLORER_PROFILES)[number];
export type ExplorerDataClass = (typeof EXPLORER_DATA_CLASSES)[number];

/** Full cross product, deterministic: profile, data class, panel. */
export function explorerCells(): ShardCell[] {
  const cells: ShardCell[] = [];
  for (const profile of EXPLORER_PROFILES)
    for (const dataClass of EXPLORER_DATA_CLASSES)
      for (const panel of EXPLORER_PANELS) cells.push({ panel, profile, dataClass });
  return cells;
}

/**
 * CI shard count for the full space. Derived, never hand-listed:
 * target at most ~48 cells per shard so cell work dominates the
 * per-job setup (deps, browser, database, server boot, seed).
 * Re-derive the target from measured per-cell cost after the first
 * full run; do not hardcode a runner count.
 */
export const EXPLORER_CELLS_PER_SHARD = 48;
export function explorerShardCount(cells: readonly ShardCell[] = explorerCells()): number {
  return Math.max(1, Math.ceil(cells.length / EXPLORER_CELLS_PER_SHARD));
}

/**
 * Partition cells into `count` shards by whole (profile, data class)
 * groups round-robin, so profile/data seeding happens once per group
 * per shard instead of once per cell. Groups are split only when
 * there are fewer groups than shards. Union is the full space, every
 * cell exactly once (unit-tested).
 */
export function explorerShards(count: number): Shard[] {
  const cells = explorerCells();
  const groups = new Map<string, ShardCell[]>();
  for (const cell of cells) {
    const key = `${cell.profile}\n${cell.dataClass}`;
    const group = groups.get(key) ?? [];
    group.push(cell);
    groups.set(key, group);
  }
  if (groups.size < count)
    return partitionShards(EXPLORER_PANELS, EXPLORER_PROFILES, EXPLORER_DATA_CLASSES, count);
  const shards: ShardCell[][] = Array.from({ length: count }, () => []);
  [...groups.values()].forEach((group, index) => {
    shards[index % count]?.push(...group);
  });
  return shards.map((shardCells, index) => ({ index, cells: shardCells }));
}

/** Parse `i/n` shard selectors (CI env), fail-closed on garbage. */
export function parseShardSelector(
  raw: string | undefined,
): { index: number; count: number } | null {
  if (!raw) return null;
  const match = /^(\d+)\/(\d+)$/.exec(raw);
  if (!match) throw new Error(`explorer: invalid shard selector "${raw}" (want i/n)`);
  const index = Number(match[1]);
  const count = Number(match[2]);
  if (count < 1 || index >= count)
    throw new Error(`explorer: shard selector "${raw}" out of range`);
  return { index, count };
}
