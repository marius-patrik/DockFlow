import { describe, expect, test } from 'bun:test';
import { evaluateOracle, type OracleEvent } from '../../explorer/oracle';
import {
  type A11ySnapshotNode,
  attachOracleCapture,
  createMemorySandbox,
  deriveActions,
  type ExplorerPage,
  FrontierQueue,
  flattenA11yTree,
  installUnhandledRejectionCapture,
  partitionShards,
  shardCellKey,
  withRestoredSnapshot,
} from '../../explorer/runner';

const tree: A11ySnapshotNode = {
  role: 'WebArea',
  name: 'Dockflow',
  children: [
    {
      role: 'main',
      children: [
        { role: 'heading', name: 'Files' },
        { role: 'button', name: 'Save' },
        { role: 'button', name: 'Save' },
        { role: 'button', name: '' },
        { role: 'button', name: 'Delete', disabled: true },
        { role: 'textbox', name: 'Search files' },
        { role: 'slider', name: 'Zoom', value: 100 },
        { role: 'checkbox', name: 'Show hidden', checked: false },
        { role: 'tab', name: 'Editor', selected: true },
      ],
    },
  ],
};

describe('runner: a11y introspection and action derivation', () => {
  test('flattens in document order with role paths', () => {
    const flat = flattenA11yTree(tree);
    expect(flat.map((node) => node.role)).toEqual([
      'WebArea',
      'main',
      'heading',
      'button',
      'button',
      'button',
      'button',
      'textbox',
      'slider',
      'checkbox',
      'tab',
    ]);
    expect(flat[3]?.path).toBe('WebArea "Dockflow" > main > button "Save"');
    expect(flattenA11yTree(null)).toEqual([]);
  });

  test('derives click/fill/press-key actions; skips are named, never silent', () => {
    const { actions, skipped } = deriveActions(flattenA11yTree(tree), {
      fillValues: { textbox: 'query' },
    });
    expect(actions.map((action) => action.id)).toEqual([
      'click:button:Save#0',
      'click:button:Save#1',
      'click:button:#0',
      'fill:textbox:Search files#0',
      'press-key:slider:Zoom#0',
      'click:checkbox:Show hidden#0',
      'click:tab:Editor#0',
    ]);
    expect(actions.find((action) => action.kind === 'fill')?.fillValue).toBe('query');
    expect(actions.find((action) => action.kind === 'press-key')?.key).toBe('ArrowRight');
    // Disabled Delete is skipped with a reason; the unnamed button is still
    // explored (its missing name is an oracle finding, not a skip).
    expect(skipped).toEqual([
      {
        role: 'button',
        name: 'Delete',
        path: 'WebArea "Dockflow" > main > button "Delete"',
        reason: 'disabled in this state',
      },
    ]);
  });

  test('fill role without a supplied value is skipped with a named reason', () => {
    const { actions, skipped } = deriveActions(flattenA11yTree(tree));
    expect(actions.some((action) => action.kind === 'fill')).toBe(false);
    expect(skipped.map((skip) => skip.reason)).toContain(
      'no fill value supplied for role "textbox"',
    );
  });
});

/** Minimal fake Playwright page recording handlers for the wiring tests. */
function fakePage() {
  const handlers = new Map<string, ((arg: never) => void)[]>();
  const exposed = new Map<string, (payload: string) => void>();
  const initScripts: string[] = [];
  const page: ExplorerPage = {
    on: (event: string, handler: (arg: never) => void) => {
      handlers.set(event, [...(handlers.get(event) ?? []), handler]);
    },
    accessibility: { snapshot: async () => tree },
    addInitScript: async (script) => {
      initScripts.push(script);
    },
    exposeFunction: async (name, callback) => {
      exposed.set(name, callback);
    },
    evaluate: async () => {
      throw new Error('not used in these tests');
    },
  } as ExplorerPage;
  const emit = (event: string, arg: unknown) => {
    for (const handler of handlers.get(event) ?? []) handler(arg as never);
  };
  return { page, emit, exposed, initScripts };
}

