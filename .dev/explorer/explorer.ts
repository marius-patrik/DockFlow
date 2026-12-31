/**
 * Frontier explorer over the abstract state graph (issue #1735, unit 1/4).
 *
 * The caller supplies seed states and a transition provider (in later
 * units: actions derived from the canonical registries, executed against
 * the live client). This core is pure graph accounting: it expands states
 * breadth- or depth-first, records every transition examined, and either
 * empties the frontier or names exactly what remains in it.
 *
 * Determinism: seeds are deduplicated and processed in canonical
 * serialisation order; each state's outgoing transitions are sorted by
 * (action id, target serialisation) before processing, so provider order
 * never changes the result. The same graph always yields the same visited
 * set, the same transition list, and the same certificate digest.
 *
 * Accounting vocabulary, used consistently everywhere:
 * - discovered: every distinct abstract state ever seen (seeds + targets).
 * - visited: discovered states that were expanded (provider queried).
 * - frontier: discovered states not yet expanded when exploration stopped.
 *   Frontier-empty means visited == discovered and the graph slice is
 *   fully explored; anything else is a named remainder, never a
 *   percentage.
 */
import { type AbstractState, canonicalState, fnv1a64Hex, hashState, serializeState } from './state';

/** One exercisable action in a state, optionally bound to a registry entry. */
export interface ExplorerAction {
  readonly id: string;
  readonly registryId?: string;
}

/** A candidate edge out of a state, as reported by the transition provider. */
export interface TransitionCandidate {
  readonly action: ExplorerAction;
  readonly to: AbstractState;
}

/** A transition the explorer examined, with canonical endpoint hashes. */
export interface Transition {
  readonly fromHash: string;
  readonly actionId: string;
  readonly registryId: string | null;
  readonly toHash: string;
  /** True when the target was already discovered (incl. self-loops). */
  readonly targetAlreadyDiscovered: boolean;
}

/**
 * Reports the actions available in a state and the abstract state each
 * one reaches. Must be a pure function of the state for the certificate
 * to mean anything; the explorer sorts its output, so order is free.
 */
export type TransitionProvider = (state: AbstractState) => Iterable<TransitionCandidate>;

export type ExplorationStrategy = 'bfs' | 'dfs';

export interface ExploreOptions {
  readonly strategy?: ExplorationStrategy;
  /**
   * Stop after expanding this many states, leaving the rest of the
   * frontier as the named remainder. Omit for exhaustive exploration.
   */
  readonly maxExpanded?: number;
}

export interface ExplorationResult {
  readonly strategy: ExplorationStrategy;
  /** Expanded states, sorted by canonical serialisation. */
  readonly visited: readonly AbstractState[];
  /** Discovered but unexpanded states, sorted by canonical serialisation. */
  readonly frontier: readonly AbstractState[];
  /** Every transition examined, in deterministic processing order. */
  readonly transitions: readonly Transition[];
  readonly discoveredCount: number;
  readonly visitedCount: number;
  readonly frontierCount: number;
  /** Action ids exercised at least once, sorted. */
  readonly exercisedActionIds: readonly string[];
  /** Registry entry ids exercised at least once, sorted. */
  readonly exercisedRegistryIds: readonly string[];
}

