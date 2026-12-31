/**
 * Explorer runner slice (issue #1735, unit 4/4): the boundary between the
 * pure explorer core/oracle and a real browser + server sandbox.
 *
 * What lives here:
 * - Accessibility-tree introspection: flatten a Playwright accessibility
 *   snapshot and derive the executable actions available in a state.
 *   Derivation is pure and deterministic; skipped controls are reported
 *   with reasons, never silently dropped.
 * - Oracle wiring: adapt Playwright page events (console, pageerror,
 *   response, requestfailed) plus an injected unhandledrejection capture
 *   into `OracleEvent`s for `oracle.ts`. Playwright is an external test
 *   tool in this repo (see .dev/scripts/client-smoke.ts), not a dependency,
 *   so the page is a structural interface — unit tests drive a fake page.
 * - Snapshot/restore interface for the disposable server sandbox, with a
 *   fail-closed restore-and-verify helper and an in-memory reference
 *   implementation for tests/local runs.
 * - Shard partitioning (panel x profile x data class) and the
 *   work-stealing frontier queue. Both pure logic, fully unit-tested;
 *   transport between runner processes is the integrator's concern.
 */

import { type A11yNodeInfo, INTERACTIVE_ROLES, type OracleEvent } from './oracle';

// ---------------------------------------------------------------------------
// Accessibility-tree introspection and action derivation
// ---------------------------------------------------------------------------

/** Playwright `page.accessibility.snapshot()` node shape (subset we read). */
export interface A11ySnapshotNode {
  role: string;
  name?: string;
  value?: string | number;
  disabled?: boolean;
  checked?: boolean | 'mixed';
  expanded?: boolean;
  selected?: boolean;
  children?: A11ySnapshotNode[];
}

export interface FlatA11yNode extends A11yNodeInfo {
  /** Index in document order; stable within one snapshot. */
  index: number;
  value?: string | number;
  checked?: boolean | 'mixed';
  expanded?: boolean;
  selected?: boolean;
}

/**
 * Flatten the snapshot tree in document order, recording each node's role
 * path (`main > navigation > button "Save"`) so findings and actions can
 * name where an element lives. `generic`/`none` wrappers are kept in the
 * path but, being non-interactive, derive no actions.
 */
export function flattenA11yTree(root: A11ySnapshotNode | null): FlatA11yNode[] {
  const flat: FlatA11yNode[] = [];
  const walk = (node: A11ySnapshotNode, parentPath: string) => {
    const label = node.name?.trim() ? `${node.role} "${node.name.trim()}"` : node.role;
    const path = parentPath ? `${parentPath} > ${label}` : label;
    flat.push({
      index: flat.length,
      role: node.role,
      ...(node.name !== undefined ? { name: node.name } : {}),
      ...(node.disabled !== undefined ? { disabled: node.disabled } : {}),
      ...(node.value !== undefined ? { value: node.value } : {}),
      ...(node.checked !== undefined ? { checked: node.checked } : {}),
      ...(node.expanded !== undefined ? { expanded: node.expanded } : {}),
      ...(node.selected !== undefined ? { selected: node.selected } : {}),
      path,
    });
    for (const child of node.children ?? []) walk(child, path);
  };
  if (root) walk(root, '');
  return flat;
}

export type ExplorerActionKind = 'click' | 'fill' | 'press-key';

export interface ExplorerAction {
  /**
   * Deterministic identity within a state: kind + role + accessible name +
   * occurrence index among identical (role, name) elements. The runner
   * resolves it back to a locator with `getByRole(role, {name}).nth(nth)`.
   */
  id: string;
  kind: ExplorerActionKind;
  role: string;
  name: string;
  nth: number;
  /** For fill actions: the value to enter (from the generation unit). */
  fillValue?: string;
  /** For press-key actions: the key, e.g. 'ArrowRight' on a slider. */
  key?: string;
  path: string;
}

export interface SkippedControl {
  role: string;
  name: string;
  path: string;
  reason: string;
}

export interface DerivedActions {
  actions: ExplorerAction[];
  skipped: SkippedControl[];
}

/**
 * How each interactive role is exercised. Text-entry roles are filled
 * (value supplied by the caller's equivalence classes); sliders are nudged
 * by keyboard, which is also their accessible operation; everything else
 * interactive is clicked. A role in INTERACTIVE_ROLES with no entry here
 * is a derivation bug and throws, rather than silently not exploring it.
 */