describe('runner: oracle wiring over a fake page', () => {
  test('console/pageerror/response/requestfailed become oracle events', async () => {
    const { page, emit } = fakePage();
    const capture = attachOracleCapture(page);
    emit('console', {
      type: () => 'warning',
      text: () => 'deprecated',
      location: () => ({ url: 'http://x/app.js', lineNumber: 1, columnNumber: 2 }),
    });
    emit('pageerror', new Error('boom'));
    emit('response', {
      url: () => 'http://x/api/trpc/files.list,workspace.get?batch=1',
      status: () => 200,
      request: () => ({ method: () => 'GET' }),
      text: async () =>
        JSON.stringify([
          { result: { data: [] } },
          { error: { message: 'gone', data: { code: 'NOT_FOUND', httpStatus: 404 } } },
        ]),
    });
    emit('response', {
      url: () => 'http://x/assets/app.js',
      status: () => 200,
      request: () => ({ method: () => 'GET' }),
      text: async () => 'must not be read for non-tRPC',
    });
    emit('requestfailed', {
      url: () => 'http://x/api/upload',
      method: () => 'POST',
      failure: () => ({ errorText: 'net::ERR_CONNECTION_RESET' }),
    });
    await capture.settled();
    const events = capture.drain();
    expect(events.map((event) => event.kind)).toEqual([
      'console',
      'pageerror',
      'response',
      'requestfailed',
      'response',
    ]);
    // The planted tRPC error inside the 200 batch reaches the oracle.
    const verdict = evaluateOracle(events);
    // Findings report in event order (the tRPC body read resolves last).
    expect(verdict.findings.map((finding) => finding.class)).toEqual([
      'console-warning',
      'pageerror',
      'request-failed',
      'trpc-error',
    ]);
    expect(capture.drain()).toEqual([]);
  });

  test('unreadable tRPC body fails closed through the oracle', async () => {
    const { page, emit } = fakePage();
    const capture = attachOracleCapture(page);
    emit('response', {
      url: () => 'http://x/api/trpc/files.list',
      status: () => 200,
      request: () => ({ method: () => 'GET' }),
      text: async () => {
        throw new Error('body gone');
      },
    });
    await capture.settled();
    expect(evaluateOracle(capture.drain()).findings.map((f) => f.class)).toEqual(['trpc-error']);
  });

  test('unhandledrejection capture installs init script and forwards payloads', async () => {
    const { page, exposed, initScripts } = fakePage();
    const sink: OracleEvent[] = [];
    await installUnhandledRejectionCapture(page, (event) => sink.push(event));
    expect(initScripts[0]).toContain('unhandledrejection');
    exposed.get('__explorerUnhandledRejection')?.(
      JSON.stringify({ reason: 'save rejected', stack: 'at save' }),
    );
    exposed.get('__explorerUnhandledRejection')?.('not json');
    expect(sink).toEqual([
      { kind: 'unhandledrejection', reason: 'save rejected', stack: 'at save' },
      { kind: 'unhandledrejection', reason: 'not json' },
    ]);
  });
});

describe('runner: sandbox snapshot/restore', () => {
  test('memory sandbox restores state and verifies', async () => {
    const sandbox = createMemorySandbox({ files: ['a.txt'], count: 1 });
    const handle = await sandbox.snapshot('seeded');
    const result = await withRestoredSnapshot(sandbox, handle, async () => {
      sandbox.state().files.push('b.txt');
      sandbox.state().count = 99;
      return 'explored';
    });
    expect(result).toBe('explored');
    expect(sandbox.state()).toEqual({ files: ['a.txt'], count: 1 });
  });

  test('restore runs even when exploration throws', async () => {
    const sandbox = createMemorySandbox({ count: 1 });
    const handle = await sandbox.snapshot('seeded');
    await expect(
      withRestoredSnapshot(sandbox, handle, async () => {
        sandbox.state().count = 2;
        throw new Error('action crashed');
      }),
    ).rejects.toThrow('action crashed');
    expect(sandbox.state().count).toBe(1);
  });

  test('failed restore/verify throws distinctly instead of continuing corrupt', async () => {
    const broken = {
      snapshot: async (label: string) => ({ id: 'x', label, createdAt: 0 }),
      restore: async () => {},
      discard: async () => {},
      verify: async () => false,
    };
    const handle = await broken.snapshot('seeded');
    await expect(withRestoredSnapshot(broken, handle, async () => 'ok')).rejects.toThrow(
      'sandbox restore failed',
    );
    await expect(
      withRestoredSnapshot(broken, handle, async () => {
        throw new Error('original');
      }),
    ).rejects.toThrow('original error');
  });
});