function compareStrings(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * Explore the abstract graph from `seeds`. Throws (fail-closed) on an
 * empty seed set, a malformed state/action, or a provider error: a
 * silently truncated exploration must never look like a proof.
 */
export function explore(
  seeds: Iterable<AbstractState>,
  provider: TransitionProvider,
  options: ExploreOptions = {},
): ExplorationResult {
  const strategy = options.strategy ?? 'bfs';
  const maxExpanded = options.maxExpanded;
  if (maxExpanded !== undefined && (!Number.isInteger(maxExpanded) || maxExpanded < 0)) {
    throw new Error(`explorer: maxExpanded must be a non-negative integer, got ${maxExpanded}`);
  }

  const discovered = new Map<string, AbstractState>();
  const queue: string[] = [];
  const seedSerialisations = [...seeds].map((seed) => {
    const canonical = canonicalState(seed);
    const serialised = serializeState(canonical);
    discovered.set(serialised, canonical);
    return serialised;
  });
  if (seedSerialisations.length === 0) {
    throw new Error('explorer: at least one seed state is required');
  }
  for (const serialised of [...new Set(seedSerialisations)].sort()) queue.push(serialised);

  const visitedSerialisations = new Set<string>();
  const transitions: Transition[] = [];
  const exercisedActionIds = new Set<string>();
  const exercisedRegistryIds = new Set<string>();

  while (queue.length > 0) {
    if (maxExpanded !== undefined && visitedSerialisations.size >= maxExpanded) break;
    const serialised = strategy === 'bfs' ? (queue.shift() as string) : (queue.pop() as string);
    if (visitedSerialisations.has(serialised)) continue;
    const state = discovered.get(serialised) as AbstractState;
    visitedSerialisations.add(serialised);

    const candidates = [...provider(state)].map((candidate) => {
      if (typeof candidate.action.id !== 'string' || candidate.action.id.length === 0) {
        throw new Error('explorer: action id must be a non-empty string');
      }
      const to = canonicalState(candidate.to);
      return { action: candidate.action, to, toSerialised: serializeState(to) };
    });
    candidates.sort(
      (a, b) =>
        compareStrings(a.action.id, b.action.id) || compareStrings(a.toSerialised, b.toSerialised),
    );

    const newlyDiscovered: string[] = [];
    for (const candidate of candidates) {
      const alreadyDiscovered = discovered.has(candidate.toSerialised);
      if (!alreadyDiscovered) {
        discovered.set(candidate.toSerialised, candidate.to);
        newlyDiscovered.push(candidate.toSerialised);
      }
      transitions.push({
        fromHash: hashState(state),
        actionId: candidate.action.id,
        registryId: candidate.action.registryId ?? null,
        toHash: hashState(candidate.to),
        targetAlreadyDiscovered: alreadyDiscovered,
      });
      exercisedActionIds.add(candidate.action.id);
      if (candidate.action.registryId !== undefined) {
        exercisedRegistryIds.add(candidate.action.registryId);
      }
    }
    // BFS appends in sorted order; DFS pushes reversed so the smallest
    // serialisation is popped (expanded) first. Either way the expansion
    // order is a pure function of the graph.
    if (strategy === 'bfs') queue.push(...newlyDiscovered);
    else queue.push(...newlyDiscovered.reverse());
  }

  const bySerialisation = (serialisations: Iterable<string>): AbstractState[] =>
    [...serialisations].sort().map((serialised) => discovered.get(serialised) as AbstractState);
  const frontierSerialisations = [...discovered.keys()].filter(
    (serialised) => !visitedSerialisations.has(serialised),
  );
  const visited = bySerialisation(visitedSerialisations);
  const frontier = bySerialisation(frontierSerialisations);
  return {
    strategy,
    visited,
    frontier,
    transitions,
    discoveredCount: discovered.size,
    visitedCount: visited.length,
    frontierCount: frontier.length,
    exercisedActionIds: [...exercisedActionIds].sort(),
    exercisedRegistryIds: [...exercisedRegistryIds].sort(),
  };
}

/** One named remainder entry: a frontier state exploration did not expand. */
export interface RemainderEntry {
  readonly hash: string;
  readonly panel: string;
  readonly profile: string;
  readonly state: AbstractState;
  readonly reason: 'budget-exhausted';
}

/**
 * The exploration certificate. Exactly two shapes: a frontier-empty proof
 * over the discovered slice, or a remainder naming every unexpanded
 * frontier state. There is deliberately no percentage or coverage-ratio
 * field: acceptance is frontier-empty or it is not acceptance.
 */
export type ExplorationCertificate =
  | {
      readonly kind: 'frontier-empty';
      readonly strategy: ExplorationStrategy;
      readonly visitedCount: number;
      readonly transitionCount: number;
      readonly visitedHashes: readonly string[];
      readonly digest: string;
    }
  | {
      readonly kind: 'remainder';
      readonly strategy: ExplorationStrategy;
      readonly visitedCount: number;
      readonly transitionCount: number;
      readonly remainder: readonly RemainderEntry[];
      readonly digest: string;
    };

function certificateDigest(result: ExplorationResult): string {
  const lines = [
    `strategy:${result.strategy}`,
    ...result.visited.map((state) => `visited:${serializeState(state)}`),
    ...result.frontier.map((state) => `frontier:${serializeState(state)}`),
    ...result.transitions.map(
      (transition) =>
        `transition:${transition.fromHash}:${transition.actionId}:${transition.registryId ?? ''}:${transition.toHash}`,
    ),
  ];
  return fnv1a64Hex(lines.join('\n'));
}

/** Build the certificate for an exploration result. */
export function certify(result: ExplorationResult): ExplorationCertificate {
  const digest = certificateDigest(result);
  if (result.frontierCount === 0) {
    return {
      kind: 'frontier-empty',
      strategy: result.strategy,
      visitedCount: result.visitedCount,
      transitionCount: result.transitions.length,
      visitedHashes: result.visited.map((state) => hashState(state)).sort(),
      digest,
    };
  }
  return {
    kind: 'remainder',
    strategy: result.strategy,
    visitedCount: result.visitedCount,
    transitionCount: result.transitions.length,
    remainder: result.frontier.map((state) => ({
      hash: hashState(state),
      panel: state.panel,
      profile: state.profile,
      state,
      reason: 'budget-exhausted' as const,
    })),
    digest,
  };
}