const ACTION_KIND_BY_ROLE: Record<string, ExplorerActionKind> = {
  button: 'click',
  link: 'click',
  checkbox: 'click',
  radio: 'click',
  switch: 'click',
  combobox: 'click',
  listbox: 'click',
  menuitem: 'click',
  menuitemcheckbox: 'click',
  menuitemradio: 'click',
  option: 'click',
  tab: 'click',
  treeitem: 'click',
  textbox: 'fill',
  searchbox: 'fill',
  spinbutton: 'fill',
  slider: 'press-key',
};

export interface DeriveActionsOptions {
  /**
   * Fill values by role, from the generation unit's equivalence classes.
   * A fill role with no supplied value is skipped with a named reason —
   * inventing input here would duplicate the generation unit's job.
   */
  fillValues?: Partial<Record<string, string>>;
}

/**
 * Derive every executable action in a state from its flattened a11y tree.
 * All actions are allowed in the disposable sandbox (issue #1735) — there
 * is no safe-click classification here; destructive actions are explored
 * and the sandbox is restored. Disabled controls are skipped with a
 * reason (they are unreachable in this state, which the core records).
 * Unnamed interactive elements still derive an action (role + nth): the
 * missing name is an oracle finding, not a reason to skip the element.
 */
export function deriveActions(
  nodes: FlatA11yNode[],
  options: DeriveActionsOptions = {},
): DerivedActions {
  const actions: ExplorerAction[] = [];
  const skipped: SkippedControl[] = [];
  const occurrence = new Map<string, number>();
  for (const node of nodes) {
    if (!INTERACTIVE_ROLES.has(node.role) || node.hidden) continue;
    const name = (node.name ?? '').trim();
    const occurrenceKey = `${node.role}\n${name}`;
    const nth = occurrence.get(occurrenceKey) ?? 0;
    occurrence.set(occurrenceKey, nth + 1);
    const path = node.path ?? node.role;
    if (node.disabled) {
      skipped.push({ role: node.role, name, path, reason: 'disabled in this state' });
      continue;
    }
    const kind = ACTION_KIND_BY_ROLE[node.role];
    if (!kind) throw new Error(`runner: interactive role "${node.role}" has no action derivation`);
    if (kind === 'fill' && options.fillValues?.[node.role] === undefined) {
      skipped.push({
        role: node.role,
        name,
        path,
        reason: `no fill value supplied for role "${node.role}"`,
      });
      continue;
    }
    actions.push({
      id: `${kind}:${node.role}:${name}#${nth}`,
      kind,
      role: node.role,
      name,
      nth,
      ...(kind === 'fill' ? { fillValue: options.fillValues?.[node.role] as string } : {}),
      ...(kind === 'press-key' ? { key: 'ArrowRight' } : {}),
      path,
    });
  }
  return { actions, skipped };
}

// ---------------------------------------------------------------------------
// Oracle wiring over a structural Playwright page
// ---------------------------------------------------------------------------

export interface ExplorerConsoleMessage {
  type(): string;
  text(): string;
  location(): { url: string; lineNumber: number; columnNumber: number };
}

export interface ExplorerResponse {
  url(): string;
  status(): number;
  request(): { method(): string };
  text(): Promise<string>;
}

export interface ExplorerRequest {
  url(): string;
  method(): string;
  failure(): { errorText: string } | null;
}

/**
 * Structural subset of a Playwright Page. The real page satisfies this;
 * tests supply a fake. `addInitScript` + `exposeFunction` carry the
 * unhandledrejection capture, which Playwright has no native event for.
 */
export interface ExplorerPage {
  on(event: 'console', handler: (message: ExplorerConsoleMessage) => void): void;
  on(event: 'pageerror', handler: (error: Error) => void): void;
  on(event: 'response', handler: (response: ExplorerResponse) => void): void;
  on(event: 'requestfailed', handler: (request: ExplorerRequest) => void): void;
  accessibility: { snapshot(): Promise<A11ySnapshotNode | null> };
  addInitScript(script: string): Promise<void>;
  exposeFunction(name: string, callback: (payload: string) => void): Promise<void>;
  evaluate<T>(fn: () => T): Promise<T>;
}

/**
 * Injected before any app code runs: forwards unhandled promise rejections
 * to the runner. Installed via addInitScript so it survives navigations
 * and is present before the app can reject anything.
 */
export const UNHANDLED_REJECTION_INIT_SCRIPT = `
window.addEventListener('unhandledrejection', (event) => {
  const reason = event.reason;
  const payload = JSON.stringify({
    reason: reason instanceof Error ? reason.message : String(reason),
    stack: reason instanceof Error ? reason.stack : undefined,
  });
  if (typeof window.__explorerUnhandledRejection === 'function') {
    window.__explorerUnhandledRejection(payload);
  }
});
`;

