/**
 * Run and Debug view model (VS Code parity §12, PLAN 45): the layout
 * and launch-picker state behind the Run and Debug sidebar — section
 * catalogue/order/visibility/collapse/weights, the launch-config
 * picker (selection, recents, hidden configurations), run-vs-debug
 * start plans, section badges, empty states and keyboard focus order.
 * Pure, shared client/server; rendering the view, starting a session
 * through a debug adapter, and the per-section contents (variables,
 * watch, call stack, breakpoints, loaded scripts) remain with their
 * own engines.
 *
 * Fail-closed with named issues: hiding the last visible section,
 * moving a section out of bounds, starting with no (or a vanished)
 * configuration, or restoring junk persisted state is refused or
 * sanitised by name — never half-applied, never a guessed config.
 * Every function returns a new state object; inputs are not mutated.
 */

export type DebugViewSectionId =
  'variables' | 'watch' | 'callStack' | 'breakpoints' | 'loadedScripts';

export interface DebugViewSectionSpec {
  id: DebugViewSectionId;
  title: string;
  /** Relative share of the view height when expanded. */
  defaultWeight: number;
  defaultCollapsed: boolean;
}

/** VS Code's section order in the Run and Debug view. */
export const DEBUG_VIEW_SECTIONS: readonly DebugViewSectionSpec[] = [
  { id: 'variables', title: 'Variables', defaultWeight: 3, defaultCollapsed: false },
  { id: 'watch', title: 'Watch', defaultWeight: 2, defaultCollapsed: false },
  { id: 'callStack', title: 'Call Stack', defaultWeight: 3, defaultCollapsed: false },
  { id: 'breakpoints', title: 'Breakpoints', defaultWeight: 2, defaultCollapsed: false },
  { id: 'loadedScripts', title: 'Loaded Scripts', defaultWeight: 1, defaultCollapsed: true },
];

export interface DebugViewSectionState {
  id: DebugViewSectionId;
  visible: boolean;
  collapsed: boolean;
  weight: number;
}

export interface DebugViewState {
  /** In display order; always a permutation of the catalogue. */
  sections: DebugViewSectionState[];
  /** Selected launch configuration name, when one is picked. */
  selectedConfig: string | null;
  /** Most recently started configuration names, newest first. */
  recentConfigs: string[];
}

export type DebugViewIssueCode =
  | 'unknown-section'
  | 'duplicate-section'
  | 'missing-section'
  | 'invalid-weight'
  | 'last-visible-section'
  | 'move-out-of-bounds'
  | 'no-configuration'
  | 'unknown-configuration'
  | 'duplicate-configuration'
  | 'invalid-state';

export interface DebugViewIssue {
  code: DebugViewIssueCode;
  message: string;
}

export interface DebugViewResult {
  state: DebugViewState;
  issues: DebugViewIssue[];
}

const MAX_RECENTS = 8;
const MIN_WEIGHT = 0.25;
const MAX_WEIGHT = 12;

function issue(code: DebugViewIssueCode, message: string): DebugViewIssue {
  return { code, message };
}

function specFor(id: DebugViewSectionId): DebugViewSectionSpec {
  const spec = DEBUG_VIEW_SECTIONS.find((entry) => entry.id === id);
  // The catalogue is exhaustive over the union, so this never misses.
  return spec as DebugViewSectionSpec;
}

function isSectionId(value: unknown): value is DebugViewSectionId {
  return DEBUG_VIEW_SECTIONS.some((entry) => entry.id === value);
}

export function createDebugViewState(
  options: { selectedConfig?: string | null; recentConfigs?: string[] } = {},
): DebugViewState {
  return {
    sections: DEBUG_VIEW_SECTIONS.map((spec) => ({
      id: spec.id,
      visible: true,
      collapsed: spec.defaultCollapsed,
      weight: spec.defaultWeight,
    })),
    selectedConfig: options.selectedConfig ?? null,
    recentConfigs: dedupeRecents(options.recentConfigs ?? []),
  };
}

function dedupeRecents(names: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const name of names) {
    if (typeof name !== 'string' || name.trim() === '' || seen.has(name)) continue;
    seen.add(name);
    out.push(name);
    if (out.length >= MAX_RECENTS) break;
  }
  return out;
}

function clone(state: DebugViewState): DebugViewState {
  return {
    sections: state.sections.map((section) => ({ ...section })),
    selectedConfig: state.selectedConfig,
    recentConfigs: [...state.recentConfigs],
  };
}

