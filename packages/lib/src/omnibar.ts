import {
  type ComponentType,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
  useEffect,
  useId,
  useSyncExternalStore,
} from 'react';
import { registerCommand } from './keybindings';
import { getShellHost } from './shell-host/get-shell-host';
import { onShellHostRegistered } from './shell-host/on-shell-host-registered';

/**
 * Omnibar hook system (mirror of lib/toolbar.ts).
 *
 * Panels ("apps") are content-only: instead of rendering their own address /
 * search / message bar, they register an omnibar contribution here. The shell
 * omnibar (every placement: titlebar, statusbar, sidebar, floating) renders
 * the contribution of the *active* panel — placeholder, value, suggestions,
 * submit. There is no scope pill in the bar: the navigator select
 * (LocationSwitcher) configures the omnibar context — a panel/file/etc.
 * entry means panel context, its Workspace entry means workspace (global)
 * context, which falls back to the global command palette. Cmd+K opens the
 * palette without discarding a chosen Workspace context.
 *
 * A panel calls `useOmnibarContribution(panelIdOrPrefix, contribution)` on
 * every render with fresh closures. The registry swaps callbacks silently
 * when the visible signature (placeholder/modeLabel/value/…) is unchanged, so
 * subscribers only re-render on real changes; actions and suggestion
 * providers are always resolved fresh from the registry at event time, so
 * closures never go stale. Registrations are keyed by hook instance and
 * cleaned up on unmount; passing `null` withdraws a contribution.
 *
 * Matchers: an exact Dockview panel id ('git', 'agent', 'editor:packages/client/src/App.tsx',
 * 'browser:<id>', 'pdf:<id>') or a prefix ending in ':' ('editor:',
 * 'browser:', 'pdf:') matching every instance of that kind. Resolution:
 * exact beats prefix, longer prefix beats shorter, later registration wins
 * ties (a sub-component can override its panel, e.g. the SQL tab).
 *
 * Icons: use the shared AnimatedIcon wrapper (`@dockflow/lib/components/AnimatedIcon`,
 * lucide-react names: `Search`, `Earth`, `Lock`, `FileText`, …) wherever an
 * animated equivalent exists — it adds parent-hover triggering, class-based
 * sizing and reduced-motion/setting respect over raw lucide-animated.
 * Wrap missing glyphs with its `animatedIcon()` factory and add the export
 * there. Raw lucide-animated / lucide-react icons also satisfy OmnibarIcon
 * type-wise, but won't get parent-hover or reduced-motion handling.
 */

export type OmnibarIcon = ComponentType<{
  size?: number;
  className?: string;
  animateOnHover?: boolean;
}>;

export interface OmnibarSuggestion {
  /** Stable id, unique within the suggestion list. */
  id: string;
  label: string;
  /** Secondary text (path, hint, count…) shown muted beside/below the label. */
  description?: string | undefined;
  /** Animated icon component (preferred), or a rendered node (file-type/brand icons). */
  icon?: OmnibarIcon | ReactNode | undefined;
  /** Input value used on select when no onSelect/onSelectSuggestion handles it. */
  value?: string | undefined;
  /** Optional group heading in the dropdown. */
  group?: string | undefined;
  disabled?: boolean | undefined;
  /** Per-suggestion action; wins over the contribution's onSelectSuggestion. */
  onSelect?: (() => void) | undefined;
}

