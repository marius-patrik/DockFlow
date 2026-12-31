import { describe, expect, test } from 'bun:test';
import { certify, explore, type TransitionProvider } from '../../explorer/explorer';
import { accountRegistry, findUnregisteredControls } from '../../explorer/registry';
import {
  type AbstractState,
  canonicalState,
  hashState,
  serializeState,
  statesEqual,
} from '../../explorer/state';
import { checkSatisfiable, evaluateWhen, referencedKeys } from '../../explorer/when';

function state(overrides: Partial<AbstractState> = {}): AbstractState {
  return {
    panel: 'home',
    profile: 'dockflow',
    contextKeys: {},
    dialogStack: [],
    focus: null,
    selection: [],
    dataClass: 'empty-workspace',
    settingsClass: 'defaults',
    viewport: { width: 1440, height: 900 },
    ...overrides,
  };
}

/**
 * A three-state slice: home <-> files, home -> settings dialog -> home.
 * Provider order is deliberately scrambled; results must not depend on it.
 */
const sliceProvider: TransitionProvider = (current) => {
  if (current.dialogStack.length > 0) {
    return [{ action: { id: 'dialog.close', registryId: 'command:dialog.close' }, to: state() }];
  }
  if (current.panel === 'files') {
    return [{ action: { id: 'panel.home', registryId: 'panel:home' }, to: state() }];
  }
  return [
    {
      action: { id: 'dialog.open-settings', registryId: 'command:settings.open' },
      to: state({ dialogStack: ['settings'], focus: 'settings.search' }),
    },
    { action: { id: 'panel.files', registryId: 'panel:files' }, to: state({ panel: 'files' }) },
    { action: { id: 'panel.home', registryId: 'panel:home' }, to: state() },
  ];
};

describe('explorer abstract state identity', () => {
  test('hash equivalence: context-key and selection order do not matter', () => {
    const a = state({
      contextKeys: { 'editor.open': true, 'git.branch': 'dev' },
      selection: ['b.txt', 'a.txt', 'a.txt'],
    });
    const b = state({
      contextKeys: { 'git.branch': 'dev', 'editor.open': true },
      selection: ['a.txt', 'b.txt'],
    });
    expect(statesEqual(a, b)).toBe(true);
    expect(serializeState(a)).toBe(serializeState(b));
    expect(hashState(a)).toBe(hashState(b));
    expect(canonicalState(a).selection).toEqual(['a.txt', 'b.txt']);
    expect(Object.keys(canonicalState(a).contextKeys)).toEqual(['editor.open', 'git.branch']);
  });

  test('dialog stack order and every tuple field distinguish states', () => {
    const base = state({ dialogStack: ['settings', 'confirm'] });
    expect(hashState(base)).not.toBe(hashState(state({ dialogStack: ['confirm', 'settings'] })));
    expect(hashState(base)).not.toBe(hashState(state({ dialogStack: ['settings'] })));
    for (const variant of [
      state({ panel: 'files' }),
      state({ profile: 'vscode' }),
      state({ contextKeys: { 'editor.open': true } }),
      state({ focus: 'omnibar' }),
      state({ selection: ['a.txt'] }),
      state({ dataClass: 'git-dirty' }),
      state({ settingsClass: 'density-compact' }),
      state({ viewport: { width: 800, height: 900 } }),
    ]) {
      expect(statesEqual(state(), variant)).toBe(false);
      expect(hashState(state())).not.toBe(hashState(variant));
    }
    expect(hashState(state())).toMatch(/^[0-9a-f]{16}$/);
  });

  test('malformed states fail closed instead of being guessed at', () => {
    expect(() => canonicalState(state({ panel: '' }))).toThrow('panel');
    expect(() => canonicalState(state({ viewport: { width: 0, height: 900 } }))).toThrow(
      'viewport.width',
    );
    expect(() => canonicalState(state({ contextKeys: { k: Number.NaN } }))).toThrow(
      'context key "k"',
    );
  });
});