describe('runner: shard partition panel x profile x data class', () => {
  test('every cell exactly once, balanced, deterministic', () => {
    const panels = ['files', 'editor', 'music'];
    const profiles = ['dockflow', 'vscode'];
    const dataClasses = ['empty', 'seeded', 'large'];
    const shards = partitionShards(panels, profiles, dataClasses, 4);
    const all = shards.flatMap((shard) => shard.cells.map(shardCellKey));
    expect(all).toHaveLength(18);
    expect(new Set(all).size).toBe(18);
    const sizes = shards.map((shard) => shard.cells.length);
    expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1);
    expect(partitionShards(panels, profiles, dataClasses, 4)).toEqual(shards);
    // Round-robin: neighbouring cells (same panel/profile, next data class)
    // land on different shards.
    expect(shards[0]?.cells[0]).toEqual({
      panel: 'editor',
      profile: 'dockflow',
      dataClass: 'empty',
    });
    expect(shards[1]?.cells[0]?.dataClass).toBe('large');
  });

  test('empty axis or bad shard count is a named error, not a green run', () => {
    expect(() => partitionShards([], ['p'], ['d'], 1)).toThrow('panels axis is empty');
    expect(() => partitionShards(['a'], ['p'], ['d'], 0)).toThrow('shardCount');
  });
});

describe('runner: work-stealing frontier queue', () => {
  const item = (id: string, depth = 0) => ({
    id,
    cellKey: 'files|dockflow|empty',
    depth,
    payload: id,
  });

  test('dedupe by state id; accounting reaches frontier-empty only at the end', () => {
    const queue = new FrontierQueue<string>();
    expect(queue.enqueue(item('s1'), 'w1')).toBe(true);
    expect(queue.enqueue(item('s1'), 'w1')).toBe(false);
    expect(queue.enqueue(item('s2'), 'w1')).toBe(true);
    expect(queue.accounting()).toEqual({
      pending: 2,
      inflight: 0,
      done: 0,
      failed: 0,
      empty: false,
    });
    const claimed = queue.claim('w1');
    expect(claimed?.id).toBe('s2'); // own deque is LIFO (depth-first locality)
    expect(queue.accounting().empty).toBe(false);
    queue.complete('s2');
    expect(queue.claim('w1')?.id).toBe('s1');
    queue.complete('s1');
    expect(queue.accounting()).toEqual({
      pending: 0,
      inflight: 0,
      done: 2,
      failed: 0,
      empty: true,
    });
    expect(queue.claim('w1')).toBeUndefined();
  });

  test('idle worker steals the oldest half of the busiest deque', () => {
    const queue = new FrontierQueue<string>();
    for (const id of ['a', 'b', 'c', 'd', 'e', 'f']) queue.enqueue(item(id), 'busy');
    queue.enqueue(item('g'), 'other');
    // 'idle' has nothing: steals ceil(6/2)=3 oldest (a,b,c) from 'busy',
    // then claims LIFO from its own deque.
    expect(queue.claim('idle')?.id).toBe('c');
    expect(queue.pendingByWorker()).toEqual({ busy: 3, idle: 2, other: 1 });
    expect(queue.claim('idle')?.id).toBe('b');
    expect(queue.claim('busy')?.id).toBe('f');
    // Nothing pending anywhere for a fresh worker once deques drain.
    queue.complete('c');
    queue.complete('b');
    queue.complete('f');
    expect(queue.accounting()).toMatchObject({ pending: 4, inflight: 0, done: 3, empty: false });
  });

  test('fail with requeue returns the item; without, it counts failed', () => {
    const queue = new FrontierQueue<string>();
    queue.enqueue(item('s1'), 'w1');
    expect(queue.claim('w1')?.id).toBe('s1');
    queue.fail('s1', { requeue: true });
    expect(queue.accounting()).toMatchObject({ pending: 1, failed: 0, empty: false });
    expect(queue.claim('w1')?.id).toBe('s1');
    queue.fail('s1');
    expect(queue.accounting()).toEqual({
      pending: 0,
      inflight: 0,
      done: 0,
      failed: 1,
      empty: true,
    });
    expect(() => queue.complete('s1')).toThrow('not inflight');
    expect(() => queue.fail('nope')).toThrow('not inflight');
  });

  test('unassigned items are claimable by any worker', () => {
    const queue = new FrontierQueue<string>();
    queue.enqueue(item('s1'));
    queue.enqueue(item('s2'));
    expect(queue.pendingByWorker()).toEqual({ unassigned: 2 });
    expect(queue.claim('w9')?.id).toBe('s1');
    expect(queue.pendingByWorker()).toEqual({ unassigned: 1, w9: 0 });
  });
});
