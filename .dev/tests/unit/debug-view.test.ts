import { describe, expect, test } from 'bun:test';
import {
  createDebugViewState,
  type DebugLaunchConfigSummary,
  debugConfigPicker,
  debugSectionBadges,
  debugSectionEmptyText,
  debugSectionLayout,
  debugViewFocusOrder,
  debugViewHeader,
  moveDebugSection,
  planDebugStart,
  recordDebugConfigStarted,
  resetDebugViewLayout,
  restoreDebugViewState,
  selectDebugConfig,
  serializeDebugViewState,
  setAllDebugSectionsCollapsed,
  setDebugSectionCollapsed,
  setDebugSectionVisible,
  setDebugSectionWeight,
  stepDebugViewFocus,
  visibleDebugSections,
} from '../../../packages/client/src/lib/debug-view';

const configs: DebugLaunchConfigSummary[] = [
  { name: 'Launch Program', type: 'node', request: 'launch' },
  { name: 'Attach', type: 'node', request: 'attach' },
  { name: 'Both', type: 'compound', request: 'launch', compound: true },
  { name: 'Secret', type: 'node', request: 'launch', hidden: true },
];

describe('debug view sections (PLAN 45)', () => {
  test('defaults: VS Code order, loaded scripts collapsed', () => {
    const state = createDebugViewState();
    expect(state.sections.map((section) => section.id)).toEqual([
      'variables',
      'watch',
      'callStack',
      'breakpoints',
      'loadedScripts',
    ]);
    expect(visibleDebugSections(state).map((section) => section.title)).toContain('Call Stack');
    expect(state.sections.find((section) => section.id === 'loadedScripts')?.collapsed).toBe(true);
  });

  test('hiding works but the last visible section is refused by name', () => {
    let state = createDebugViewState();
    for (const id of ['watch', 'callStack', 'breakpoints', 'loadedScripts'] as const) {
      const result = setDebugSectionVisible(state, id, false);
      expect(result.issues).toEqual([]);
      state = result.state;
    }
    const refused = setDebugSectionVisible(state, 'variables', false);
    expect(refused.issues.map((issue) => issue.code)).toEqual(['last-visible-section']);
    expect(refused.state).toBe(state);
    // Showing again is always allowed.
    expect(setDebugSectionVisible(state, 'watch', true).issues).toEqual([]);
  });

  test('collapse all only touches visible sections; inputs are not mutated', () => {
    const state = createDebugViewState();
    const hidden = setDebugSectionVisible(state, 'watch', false).state;
    const collapsed = setAllDebugSectionsCollapsed(hidden, true);
    expect(collapsed.sections.find((section) => section.id === 'variables')?.collapsed).toBe(true);
    expect(collapsed.sections.find((section) => section.id === 'watch')?.collapsed).toBe(false);
    expect(state.sections.every((section) => section.visible)).toBe(true);
    const one = setDebugSectionCollapsed(state, 'variables', true);
    expect(one.state.sections[0]?.collapsed).toBe(true);
    expect(state.sections[0]?.collapsed).toBe(false);
  });

  test('move reorders and refuses out-of-bounds by name', () => {
    const state = createDebugViewState();
    const moved = moveDebugSection(state, 'breakpoints', 0);
    expect(moved.state.sections[0]?.id).toBe('breakpoints');
    expect(moved.state.sections.map((section) => section.id)).toHaveLength(5);
    expect(moveDebugSection(state, 'watch', 5).issues[0]?.code).toBe('move-out-of-bounds');
    expect(moveDebugSection(state, 'watch', -1).issues[0]?.code).toBe('move-out-of-bounds');
    expect(moveDebugSection(state, 'watch', 1.5).issues[0]?.code).toBe('move-out-of-bounds');
  });

  test('weights clamp and reject non-positive values', () => {
    const state = createDebugViewState();
    expect(setDebugSectionWeight(state, 'watch', 100).state.sections[1]?.weight).toBe(12);
    expect(setDebugSectionWeight(state, 'watch', 0.01).state.sections[1]?.weight).toBe(0.25);
    expect(setDebugSectionWeight(state, 'watch', 0).issues[0]?.code).toBe('invalid-weight');
    expect(setDebugSectionWeight(state, 'watch', Number.NaN).issues[0]?.code).toBe(
      'invalid-weight',
    );
  });

  test('layout: collapsed take header height, expanded split by weight', () => {
    const state = createDebugViewState();
    const { layout, scrollable } = debugSectionLayout(state, 1024);
    expect(scrollable).toBe(false);
    expect(layout.find((entry) => entry.id === 'loadedScripts')?.height).toBe(24);
    const variables = layout.find((entry) => entry.id === 'variables')?.height ?? 0;
    const watch = layout.find((entry) => entry.id === 'watch')?.height ?? 0;
    expect(variables).toBeGreaterThan(watch);
    // Tiny view: minimums overflow and the renderer scrolls.
    const tiny = debugSectionLayout(state, 100);
    expect(tiny.scrollable).toBe(true);
    expect(tiny.layout.find((entry) => entry.id === 'variables')?.height).toBe(64);
  });

  test('reset restores layout but keeps picker selection and recents', () => {
    let state = createDebugViewState({ selectedConfig: 'Attach', recentConfigs: ['Attach'] });
    state = moveDebugSection(state, 'watch', 0).state;
    state = setDebugSectionVisible(state, 'callStack', false).state;
    const reset = resetDebugViewLayout(state);
    expect(reset.sections[0]?.id).toBe('variables');
    expect(reset.sections.every((section) => section.visible)).toBe(true);
    expect(reset.selectedConfig).toBe('Attach');
    expect(reset.recentConfigs).toEqual(['Attach']);
  });
});