describe('explorer frontier accounting', () => {
  test('frontier-empty slice: certificate proves the whole slice explored', () => {
    const result = explore([state()], sliceProvider);
    expect(result.visitedCount).toBe(3);
    expect(result.discoveredCount).toBe(3);
    expect(result.frontierCount).toBe(0);
    expect(result.frontier).toEqual([]);
    expect(result.transitions).toHaveLength(5);
    expect(result.exercisedRegistryIds).toEqual([
      'command:dialog.close',
      'command:settings.open',
      'panel:files',
      'panel:home',
    ]);
    const certificate = certify(result);
    expect(certificate.kind).toBe('frontier-empty');
    if (certificate.kind === 'frontier-empty') {
      expect(certificate.visitedCount).toBe(3);
      expect(certificate.transitionCount).toBe(5);
      expect(certificate.visitedHashes).toHaveLength(3);
      expect(certificate.digest).toMatch(/^[0-9a-f]{16}$/);
    }
    // Acceptance is frontier-empty, never a percentage: the certificate
    // carries exactly these fields and no coverage/percentage field.
    expect(Object.keys(certificate).sort()).toEqual([
      'digest',
      'kind',
      'strategy',
      'transitionCount',
      'visitedCount',
      'visitedHashes',
    ]);
  });

  test('bfs and dfs visit the same slice; provider order changes nothing', () => {
    const bfs = explore([state()], sliceProvider, { strategy: 'bfs' });
    const dfs = explore([state()], sliceProvider, { strategy: 'dfs' });
    expect(dfs.visited.map(serializeState)).toEqual(bfs.visited.map(serializeState));
    expect(dfs.frontierCount).toBe(0);
    const reversed: TransitionProvider = (current) => [...sliceProvider(current)].reverse();
    const again = explore([state(), state()], reversed);
    expect(certify(again)).toEqual(certify(bfs));
  });

  test('remainder naming: a budget stop names every unexpanded frontier state', () => {
    const result = explore([state()], sliceProvider, { maxExpanded: 1 });
    expect(result.visitedCount).toBe(1);
    expect(result.frontierCount).toBe(2);
    const certificate = certify(result);
    expect(certificate.kind).toBe('remainder');
    if (certificate.kind === 'remainder') {
      expect(certificate.remainder.map((entry) => entry.panel).sort()).toEqual(['files', 'home']);
      expect(certificate.remainder.map((entry) => entry.reason)).toEqual([
        'budget-exhausted',
        'budget-exhausted',
      ]);
      const dialogEntry = certificate.remainder.find((entry) => entry.state.dialogStack.length > 0);
      expect(dialogEntry?.state.dialogStack).toEqual(['settings']);
      expect(dialogEntry?.hash).toBe(hashState(dialogEntry?.state as AbstractState));
      expect(Object.keys(certificate).sort()).toEqual([
        'digest',
        'kind',
        'remainder',
        'strategy',
        'transitionCount',
        'visitedCount',
      ]);
    }
  });

  test('empty seeds and provider errors fail closed', () => {
    expect(() => explore([], sliceProvider)).toThrow('at least one seed');
    expect(() =>
      explore([state()], () => {
        throw new Error('client died');
      }),
    ).toThrow('client died');
  });
});