export interface OracleCapture {
  /** Events captured since the last drain, in arrival order. */
  drain(): OracleEvent[];
  /** Resolves when in-flight response-body reads have settled. */
  settled(): Promise<void>;
}

/**
 * Wire a page's events into an oracle event sink. Response bodies are read
 * only for tRPC URLs (the oracle needs the payload; reading every body
 * would slow exploration and the oracle judges other responses by status).
 * A body read that fails is reported as a synthetic malformed payload via
 * an empty body, so the oracle fails closed instead of passing blind.
 */
export function attachOracleCapture(
  page: ExplorerPage,
  options: { trpcPathPrefix?: string } = {},
): OracleCapture {
  const trpcPrefix = options.trpcPathPrefix ?? '/api/trpc';
  const events: OracleEvent[] = [];
  const pendingBodies = new Set<Promise<void>>();

  page.on('console', (message) => {
    const location = message.location();
    events.push({
      kind: 'console',
      level: message.type(),
      text: message.text(),
      ...(location.url
        ? { location: `${location.url}:${location.lineNumber}:${location.columnNumber}` }
        : {}),
    });
  });
  page.on('pageerror', (error) => {
    events.push({
      kind: 'pageerror',
      message: error.message,
      ...(error.stack ? { stack: error.stack } : {}),
    });
  });
  page.on('response', (response) => {
    const url = response.url();
    let path = url;
    try {
      path = new URL(url).pathname;
    } catch {
      // Keep the raw URL as the path; the oracle parses defensively too.
    }
    const base = {
      kind: 'response' as const,
      url,
      status: response.status(),
      method: response.request().method(),
    };
    if (path !== trpcPrefix && !path.startsWith(`${trpcPrefix}/`)) {
      events.push(base);
      return;
    }
    const read = response
      .text()
      .then((bodyText) => {
        events.push({ ...base, bodyText });
      })
      .catch(() => {
        events.push({ ...base, bodyText: '' });
      })
      .finally(() => {
        pendingBodies.delete(read);
      });
    pendingBodies.add(read);
  });
  page.on('requestfailed', (request) => {
    events.push({
      kind: 'requestfailed',
      url: request.url(),
      failureText: request.failure()?.errorText ?? 'failed',
      method: request.method(),
    });
  });

  return {
    drain: () => events.splice(0, events.length),
    settled: async () => {
      while (pendingBodies.size > 0) await Promise.all([...pendingBodies]);
    },
  };
}

/**
 * Install the unhandledrejection capture. Must run before navigation.
 * The exposed function must be registered before the init script can fire,
 * so both are awaited here in that order.
 */
export async function installUnhandledRejectionCapture(
  page: ExplorerPage,
  sink: (event: OracleEvent) => void,
): Promise<void> {
  await page.exposeFunction('__explorerUnhandledRejection', (payload: string) => {
    try {
      const parsed = JSON.parse(payload) as { reason?: string; stack?: string };
      sink({
        kind: 'unhandledrejection',
        reason: parsed.reason ?? payload,
        ...(parsed.stack ? { stack: parsed.stack } : {}),
      });
    } catch {
      sink({ kind: 'unhandledrejection', reason: payload });
    }
  });
  await page.addInitScript(UNHANDLED_REJECTION_INIT_SCRIPT);
}

/** Current accessibility tree of the page, flattened for the oracle/core. */
export async function introspectA11yTree(page: ExplorerPage): Promise<FlatA11yNode[]> {
  return flattenA11yTree(await page.accessibility.snapshot());
}

// ---------------------------------------------------------------------------
// Sandbox snapshot / restore
// ---------------------------------------------------------------------------

export interface SnapshotHandle {
  id: string;
  label: string;
  createdAt: number;
}

/**
 * Disposable-sandbox contract. The server implementation (integrator's
 * slice) snapshots the sandbox database + files + browser storage
 * (Playwright storageState) and restores them atomically enough that the
 * next state starts from exactly the snapshotted world. `verify` is the
 * health check run after every restore: exploration must never continue
 * on a half-restored sandbox and report findings against corrupt state.
 */
export interface SandboxSnapshotter {
  snapshot(label: string): Promise<SnapshotHandle>;
  restore(handle: SnapshotHandle): Promise<void>;
  discard(handle: SnapshotHandle): Promise<void>;
  /** True when the sandbox is healthy and matches the restored snapshot. */
  verify(handle: SnapshotHandle): Promise<boolean>;
}

/**
 * Run `fn` against the sandbox, then restore the snapshot and verify —
 * always, including when `fn` throws. A failed restore/verify throws a
 * distinct error (chaining the original), because continuing exploration
 * after a failed restore would attribute corrupt-state findings to the app.
 */