describe('debug view launch picker (PLAN 45)', () => {
  test('hidden configs excluded, detail labels, first is default selection', () => {
    const picker = debugConfigPicker(createDebugViewState(), configs);
    expect(picker.entries.map((entry) => entry.name)).toEqual(['Launch Program', 'Attach', 'Both']);
    expect(picker.entries[0]?.detail).toBe('node · launch');
    expect(picker.entries[1]?.detail).toBe('node · attach');
    expect(picker.entries[2]?.detail).toBe('compound');
    expect(picker.selected).toBe('Launch Program');
    expect(picker.issues).toEqual([]);
  });

  test('explicit selection wins; vanished selection falls back with a named issue', () => {
    const picked = debugConfigPicker(createDebugViewState({ selectedConfig: 'Attach' }), configs);
    expect(picked.selected).toBe('Attach');
    expect(picked.entries.find((entry) => entry.name === 'Attach')?.selected).toBe(true);

    const vanished = debugConfigPicker(
      createDebugViewState({ selectedConfig: 'Gone', recentConfigs: ['Both'] }),
      configs,
    );
    expect(vanished.selected).toBe('Both');
    expect(vanished.issues.map((issue) => issue.code)).toEqual(['unknown-configuration']);
  });

  test('presentation order sorts, launch.json order breaks ties', () => {
    const ordered: DebugLaunchConfigSummary[] = [
      { name: 'B', type: 'node', request: 'launch' },
      { name: 'A', type: 'node', request: 'launch', presentationOrder: 1 },
      { name: 'C', type: 'node', request: 'launch', presentationOrder: 0 },
    ];
    expect(debugConfigPicker(createDebugViewState(), ordered).entries.map((e) => e.name)).toEqual([
      'C',
      'A',
      'B',
    ]);
  });

  test('duplicate names reported, first offered only', () => {
    const dupes: DebugLaunchConfigSummary[] = [
      { name: 'Same', type: 'node', request: 'launch' },
      { name: 'Same', type: 'python', request: 'launch' },
    ];
    const picker = debugConfigPicker(createDebugViewState(), dupes);
    expect(picker.entries).toHaveLength(1);
    expect(picker.issues.map((issue) => issue.code)).toEqual(['duplicate-configuration']);
  });

  test('select refuses unknown/hidden; starting records recents newest-first, capped', () => {
    const state = createDebugViewState();
    expect(selectDebugConfig(state, configs, 'Attach').state.selectedConfig).toBe('Attach');
    expect(selectDebugConfig(state, configs, 'Secret').issues[0]?.code).toBe(
      'unknown-configuration',
    );
    expect(selectDebugConfig(state, configs, 'Nope').issues[0]?.code).toBe('unknown-configuration');

    let next = recordDebugConfigStarted(state, 'Attach');
    next = recordDebugConfigStarted(next, 'Launch Program');
    next = recordDebugConfigStarted(next, 'Attach');
    expect(next.recentConfigs).toEqual(['Attach', 'Launch Program']);
    expect(next.selectedConfig).toBe('Attach');
    for (let i = 0; i < 10; i++) next = recordDebugConfigStarted(next, `cfg-${i}`);
    expect(next.recentConfigs).toHaveLength(8);
  });

  test('start plan: debug vs run (noDebug), compound, create-launch-json when empty', () => {
    const state = createDebugViewState({ selectedConfig: 'Both' });
    expect(planDebugStart(state, configs, 'debug')).toEqual({
      kind: 'start',
      configName: 'Both',
      compound: true,
      noDebug: false,
    });
    expect(planDebugStart(state, configs, 'run')).toEqual({
      kind: 'start',
      configName: 'Both',
      compound: true,
      noDebug: true,
    });
    expect(planDebugStart(createDebugViewState(), [], 'debug')).toEqual({
      kind: 'create-launch-json',
      noDebug: false,
    });
    // All hidden is also "no configurations" for the picker.
    expect(
      planDebugStart(
        createDebugViewState(),
        [{ name: 'Hidden', type: 'node', request: 'launch' as const, hidden: true }],
        'run',
      ).kind,
    ).toBe('create-launch-json');
  });

  test('header: create vs open launch.json, multi-session start, stopping blocks', () => {
    const state = createDebugViewState();
    expect(debugViewHeader(state, [], 'inactive')).toEqual({
      canStart: false,
      showCreateLaunchJson: true,
      showOpenLaunchJson: false,
      selected: null,
    });
    expect(debugViewHeader(state, configs, 'running').canStart).toBe(true);
    expect(debugViewHeader(state, configs, 'stopping').canStart).toBe(false);
    expect(debugViewHeader(state, configs, 'inactive').showOpenLaunchJson).toBe(true);
  });
});

