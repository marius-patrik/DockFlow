/**
 * Live frontier exploration (issue #1735, integration unit): the
 * async counterpart of the pure core in `explorer.ts`. The core's
 * transition provider is synchronous; a live client is not, so this
 * module runs the same BFS accounting against a real page:
 *
 * - A state is reached by restoring the sandbox snapshot and
 *   replaying the action path that discovered it. Replay, not
 *   backtracking: destructive actions are allowed, so the only
 *   sound way back is snapshot + replay.
 * - Every action derived from the accessibility tree is executed;
 *   oracle events are judged per action. Findings are reported with
 *   the action path that produced them, ready for the shrinker.
 * - The result has the core's `ExplorationResult` shape, so
 *   `certify()` issues the same frontier-empty / remainder
 *   certificate. Budget exhaustion names the remainder; it never
 *   reads as coverage.
 */
import {
  certify,
  type ExplorationCertificate,
  type ExplorationResult,
  type Transition,
} from './explorer';
import type { OracleFinding } from './oracle';
import {
  deriveActions,
  type FlatA11yNode,
  type ExplorerAction as LiveAction,
  type SandboxSnapshotter,
  type SnapshotHandle,
} from './runner';
import { type AbstractState, canonicalState, hashState, serializeState } from './state';

export interface LivePageDriver {
  /** Restore-point world is already set; open the cell (panel/profile/data). */
  openCell(cell: { panel: string; profile: string; dataClass: string }): Promise<void>;
  /** Current accessibility tree, flattened. */
  a11yTree(): Promise<FlatA11yNode[]>;
  /** Execute one derived action. */
  perform(action: LiveAction): Promise<void>;
  /** Abstract state of the page right now. */
  abstractState(cell: {
    panel: string;
    profile: string;
    dataClass: string;
  }): Promise<AbstractState>;
  /** Oracle events since the last drain, judged by the caller. */
  drainFindings(): OracleFinding[];
}

export interface LiveFinding {
  readonly path: readonly string[];
  readonly finding: OracleFinding;
}

export interface LiveExploration {
  readonly result: ExplorationResult;
  readonly certificate: ExplorationCertificate;
  readonly findings: readonly LiveFinding[];
  readonly skipped: readonly { stateHash: string; role: string; name: string; reason: string }[];
}

export interface LiveExploreOptions {
  /** Stop after expanding this many states; remainder is named. */
  maxExpanded?: number;
  fillValues?: Partial<Record<string, string>>;
}

interface FrontierEntry {
  state: AbstractState;
  path: LiveAction[];
}

/**
 * Explore one cell (panel x profile x data class) to frontier-empty
 * or a named remainder. `sandbox`/`snapshot` are the restore point
 * every replay starts from; the snapshot is taken by the caller
 * after seeding the cell's data class.
 */
export async function exploreLiveCell(
  driver: LivePageDriver,
  sandbox: SandboxSnapshotter,
  snapshot: SnapshotHandle,
  cell: { panel: string; profile: string; dataClass: string },
  options: LiveExploreOptions = {},
): Promise<LiveExploration> {
  const maxExpanded = options.maxExpanded ?? Number.POSITIVE_INFINITY;
  const findings: LiveFinding[] = [];
  const skipped: LiveExploration['skipped'][number][] = [];
  const transitions: Transition[] = [];
  const exercisedActionIds = new Set<string>();
  const discovered = new Map<string, FrontierEntry>();
  const visited = new Map<string, AbstractState>();
  const queue: FrontierEntry[] = [];

  const replay = async (path: readonly LiveAction[]): Promise<void> => {
    await sandbox.restore(snapshot);
    if (!(await sandbox.verify(snapshot)))
      throw new Error(`explorer: sandbox verify failed before replay in ${cell.panel}`);
    await driver.openCell(cell);
    driver.drainFindings();
    for (const action of path) {
      await driver.perform(action);
      driver.drainFindings();
    }
  };

  await replay([]);
  const seed = canonicalState(await driver.abstractState(cell));
  discovered.set(serializeState(seed), { state: seed, path: [] });
  queue.push({ state: seed, path: [] });

  while (queue.length > 0 && visited.size < maxExpanded) {
    const entry = queue.shift() as FrontierEntry;
    const serialised = serializeState(entry.state);
    if (visited.has(serialised)) continue;
    visited.set(serialised, entry.state);

    await replay(entry.path);
    const tree = await driver.a11yTree();
    const derived = deriveActions(tree, {
      ...(options.fillValues ? { fillValues: options.fillValues } : {}),
    });
    for (const skip of derived.skipped)
      skipped.push({ stateHash: hashState(entry.state), ...skip });

    for (const action of derived.actions) {
      await replay(entry.path);
      await driver.perform(action);
      for (const finding of driver.drainFindings())
        findings.push({ path: [...entry.path.map((a) => a.id), action.id], finding });
      const target = canonicalState(await driver.abstractState(cell));
      const targetSerialised = serializeState(target);
      const alreadyDiscovered = discovered.has(targetSerialised);
      transitions.push({
        fromHash: hashState(entry.state),
        actionId: action.id,
        registryId: null,
        toHash: hashState(target),
        targetAlreadyDiscovered: alreadyDiscovered,
      });
      exercisedActionIds.add(action.id);
      if (!alreadyDiscovered) {
        const next: FrontierEntry = { state: target, path: [...entry.path, action] };
        discovered.set(targetSerialised, next);
        queue.push(next);
      }
    }
  }

  const frontier = queue
    .filter((entry) => !visited.has(serializeState(entry.state)))
    .map((entry) => entry.state)
    .sort((a, b) => (serializeState(a) < serializeState(b) ? -1 : 1));
  const visitedStates = [...visited.values()].sort((a, b) =>
    serializeState(a) < serializeState(b) ? -1 : 1,
  );
  const result: ExplorationResult = {
    strategy: 'bfs',
    visited: visitedStates,
    frontier,
    transitions,
    discoveredCount: discovered.size,
    visitedCount: visitedStates.length,
    frontierCount: frontier.length,
    exercisedActionIds: [...exercisedActionIds].sort(),
    exercisedRegistryIds: [],
  };
  return { result, certificate: certify(result), findings, skipped };
}