export async function withRestoredSnapshot<T>(
  sandbox: SandboxSnapshotter,
  handle: SnapshotHandle,
  fn: () => Promise<T>,
): Promise<T> {
  let result: T;
  try {
    result = await fn();
  } catch (error) {
    await restoreAndVerify(sandbox, handle, error);
    throw error;
  }
  await restoreAndVerify(sandbox, handle, undefined);
  return result;
}

async function restoreAndVerify(
  sandbox: SandboxSnapshotter,
  handle: SnapshotHandle,
  originalError: unknown,
): Promise<void> {
  try {
    await sandbox.restore(handle);
    if (!(await sandbox.verify(handle)))
      throw new Error(`sandbox verify failed after restoring snapshot "${handle.label}"`);
  } catch (restoreError) {
    throw new Error(
      `sandbox restore failed for snapshot "${handle.label}": ${String(restoreError)}` +
        (originalError ? ` (original error: ${String(originalError)})` : ''),
      { cause: restoreError },
    );
  }
}

/**
 * In-memory reference sandbox: deep-clones a state object on snapshot and
 * restore. For unit tests and local dry runs of the explorer core; the
 * server sandbox implements the same interface over Postgres/files/browser.
 */
export function createMemorySandbox<S extends object>(
  initialState: S,
): SandboxSnapshotter & { state(): S } {
  let current = structuredClone(initialState);
  const snapshots = new Map<string, S>();
  let counter = 0;
  return {
    state: () => current,
    snapshot: async (label) => {
      const handle = { id: `memory-${++counter}`, label, createdAt: Date.now() };
      snapshots.set(handle.id, structuredClone(current));
      return handle;
    },
    restore: async (handle) => {
      const snapshot = snapshots.get(handle.id);
      if (!snapshot) throw new Error(`unknown snapshot "${handle.id}"`);
      current = structuredClone(snapshot);
    },
    discard: async (handle) => {
      snapshots.delete(handle.id);
    },
    verify: async (handle) => {
      const snapshot = snapshots.get(handle.id);
      return snapshot !== undefined && JSON.stringify(current) === JSON.stringify(snapshot);
    },
  };
}

// ---------------------------------------------------------------------------
// Shard partitioning: panel x profile x data class
// ---------------------------------------------------------------------------

export interface ShardCell {
  panel: string;
  profile: string;
  dataClass: string;
}

export interface Shard {
  index: number;
  cells: ShardCell[];
}

export function shardCellKey(cell: ShardCell): string {
  return `${cell.panel}|${cell.profile}|${cell.dataClass}`;
}

/**
 * Partition the full panel x profile x data-class space across shards.
 * Deterministic (axes sorted, cells dealt round-robin so neighbouring
 * cells land on different shards and a slow panel cannot strand one
 * shard), balanced (sizes differ by at most one), and total: every cell
 * appears in exactly one shard — the union of shard certificates is the
 * whole space, with no cell silently unowned. Empty axes or a non-positive
 * shard count throw: an empty space must be a named error, not a green run.
 */
export function partitionShards(
  panels: readonly string[],
  profiles: readonly string[],
  dataClasses: readonly string[],
  shardCount: number,
): Shard[] {
  if (!Number.isInteger(shardCount) || shardCount < 1)
    throw new Error(`partitionShards: shardCount must be a positive integer, got ${shardCount}`);
  for (const [axis, values] of [
    ['panels', panels],
    ['profiles', profiles],
    ['dataClasses', dataClasses],
  ] as const)
    if (values.length === 0) throw new Error(`partitionShards: ${axis} axis is empty`);
  const cells: ShardCell[] = [];
  for (const panel of [...panels].sort())
    for (const profile of [...profiles].sort())
      for (const dataClass of [...dataClasses].sort()) cells.push({ panel, profile, dataClass });
  const shards: Shard[] = Array.from({ length: shardCount }, (_, index) => ({ index, cells: [] }));
  cells.forEach((cell, i) => {
    shards[i % shardCount]?.cells.push(cell);
  });
  return shards;
}

// ---------------------------------------------------------------------------
// Work-stealing frontier queue (pure logic)
// ---------------------------------------------------------------------------

export interface FrontierItem<T> {
  /** Abstract-state identity; enqueueing a seen id is a no-op. */
  id: string;
  /** Shard cell this state belongs to (panel|profile|dataClass). */
  cellKey: string;
  depth: number;
  payload: T;
}