export interface OmnibarContribution {
  placeholder: string;
  /** Context label, e.g. 'Browser', 'Files', 'Agent' (palette header, aria). */
  modeLabel: string;
  /** Leading icon (lucide-animated preferred). */
  icon?: OmnibarIcon | undefined;
  /** Controlled value (browser URL, settings search, agent draft…). */
  value?: string | undefined;
  /** Seed for the uncontrolled input when this panel becomes active. */
  defaultValue?: string | undefined;
  onChange?: ((value: string) => void) | undefined;
  /** Enter (Shift+Enter inserts a newline when multiline). */
  onSubmit?: ((value: string) => void | Promise<void>) | undefined;
  /**
   * Suggestion provider, called debounced + race-safe when the input is
   * focused and the query changes (including the empty query on focus, for
   * recent/history lists). Errors are treated as an empty list.
   */
  suggestions?: ((query: string) => OmnibarSuggestion[] | Promise<OmnibarSuggestion[]>) | undefined;
  onSelectSuggestion?: ((suggestion: OmnibarSuggestion) => void) | undefined;
  keyboard?: {
    /** Runs before built-in handling; return true to claim the key. */
    onKeyDown?:
      | ((event: ReactKeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => boolean)
      | undefined;
  };
  /** Textarea with auto-grow (agent); Enter sends, Shift+Enter newline. */
  multiline?: boolean | undefined;
  /** Submit-button aria-label/tooltip; the button shows iff onSubmit is set. */
  submitLabel?: string | undefined;
  /** Clear the input after submit/select (agent, terminal). Default false. */
  clearOnSubmit?: boolean | undefined;
  /** Select all text on focus (URL bar). */
  selectOnFocus?: boolean | undefined;
  disabled?: boolean | undefined;
  inputType?: 'text' | 'url' | 'search' | 'password' | undefined;
  /** Default 150. */
  suggestionsDebounceMs?: number | undefined;
  /** Shown when the provider returns [] for a non-empty query. */
  emptySuggestionsLabel?: string | undefined;
}

export interface ActiveOmnibarContribution {
  contribution: OmnibarContribution;
  activePanelId: string;
  /** The matcher that won resolution (exact id or 'prefix:'). */
  matcher: string;
  /** Hook-instance key of the winning registration; changes on panel switch. */
  registrationKey: string;
}

interface Registration {
  matchers: string[];
  contribution: OmnibarContribution;
  signature: string;
  seq: number;
}

const registrations = new Map<string, Registration>();
const listeners = new Set<() => void>();
let version = 0;
let nextSeq = 0;

function emit() {
  version += 1;
  for (const listener of listeners) listener();
}

function signatureOf(matchers: string[], contribution: OmnibarContribution): string {
  const {
    placeholder,
    modeLabel,
    value,
    multiline,
    submitLabel,
    clearOnSubmit,
    selectOnFocus,
    disabled,
    inputType,
    emptySuggestionsLabel,
  } = contribution;
  return JSON.stringify({
    matchers,
    placeholder,
    modeLabel,
    value,
    multiline: Boolean(multiline),
    submitLabel,
    clearOnSubmit: Boolean(clearOnSubmit),
    selectOnFocus: Boolean(selectOnFocus),
    disabled: Boolean(disabled),
    inputType,
    emptySuggestionsLabel,
    hasSubmit: Boolean(contribution.onSubmit),
    hasSuggestions: Boolean(contribution.suggestions),
  });
}

/**
 * Register this component's omnibar contribution for a panel instance.
 * `panelIdOrPrefix` is an exact Dockview panel id, a 'prefix:' matcher for
 * per-instance panels, or an array of either. Pass `null` to withdraw.
 */
export function useOmnibarContribution(
  panelIdOrPrefix: string | string[],
  contribution: OmnibarContribution | null,
) {
  const instanceKey = useId();
  const matchers = Array.isArray(panelIdOrPrefix) ? panelIdOrPrefix : [panelIdOrPrefix];
  const signature = contribution ? signatureOf(matchers, contribution) : null;

  // Runs after every render: always store the latest closures, but only
  // notify subscribers when the visible structure actually changed.
  useEffect(() => {
    if (!contribution || signature === null) {
      if (registrations.delete(instanceKey)) emit();
      return;
    }
    const existing = registrations.get(instanceKey);
    registrations.set(instanceKey, {
      matchers,
      contribution,
      signature,
      seq: existing?.seq ?? nextSeq++,
    });
    if (!existing || existing.signature !== signature) emit();
  });

  useEffect(
    () => () => {
      if (registrations.delete(instanceKey)) emit();
    },
    [instanceKey],
  );
}

function matcherScore(matcher: string, activePanelId: string): number {
  if (matcher === activePanelId) return 1000 + matcher.length;
  if (matcher.endsWith(':') && activePanelId.startsWith(matcher)) return matcher.length;
  return -1;
}

/** Winning contribution for a panel id, resolved fresh (latest closures). */
export function resolveOmnibarContribution(
  activePanelId: string | null,
): ActiveOmnibarContribution | null {
  if (!activePanelId) return null;
  let best: (ActiveOmnibarContribution & { score: number; seq: number }) | null = null;
  for (const [registrationKey, registration] of registrations) {
    for (const matcher of registration.matchers) {
      const score = matcherScore(matcher, activePanelId);
      if (score < 0) continue;
      if (!best || score > best.score || (score === best.score && registration.seq > best.seq)) {
        best = {
          contribution: registration.contribution,
          activePanelId,
          matcher,
          registrationKey,
          score,
          seq: registration.seq,
        };
      }
    }
  }
  if (!best) return null;
  const { score: _score, seq: _seq, ...resolved } = best;
  return resolved;
}

/** Contribution of the currently active panel, resolved fresh. Use at event
 * time (submit/suggestions/keyboard) so closures are never stale. */
export function getActiveOmnibarContribution(): ActiveOmnibarContribution | null {
  return resolveOmnibarContribution(getShellHost().activePanelId());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Contribution of the currently active panel, for rendering. */
export function useActiveOmnibarContribution(): ActiveOmnibarContribution | null {
  const activePanelId = useSyncExternalStore(
    (listener) => getShellHost().subscribeActivePanel(listener),
    () => getShellHost().activePanelId(),
    () => getShellHost().activePanelId(),
  );
  useSyncExternalStore(
    subscribe,
    () => version,
    () => version,
  );
  return resolveOmnibarContribution(activePanelId);
}

/* ------------------------------------------------------------------ */
/* Global / palette mode state                                         */
/* ------------------------------------------------------------------ */

let workspaceOverride = false;
let paletteOpen = false;
const modeListeners = new Set<() => void>();
let modeVersion = 0;

function emitMode() {
  modeVersion += 1;
  for (const listener of modeListeners) listener();
}

function subscribeMode(listener: () => void): () => void {
  modeListeners.add(listener);
  return () => modeListeners.delete(listener);
}

/** Set the omnibar context: true = Workspace (global search/palette),
 * false = the active panel's contribution. Driven by the navigator
 * select; legacy name kept for existing callers. */
export function setOmnibarGlobalMode(on: boolean) {
  if (workspaceOverride === on) return;
  workspaceOverride = on;
  emitMode();
}

/** Navigator select picked Workspace: omnibar searches globally. */
export function setOmnibarWorkspaceContext() {
  setOmnibarGlobalMode(true);
}

/** Navigator select picked a panel/file/etc.: omnibar follows it. */
export function setOmnibarPanelContext() {
  setOmnibarGlobalMode(false);
}

/** Synced by CommandPalette: Cmd+K opens the palette over the current
 * context; closing it returns to that context (a Workspace context chosen
 * in the navigator select survives the palette). */
export function setOmnibarPaletteOpen(open: boolean) {
  if (paletteOpen === open) return;
  paletteOpen = open;
  emitMode();
}

/** Open the global command palette (existing dockflow:open-palette event). */
export function openGlobalPalette() {
  setOmnibarGlobalMode(true);
  window.dispatchEvent(new CustomEvent('dockflow:open-palette'));
}

export interface OmnibarModeState {
  /** 'global' in Workspace context, while the palette is open, or when no
   * panel contribution matches. */
  mode: 'panel' | 'global';
  /** True when the navigator select set the Workspace context. */
  workspaceContext: boolean;
  globalOverride: boolean;
  paletteOpen: boolean;
  setGlobalOverride: (on: boolean) => void;
}

export function useOmnibarMode(): OmnibarModeState {
  const active = useActiveOmnibarContribution();
  useSyncExternalStore(
    subscribeMode,
    () => modeVersion,
    () => modeVersion,
  );
  return {
    mode: workspaceOverride || paletteOpen || !active ? 'global' : 'panel',
    workspaceContext: workspaceOverride,
    globalOverride: workspaceOverride,
    paletteOpen,
    setGlobalOverride: setOmnibarGlobalMode,
  };
}

// A newly activated panel's contribution takes over the bar again. The
// app store stays in the client, registered as the shell host; attach
// once it registers (registration merges, so guard the subscription).
let activePanelSubscribed = false;
let previousActivePanelId: string | null = null;
onShellHostRegistered((host) => {
  if (activePanelSubscribed) return;
  activePanelSubscribed = true;
  previousActivePanelId = host.activePanelId();
  host.subscribeActivePanel((activePanelId) => {
    if (activePanelId !== previousActivePanelId && !paletteOpen) {
      setOmnibarGlobalMode(false);
    }
    previousActivePanelId = activePanelId;
  });
});

/* ------------------------------------------------------------------ */
/* Focus (mod+l)                                                       */
/* ------------------------------------------------------------------ */

const focusHandlers: Array<() => void> = [];

/** Omnibar placements register how to focus their input; returns unregister. */
export function registerOmnibarFocusHandler(handler: () => void): () => void {
  focusHandlers.push(handler);
  return () => {
    const index = focusHandlers.indexOf(handler);
    if (index >= 0) focusHandlers.splice(index, 1);
  };
}

/** Focus + select the omnibar input. False when no placement is mounted
 * (hidden), in which case callers fall back to the palette. */
export function focusOmnibar(): boolean {
  const handler = focusHandlers[focusHandlers.length - 1];
  if (!handler) return false;
  handler();
  return true;
}

// Address-bar convention; panels (Browser) rely on this instead of their own
// mod+l. Fires while typing (mod combo) including in Monaco, via App's
// central keybinding listener.
registerCommand({
  id: 'omnibar.focus',
  label: 'Focus omnibar',
  category: 'General',
  defaultBinding: 'mod+l',
  handler: () => {
    if (!focusOmnibar()) openGlobalPalette();
  },
});

/* ------------------------------------------------------------------ */
/* Submit bridge (send path lives in a child view, e.g. Agent)          */
/* ------------------------------------------------------------------ */

const submitBridges = new Map<string, (value: string) => void>();

/** Child view registers its submit handler for a panel (latest wins). */
export function useOmnibarSubmitBridge(panelId: string, handler: ((value: string) => void) | null) {
  useEffect(() => {
    if (!handler) return;
    submitBridges.set(panelId, handler);
    return () => {
      if (submitBridges.get(panelId) === handler) submitBridges.delete(panelId);
    };
  });
}

/** Forward an omnibar submit to the panel's bridged handler, if any. */
export function runOmnibarSubmitBridge(panelId: string, value: string): boolean {
  const handler = submitBridges.get(panelId);
  if (!handler) return false;
  handler(value);
  return true;
}

/* ------------------------------------------------------------------ */
/* Shared file-search suggestions (Files + Code panels)                */
/* ------------------------------------------------------------------ */

/** Structural subset of the tRPC client used by fileSearchSuggestions. */
export interface FileSearchClient {
  files: {
    search: {
      query: (input: {
        query: string;
      }) => Promise<{ results: Array<{ path: string; line: number | null; preview: string }> }>;
    };
  };
}

/**
 * Filename + ripgrep content matches from `files.search`, as suggestions
 * whose select opens the file. Empty query yields no suggestions (callers
 * prepend recent/open files themselves if wanted).
 */
export async function fileSearchSuggestions(
  client: FileSearchClient,
  query: string,
  openFile: (path: string) => void,
  limit = 12,
  icon?: OmnibarIcon,
): Promise<OmnibarSuggestion[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];
  const { results } = await client.files.search.query({ query: trimmed });
  return results.slice(0, limit).map((result) => ({
    id: `file:${result.path}:${result.line ?? 'name'}`,
    label: result.line ? `${result.path}:${result.line}` : result.path,
    description: result.line ? result.preview : undefined,
    icon,
    value: result.path,
    group: 'Files',
    onSelect: () => openFile(result.path),
  }));
}