describe('explorer registry accounting', () => {
  const entries = [
    { id: 'panel:home', kind: 'panel' },
    { id: 'panel:files', kind: 'panel' },
    { id: 'command:settings.open', kind: 'command' },
    { id: 'command:dialog.close', kind: 'command' },
    {
      id: 'command:planted-unreachable',
      kind: 'command',
      when: {
        kind: 'all' as const,
        clauses: [
          { kind: 'key' as const, key: 'editor.open' },
          { kind: 'not' as const, clause: { kind: 'key' as const, key: 'editor.open' } },
        ],
      },
    },
    {
      id: 'command:planted-unreached',
      kind: 'command',
      when: { kind: 'key' as const, key: 'terminal.focused', equals: true },
    },
  ];

  test('planted unreachable is proven, planted unreached carries its witness', () => {
    const result = explore([state()], sliceProvider);
    const accounting = accountRegistry(entries, result.exercisedRegistryIds);
    expect(accounting.exercised).toEqual([
      'command:dialog.close',
      'command:settings.open',
      'panel:files',
      'panel:home',
    ]);
    expect(accounting.provenUnreachable).toEqual([
      {
        id: 'command:planted-unreachable',
        kind: 'command',
        proof: { keys: ['editor.open'], assignmentsChecked: 5 },
      },
    ]);
    expect(accounting.unreached).toHaveLength(1);
    expect(accounting.unreached[0]?.id).toBe('command:planted-unreached');
    expect(accounting.unreached[0]?.satisfiability).toEqual({
      status: 'satisfiable',
      witness: { 'terminal.focused': true },
      assignmentsChecked: 1,
    });
    expect(accounting.exercisedUnregistered).toEqual([]);
  });

  test('contradictory equality and declared domains also prove unreachability', () => {
    const contradictory = {
      kind: 'all' as const,
      clauses: [
        { kind: 'key' as const, key: 'profile', equals: 'dockflow' },
        { kind: 'key' as const, key: 'profile', equals: 'vscode' },
      ],
    };
    expect(checkSatisfiable(contradictory).status).toBe('unsatisfiable');
    const domainBound = { kind: 'key' as const, key: 'shell', equals: 'electron' };
    expect(checkSatisfiable(domainBound, { domains: { shell: ['web', 'tauri'] } })).toEqual({
      status: 'unsatisfiable',
      keys: ['shell'],
      assignmentsChecked: 2,
    });
    // Without the declared domain the same clause is satisfiable: the
    // domain is what makes the proof, so it must be declared, not assumed.
    expect(checkSatisfiable(domainBound).status).toBe('satisfiable');
  });

  test('budget exhaustion is unknown, never proven-unreachable', () => {
    const wide = {
      kind: 'all' as const,
      clauses: Array.from({ length: 20 }, (_, index) => ({
        kind: 'key' as const,
        key: `k${index}`,
      })),
    };
    const verdict = checkSatisfiable(wide, { budget: 100 });
    expect(verdict.status).toBe('unknown');
    const accounting = accountRegistry([{ id: 'command:wide', kind: 'command', when: wide }], [], {
      satisfiabilityBudget: 100,
    });
    expect(accounting.provenUnreachable).toEqual([]);
    expect(accounting.unreached[0]?.satisfiability.status).toBe('unknown');
  });

  test('duplicate registry ids and exercised-but-unregistered ids surface', () => {
    expect(() =>
      accountRegistry(
        [
          { id: 'panel:home', kind: 'panel' },
          { id: 'panel:home', kind: 'panel' },
        ],
        [],
      ),
    ).toThrow('duplicate registry entry id "panel:home"');
    const accounting = accountRegistry(entries, ['panel:home', 'command:ghost']);
    expect(accounting.exercisedUnregistered).toEqual(['command:ghost']);
  });

  test('planted unregistered controls are named findings, aggregated', () => {
    const findings = findUnregisteredControls(
      [
        { id: 'btn-home', registryId: 'panel:home', panel: 'home' },
        { id: 'btn-planted', panel: 'home' },
        { id: 'btn-planted', panel: 'files' },
        { id: 'btn-dangling', registryId: 'command:deleted', panel: 'home' },
      ],
      entries,
    );
    expect(findings).toEqual([
      {
        controlId: 'btn-dangling',
        claimedRegistryId: 'command:deleted',
        observations: 1,
        panels: ['home'],
      },
      {
        controlId: 'btn-planted',
        claimedRegistryId: null,
        observations: 2,
        panels: ['files', 'home'],
      },
    ]);
  });
});

describe('explorer when-clauses', () => {
  test('evaluate and referenced keys follow the clause tree', () => {
    const clause = {
      kind: 'all' as const,
      clauses: [
        { kind: 'key' as const, key: 'editor.open' },
        {
          kind: 'any' as const,
          clauses: [
            { kind: 'key' as const, key: 'git.branch', equals: 'dev' },
            { kind: 'key' as const, key: 'git.branch', equals: 'main' },
          ],
        },
      ],
    };
    expect(referencedKeys(clause)).toEqual(['editor.open', 'git.branch']);
    expect(evaluateWhen(clause, { 'editor.open': true, 'git.branch': 'dev' })).toBe(true);
    expect(evaluateWhen(clause, { 'editor.open': true, 'git.branch': 'feature' })).toBe(false);
    expect(evaluateWhen(clause, { 'git.branch': 'dev' })).toBe(false);
    expect(evaluateWhen({ kind: 'always' }, {})).toBe(true);
  });
});