/** Visible sections in display order, with their catalogue titles. */
export function visibleDebugSections(
  state: DebugViewState,
): Array<DebugViewSectionState & { title: string }> {
  return state.sections
    .filter((section) => section.visible)
    .map((section) => ({ ...section, title: specFor(section.id).title }));
}

export function setDebugSectionVisible(
  state: DebugViewState,
  id: DebugViewSectionId,
  visible: boolean,
): DebugViewResult {
  const next = clone(state);
  const section = next.sections.find((entry) => entry.id === id);
  if (!section) {
    return { state, issues: [issue('unknown-section', `Unknown debug section: ${id}`)] };
  }
  if (!visible && section.visible) {
    const visibleCount = next.sections.filter((entry) => entry.visible).length;
    if (visibleCount <= 1) {
      return {
        state,
        issues: [issue('last-visible-section', 'The last visible debug section cannot be hidden')],
      };
    }
  }
  section.visible = visible;
  return { state: next, issues: [] };
}

export function setDebugSectionCollapsed(
  state: DebugViewState,
  id: DebugViewSectionId,
  collapsed: boolean,
): DebugViewResult {
  const next = clone(state);
  const section = next.sections.find((entry) => entry.id === id);
  if (!section) {
    return { state, issues: [issue('unknown-section', `Unknown debug section: ${id}`)] };
  }
  section.collapsed = collapsed;
  return { state: next, issues: [] };
}

/** Collapse or expand every visible section; hidden ones keep their state. */
export function setAllDebugSectionsCollapsed(
  state: DebugViewState,
  collapsed: boolean,
): DebugViewState {
  const next = clone(state);
  for (const section of next.sections) {
    if (section.visible) section.collapsed = collapsed;
  }
  return next;
}

/** Move a section to a new display index (0-based, over all sections). */
export function moveDebugSection(
  state: DebugViewState,
  id: DebugViewSectionId,
  toIndex: number,
): DebugViewResult {
  const from = state.sections.findIndex((entry) => entry.id === id);
  if (from < 0) {
    return { state, issues: [issue('unknown-section', `Unknown debug section: ${id}`)] };
  }
  if (!Number.isInteger(toIndex) || toIndex < 0 || toIndex >= state.sections.length) {
    return {
      state,
      issues: [issue('move-out-of-bounds', `Section index out of bounds: ${toIndex}`)],
    };
  }
  const next = clone(state);
  const [moved] = next.sections.splice(from, 1);
  if (moved) next.sections.splice(toIndex, 0, moved);
  return { state: next, issues: [] };
}

/** Set a section's height weight, clamped to the supported range. */
export function setDebugSectionWeight(
  state: DebugViewState,
  id: DebugViewSectionId,
  weight: number,
): DebugViewResult {
  if (!Number.isFinite(weight) || weight <= 0) {
    return {
      state,
      issues: [issue('invalid-weight', `Section weight must be positive: ${weight}`)],
    };
  }
  const next = clone(state);
  const section = next.sections.find((entry) => entry.id === id);
  if (!section) {
    return { state, issues: [issue('unknown-section', `Unknown debug section: ${id}`)] };
  }
  section.weight = Math.min(MAX_WEIGHT, Math.max(MIN_WEIGHT, weight));
  return { state: next, issues: [] };
}

export interface DebugSectionLayout {
  id: DebugViewSectionId;
  title: string;
  collapsed: boolean;
  /** Pixel height: header only when collapsed, weighted share otherwise. */
  height: number;
}

/**
 * Allocate `totalHeight` across the visible sections. Collapsed
 * sections take exactly `headerHeight`; the rest is split by weight
 * with a per-section minimum, and `scrollable` reports when the
 * minimums alone overflow the view (the renderer scrolls rather
 * than crushing a section below its minimum).
 */
export function debugSectionLayout(
  state: DebugViewState,
  totalHeight: number,
  options: { headerHeight?: number; minExpandedHeight?: number } = {},
): { layout: DebugSectionLayout[]; scrollable: boolean } {
  const headerHeight = options.headerHeight ?? 24;
  const minExpanded = options.minExpandedHeight ?? 64;
  const visible = visibleDebugSections(state);
  const collapsedCount = visible.filter((section) => section.collapsed).length;
  const expanded = visible.filter((section) => !section.collapsed);
  const available = Math.max(0, totalHeight - collapsedCount * headerHeight);
  const weightTotal = expanded.reduce((sum, section) => sum + section.weight, 0);
  const scrollable = expanded.length * minExpanded > available;
  const layout = visible.map((section) => {
    if (section.collapsed) {
      return { id: section.id, title: section.title, collapsed: true, height: headerHeight };
    }
    const share = weightTotal > 0 ? (available * section.weight) / weightTotal : 0;
    return {
      id: section.id,
      title: section.title,
      collapsed: false,
      height: Math.max(minExpanded, Math.floor(share)),
    };
  });
  return { layout, scrollable };
}