export interface FrontierAccounting {
  pending: number;
  inflight: number;
  done: number;
  failed: number;
  /** pending + inflight === 0: the frontier-empty certificate condition. */
  empty: boolean;
}

/**
 * Work-stealing frontier: each worker owns a deque; a worker claims from
 * its own deque first (LIFO — depth-first keeps it in one panel/profile
 * neighbourhood, so sandbox restores stay cheap), and an idle worker
 * steals the oldest half of the busiest other deque (FIFO end — the
 * shallowest, largest subtrees move first). Deterministic: ties break by
 * worker id, so a recorded run replays identically.
 *
 * Accounting is exact at all times: every enqueued item is pending,
 * inflight, done or failed, and `empty` is true only when nothing is
 * pending or inflight — that, not a percentage, is the certificate input.
 */
export class FrontierQueue<T> {
  private deques = new Map<string, FrontierItem<T>[]>();
  private inflight = new Map<string, { workerId: string; item: FrontierItem<T> }>();
  private seen = new Set<string>();
  private doneCount = 0;
  private failedCount = 0;

  /** Enqueue unless this state id was ever seen. Returns true if queued. */
  enqueue(item: FrontierItem<T>, preferredWorkerId?: string): boolean {
    if (this.seen.has(item.id)) return false;
    this.seen.add(item.id);
    const workerId = preferredWorkerId ?? this.leastLoadedWorker() ?? 'unassigned';
    this.dequeFor(workerId).push(item);
    return true;
  }

  /**
   * Claim the next item for a worker: own deque (LIFO), else steal half
   * (rounded up) of the busiest other deque into its own and claim, else
   * the unassigned pool. Returns undefined only when nothing is pending.
   */
  claim(workerId: string): FrontierItem<T> | undefined {
    const own = this.dequeFor(workerId);
    if (own.length === 0) this.stealInto(workerId);
    const item = own.pop();
    if (!item) return undefined;
    this.inflight.set(item.id, { workerId, item });
    return item;
  }

  complete(itemId: string): void {
    if (!this.inflight.delete(itemId))
      throw new Error(`frontier: completing item "${itemId}" that is not inflight`);
    this.doneCount++;
  }

  /**
   * Mark an inflight item failed. With `requeue`, it returns to the front
   * of its worker's deque (oldest end) for another attempt; the caller
   * owns the attempt cap and must eventually fail without requeue, or the
   * frontier can never empty.
   */
  fail(itemId: string, options: { requeue?: boolean } = {}): void {
    const entry = this.inflight.get(itemId);
    if (!entry) throw new Error(`frontier: failing item "${itemId}" that is not inflight`);
    this.inflight.delete(itemId);
    if (options.requeue) this.dequeFor(entry.workerId).unshift(entry.item);
    else this.failedCount++;
  }

  accounting(): FrontierAccounting {
    let pending = 0;
    for (const deque of this.deques.values()) pending += deque.length;
    return {
      pending,
      inflight: this.inflight.size,
      done: this.doneCount,
      failed: this.failedCount,
      empty: pending === 0 && this.inflight.size === 0,
    };
  }

  /** Pending counts per worker, for load reporting and steal decisions. */
  pendingByWorker(): Record<string, number> {
    const result: Record<string, number> = {};
    for (const [workerId, deque] of [...this.deques.entries()].sort(([a], [b]) =>
      a.localeCompare(b),
    ))
      result[workerId] = deque.length;
    return result;
  }

  private dequeFor(workerId: string): FrontierItem<T>[] {
    let deque = this.deques.get(workerId);
    if (!deque) {
      deque = [];
      this.deques.set(workerId, deque);
    }
    return deque;
  }

  private leastLoadedWorker(): string | undefined {
    let best: string | undefined;
    let bestLength = Number.POSITIVE_INFINITY;
    for (const workerId of [...this.deques.keys()].sort()) {
      if (workerId === 'unassigned') continue;
      const length = this.deques.get(workerId)?.length ?? 0;
      if (length < bestLength) {
        best = workerId;
        bestLength = length;
      }
    }
    return best;
  }

  private stealInto(workerId: string): void {
    let victim: string | undefined;
    let victimLength = 0;
    for (const candidate of [...this.deques.keys()].sort()) {
      if (candidate === workerId) continue;
      const length = this.deques.get(candidate)?.length ?? 0;
      if (length > victimLength) {
        victim = candidate;
        victimLength = length;
      }
    }
    if (!victim) return;
    const victimDeque = this.dequeFor(victim);
    const stealCount = Math.ceil(victimDeque.length / 2);
    const stolen = victimDeque.splice(0, stealCount);
    this.dequeFor(workerId).push(...stolen);
  }
}