describe('debug view badges, empty states, focus (PLAN 45)', () => {
  test('badges: counts, enabled/total breakpoints, zeroes omitted', () => {
    expect(
      debugSectionBadges({
        variables: 12,
        watch: 0,
        callStackFrames: 4,
        breakpointsEnabled: 3,
        breakpointsTotal: 5,
        loadedScripts: 40,
      }),
    ).toEqual({ variables: '12', callStack: '4', breakpoints: '3/5', loadedScripts: '40' });
    expect(debugSectionBadges({})).toEqual({});
  });

  test('empty text depends on session state and clears with content', () => {
    expect(debugSectionEmptyText('variables', 'inactive', {})).toContain('paused');
    expect(debugSectionEmptyText('variables', 'paused', { variables: 2 })).toBeNull();
    expect(debugSectionEmptyText('callStack', 'inactive', {})).toContain('No active');
    expect(debugSectionEmptyText('breakpoints', 'inactive', {})).toContain('gutter');
    expect(debugSectionEmptyText('breakpoints', 'inactive', { breakpointsTotal: 1 })).toBeNull();
    expect(debugSectionEmptyText('watch', 'paused', {})).toContain('watch');
    expect(debugSectionEmptyText('loadedScripts', 'running', {})).toContain('adapter');
  });

  test('focus order wraps and skips hidden sections', () => {
    let state = createDebugViewState();
    state = setDebugSectionVisible(state, 'watch', false).state;
    const order = debugViewFocusOrder(state);
    expect(order).toEqual([
      'config-picker',
      'start-button',
      'section:variables',
      'section:callStack',
      'section:breakpoints',
      'section:loadedScripts',
    ]);
    expect(stepDebugViewFocus(state, null, 1)).toBe('config-picker');
    expect(stepDebugViewFocus(state, null, -1)).toBe('section:loadedScripts');
    expect(stepDebugViewFocus(state, order.at(-1) ?? null, 1)).toBe('config-picker');
    expect(stepDebugViewFocus(state, 'config-picker', -1)).toBe('section:loadedScripts');
    expect(stepDebugViewFocus(state, 'section:gone', 1)).toBe('config-picker');
  });
});

describe('debug view persistence (PLAN 45)', () => {
  test('roundtrip preserves layout and picker', () => {
    let state = createDebugViewState({ selectedConfig: 'Attach', recentConfigs: ['Attach'] });
    state = moveDebugSection(state, 'breakpoints', 1).state;
    state = setDebugSectionWeight(state, 'watch', 5).state;
    const restored = restoreDebugViewState(serializeDebugViewState(state));
    expect(restored.issues).toEqual([]);
    expect(restored.state).toEqual(state);
  });

  test('junk payloads yield defaults with named issues, never throw', () => {
    expect(restoreDebugViewState('not json').issues[0]?.code).toBe('invalid-state');
    expect(restoreDebugViewState(42).issues[0]?.code).toBe('invalid-state');
    expect(restoreDebugViewState(null).state.sections).toHaveLength(5);
  });

  test('unknown/duplicate/missing sections sanitised by name', () => {
    const restored = restoreDebugViewState({
      sections: [
        { id: 'watch', visible: true, collapsed: false, weight: 2 },
        { id: 'watch', visible: true, collapsed: false, weight: 2 },
        { id: 'mystery', visible: true },
        { id: 'variables', visible: true, collapsed: false, weight: -3 },
      ],
      selectedConfig: 'Attach',
      recentConfigs: ['Attach', 'Attach', 7, ''],
    });
    expect(restored.state.sections.map((section) => section.id)).toEqual([
      'watch',
      'variables',
      'callStack',
      'breakpoints',
      'loadedScripts',
    ]);
    expect(restored.issues.map((issue) => issue.code)).toEqual([
      'duplicate-section',
      'unknown-section',
      'invalid-weight',
      'missing-section',
      'missing-section',
      'missing-section',
    ]);
    expect(restored.state.recentConfigs).toEqual(['Attach']);
    expect(restored.state.sections.find((s) => s.id === 'variables')?.weight).toBe(3);
  });

  test('all-hidden persisted layout restores Variables visible', () => {
    const restored = restoreDebugViewState({
      sections: ['variables', 'watch', 'callStack', 'breakpoints', 'loadedScripts'].map((id) => ({
        id,
        visible: false,
      })),
    });
    expect(restored.state.sections.find((s) => s.id === 'variables')?.visible).toBe(true);
    expect(restored.issues.map((issue) => issue.code)).toContain('last-visible-section');
  });
});