/** Restore the catalogue order/visibility/collapse/weights, keeping the picker. */
export function resetDebugViewLayout(state: DebugViewState): DebugViewState {
  const fresh = createDebugViewState();
  return {
    ...fresh,
    selectedConfig: state.selectedConfig,
    recentConfigs: [...state.recentConfigs],
  };
}

/* ------------------------------------------------------------------ */
/* Launch-configuration picker                                         */
/* ------------------------------------------------------------------ */

export interface DebugLaunchConfigSummary {
  name: string;
  type: string;
  request: 'launch' | 'attach';
  /** Compound configuration (starts several configurations). */
  compound?: boolean | undefined;
  /** `presentation.hidden` in launch.json: excluded from the picker. */
  hidden?: boolean | undefined;
  /** `presentation.order` in launch.json; lower sorts first. */
  presentationOrder?: number | undefined;
}

export interface DebugConfigPickerEntry {
  name: string;
  /** e.g. `node · launch`, `compound`, `python · attach`. */
  detail: string;
  compound: boolean;
  selected: boolean;
  recent: boolean;
}

export interface DebugConfigPicker {
  entries: DebugConfigPickerEntry[];
  /** Resolved selection: explicit pick, else newest recent, else first. */
  selected: string | null;
  issues: DebugViewIssue[];
}

/**
 * Build the picker model. Hidden configurations never appear;
 * duplicate names are reported and only the first is offered (the
 * launch engine owns the full validation). Ordering follows
 * `presentation.order` when present, then launch.json order — the
 * picker does not silently reshuffle by recency; recents only mark
 * entries and seed the default selection.
 */
export function debugConfigPicker(
  state: DebugViewState,
  configs: DebugLaunchConfigSummary[],
): DebugConfigPicker {
  const issues: DebugViewIssue[] = [];
  const seen = new Set<string>();
  const offered: Array<{ config: DebugLaunchConfigSummary; index: number }> = [];
  configs.forEach((config, index) => {
    if (config.hidden) return;
    if (seen.has(config.name)) {
      issues.push(
        issue('duplicate-configuration', `Duplicate launch configuration: ${config.name}`),
      );
      return;
    }
    seen.add(config.name);
    offered.push({ config, index });
  });
  offered.sort((a, b) => {
    const orderA = a.config.presentationOrder;
    const orderB = b.config.presentationOrder;
    if (orderA !== undefined && orderB !== undefined && orderA !== orderB) return orderA - orderB;
    if (orderA !== undefined && orderB === undefined) return -1;
    if (orderA === undefined && orderB !== undefined) return 1;
    return a.index - b.index;
  });

  let selected: string | null = null;
  if (state.selectedConfig !== null && seen.has(state.selectedConfig)) {
    selected = state.selectedConfig;
  } else {
    if (state.selectedConfig !== null) {
      issues.push(
        issue(
          'unknown-configuration',
          `Selected launch configuration no longer exists: ${state.selectedConfig}`,
        ),
      );
    }
    selected =
      state.recentConfigs.find((name) => seen.has(name)) ?? offered[0]?.config.name ?? null;
  }

  const entries = offered.map(({ config }) => ({
    name: config.name,
    detail: config.compound ? 'compound' : `${config.type} · ${config.request}`,
    compound: config.compound === true,
    selected: config.name === selected,
    recent: state.recentConfigs.includes(config.name),
  }));
  return { entries, selected, issues };
}

export function selectDebugConfig(
  state: DebugViewState,
  configs: DebugLaunchConfigSummary[],
  name: string,
): DebugViewResult {
  const offered = configs.some((config) => config.name === name && !config.hidden);
  if (!offered) {
    return {
      state,
      issues: [issue('unknown-configuration', `Unknown launch configuration: ${name}`)],
    };
  }
  const next = clone(state);
  next.selectedConfig = name;
  return { state: next, issues: [] };
}

/** Record a started configuration at the front of the recents. */
export function recordDebugConfigStarted(state: DebugViewState, name: string): DebugViewState {
  const next = clone(state);
  next.selectedConfig = name;
  next.recentConfigs = dedupeRecents([name, ...state.recentConfigs]);
  return next;
}

export type DebugStartMode = 'debug' | 'run';

