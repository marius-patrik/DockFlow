import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { freemem, totalmem } from 'node:os';
import { join } from 'node:path';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import {
  normalizeWorkspaceState,
  performanceEstimate,
  type WorkspaceState,
} from '@dockflow/plugin-image/functions/image-workspace';

/**
 * Slice 12 server side: per-account workspace + preferences state
 * (§22/§23), persisted beside the account's image documents as
 * `_workspace.json` (excluded from the document list), plus the live
 * performance readout (host memory + document working set estimate).
 * All shaping/validation lives in the pure lib; this file is I/O only.
 */

const root = join(process.cwd(), 'data', 'image-docs');
const dirFor = (userId: string) => join(root, userId.replace(/[^\w-]/g, ''));
const stateFileFor = (userId: string) => join(dirFor(userId), '_workspace.json');

export async function loadWorkspaceState(userId: string): Promise<WorkspaceState> {
  try {
    return normalizeWorkspaceState(JSON.parse(await readFile(stateFileFor(userId), 'utf8')));
  } catch {
    return normalizeWorkspaceState(null);
  }
}

export async function saveWorkspaceState(
  userId: string,
  state: WorkspaceState,
): Promise<WorkspaceState> {
  const normalized = normalizeWorkspaceState(state);
  await mkdir(dirFor(userId), { recursive: true });
  await writeFile(stateFileFor(userId), JSON.stringify(normalized));
  return normalized;
}

export async function performanceReadout(
  userId: string,
  doc: { width: number; height: number; layerCount: number } | null,
) {
  const state = await loadWorkspaceState(userId);
  const prefs = state.preferences;
  const performance = prefs.performance ?? {};
  const historyCache = prefs.historyCache ?? {};
  const estimate = performanceEstimate({
    totalMemoryBytes: totalmem(),
    memoryUsagePercent: Number(performance.memoryUsagePercent ?? 70),
    width: doc?.width ?? 0,
    height: doc?.height ?? 0,
    layerCount: doc?.layerCount ?? 0,
    historyStates: Number(historyCache.historyStates ?? 50),
    cacheLevels: Number(historyCache.cacheLevels ?? 4),
    graphicsProcessor: performance.graphicsProcessor === true,
  });
  let scratchDiskBytes = 0;
  try {
    scratchDiskBytes = (await stat(dirFor(userId))).size;
  } catch (error) {
    ignoreCaughtError(
      'performance readout in image workspace',
      error,
      'absent or unreadable path is the expected probe outcome',
    );
    scratchDiskBytes = 0;
  }
  return {
    ...estimate,
    totalMemoryBytes: totalmem(),
    freeMemoryBytes: freemem(),
    scratchDisk: String(performance.scratchDisk ?? 'data'),
    scratchDiskBytes,
    cacheTileSizeKb: Number(historyCache.cacheTileSizeKb ?? 1024),
  };
}