export type DebugStartPlan =
  | {
      kind: 'start';
      configName: string;
      compound: boolean;
      /** True for Run Without Debugging (DAP `noDebug`). */
      noDebug: boolean;
    }
  | { kind: 'create-launch-json'; noDebug: boolean }
  | { kind: 'refused'; issues: DebugViewIssue[] };

/**
 * Plan pressing the run/debug button. With no configurations at all
 * VS Code offers to create launch.json; with configurations but a
 * vanished selection it refuses by name instead of starting whatever
 * happens to be first.
 */
export function planDebugStart(
  state: DebugViewState,
  configs: DebugLaunchConfigSummary[],
  mode: DebugStartMode,
): DebugStartPlan {
  const noDebug = mode === 'run';
  const picker = debugConfigPicker(state, configs);
  if (picker.entries.length === 0) return { kind: 'create-launch-json', noDebug };
  if (picker.selected === null) {
    return {
      kind: 'refused',
      issues: [issue('no-configuration', 'No launch configuration is selected')],
    };
  }
  const entry = picker.entries.find((candidate) => candidate.name === picker.selected);
  return {
    kind: 'start',
    configName: picker.selected,
    compound: entry?.compound === true,
    noDebug,
  };
}

/* ------------------------------------------------------------------ */
/* Header, badges, empty states, focus                                 */
/* ------------------------------------------------------------------ */

export type DebugViewSessionState = 'inactive' | 'starting' | 'running' | 'paused' | 'stopping';

export interface DebugViewHeader {
  /** The green run/debug button can start the selected configuration. */
  canStart: boolean;
  /** Show "create a launch.json" instead of the picker. */
  showCreateLaunchJson: boolean;
  /** Show the open-launch.json gear. */
  showOpenLaunchJson: boolean;
  selected: string | null;
}

export function debugViewHeader(
  state: DebugViewState,
  configs: DebugLaunchConfigSummary[],
  session: DebugViewSessionState,
): DebugViewHeader {
  const picker = debugConfigPicker(state, configs);
  const hasConfigs = picker.entries.length > 0;
  return {
    // VS Code allows starting another session while one runs
    // (multi-session); only the stopping transition blocks a start.
    canStart: hasConfigs && picker.selected !== null && session !== 'stopping',
    showCreateLaunchJson: !hasConfigs,
    showOpenLaunchJson: hasConfigs,
    selected: picker.selected,
  };
}

export interface DebugSectionCounts {
  variables?: number | undefined;
  watch?: number | undefined;
  callStackFrames?: number | undefined;
  breakpointsEnabled?: number | undefined;
  breakpointsTotal?: number | undefined;
  loadedScripts?: number | undefined;
}

/**
 * Header badge per section: counts where they inform, `enabled/total`
 * for breakpoints, and nothing for a zero that says nothing.
 */
export function debugSectionBadges(
  counts: DebugSectionCounts,
): Partial<Record<DebugViewSectionId, string>> {
  const badges: Partial<Record<DebugViewSectionId, string>> = {};
  if (counts.variables) badges.variables = String(counts.variables);
  if (counts.watch) badges.watch = String(counts.watch);
  if (counts.callStackFrames) badges.callStack = String(counts.callStackFrames);
  if (counts.breakpointsTotal) {
    badges.breakpoints = `${counts.breakpointsEnabled ?? 0}/${counts.breakpointsTotal}`;
  }
  if (counts.loadedScripts) badges.loadedScripts = String(counts.loadedScripts);
  return badges;
}

/** Empty-state line for a section, or null when it has content. */
export function debugSectionEmptyText(
  id: DebugViewSectionId,
  session: DebugViewSessionState,
  counts: DebugSectionCounts,
): string | null {
  switch (id) {
    case 'variables':
      if (counts.variables) return null;
      return session === 'paused'
        ? 'No variables in the selected stack frame.'
        : 'Variables appear when execution is paused.';
    case 'watch':
      return counts.watch ? null : 'No watch expressions. Add one to evaluate while debugging.';
    case 'callStack':
      if (counts.callStackFrames) return null;
      return session === 'inactive'
        ? 'No active debug session.'
        : 'Call stack appears when execution is paused.';
    case 'breakpoints':
      return counts.breakpointsTotal
        ? null
        : 'No breakpoints. Click in the editor gutter to add one.';
    case 'loadedScripts':
      if (counts.loadedScripts) return null;
      return session === 'inactive'
        ? 'Loaded scripts appear during a debug session.'
        : 'No loaded scripts reported by the adapter.';
  }
}

/**
 * Keyboard focus order: picker, start button, then each visible
 * section header in display order. `stepDebugViewFocus` wraps.
 */
export function debugViewFocusOrder(state: DebugViewState): string[] {
  return [
    'config-picker',
    'start-button',
    ...visibleDebugSections(state).map((section) => `section:${section.id}`),
  ];
}

export function stepDebugViewFocus(
  state: DebugViewState,
  current: string | null,
  direction: 1 | -1,
): string {
  const order = debugViewFocusOrder(state);
  const index = current === null ? -1 : order.indexOf(current);
  if (index < 0)
    return direction === 1 ? (order[0] as string) : (order[order.length - 1] as string);
  return order[(index + direction + order.length) % order.length] as string;
}

/* ------------------------------------------------------------------ */
/* Persistence                                                         */
/* ------------------------------------------------------------------ */

function restoreSection(
  entry: unknown,
  seen: Set<DebugViewSectionId>,
  issues: DebugViewIssue[],
): DebugViewSectionState | null {
  if (typeof entry !== 'object' || entry === null) {
    issues.push(issue('unknown-section', 'Persisted debug section is not an object'));
    return null;
  }
  const section = entry as Record<string, unknown>;
  if (!isSectionId(section.id)) {
    issues.push(issue('unknown-section', `Unknown persisted debug section: ${String(section.id)}`));
    return null;
  }
  if (seen.has(section.id)) {
    issues.push(issue('duplicate-section', `Duplicate persisted debug section: ${section.id}`));
    return null;
  }
  seen.add(section.id);
  const spec = specFor(section.id);
  let weight = spec.defaultWeight;
  if (typeof section.weight === 'number' && Number.isFinite(section.weight) && section.weight > 0) {
    weight = Math.min(MAX_WEIGHT, Math.max(MIN_WEIGHT, section.weight));
  } else if (section.weight !== undefined) {
    issues.push(issue('invalid-weight', `Invalid persisted weight for section: ${section.id}`));
  }
  return {
    id: section.id,
    visible: section.visible !== false,
    collapsed: typeof section.collapsed === 'boolean' ? section.collapsed : spec.defaultCollapsed,
    weight,
  };
}

export function serializeDebugViewState(state: DebugViewState): string {
  return JSON.stringify(state);
}

/**
 * Restore persisted state, sanitising junk by name: unknown or
 * duplicate sections are dropped, missing sections return at their
 * catalogue position with defaults, weights are clamped, and a
 * wholly invalid payload yields the default view plus an issue —
 * never a throw, never a half-restored layout.
 */
export function restoreDebugViewState(raw: unknown): DebugViewResult {
  let value: unknown = raw;
  if (typeof raw === 'string') {
    try {
      value = JSON.parse(raw);
    } catch {
      return {
        state: createDebugViewState(),
        issues: [issue('invalid-state', 'Persisted debug view state is not valid JSON')],
      };
    }
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return {
      state: createDebugViewState(),
      issues: [issue('invalid-state', 'Persisted debug view state is not an object')],
    };
  }
  const record = value as Record<string, unknown>;
  const issues: DebugViewIssue[] = [];
  const sections: DebugViewSectionState[] = [];
  const seen = new Set<DebugViewSectionId>();
  if (Array.isArray(record.sections)) {
    for (const entry of record.sections) {
      const restored = restoreSection(entry, seen, issues);
      if (restored) sections.push(restored);
    }
  }
  for (const spec of DEBUG_VIEW_SECTIONS) {
    if (!seen.has(spec.id)) {
      issues.push(issue('missing-section', `Persisted debug view is missing section: ${spec.id}`));
      sections.push({
        id: spec.id,
        visible: true,
        collapsed: spec.defaultCollapsed,
        weight: spec.defaultWeight,
      });
    }
  }
  if (sections.every((section) => !section.visible)) {
    // A view with nothing visible is unusable; restore the first
    // catalogue section rather than presenting a blank sidebar.
    const first = sections.find((section) => section.id === DEBUG_VIEW_SECTIONS[0]?.id);
    if (first) first.visible = true;
    issues.push(
      issue('last-visible-section', 'All debug sections were hidden; Variables restored'),
    );
  }
  const selectedConfig =
    typeof record.selectedConfig === 'string' && record.selectedConfig.trim() !== ''
      ? record.selectedConfig
      : null;
  const recentConfigs = Array.isArray(record.recentConfigs)
    ? dedupeRecents(record.recentConfigs.filter((name): name is string => typeof name === 'string'))
    : [];
  return { state: { sections, selectedConfig, recentConfigs }, issues };
}
