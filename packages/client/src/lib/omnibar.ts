import type { ComponentType, KeyboardEvent as ReactKeyboardEvent, ReactNode } from 'react';
import { registerCommand } from '@/lib/register-command';
import { useAppStore } from '@/store/app-store';
import { focusOmnibar } from './focus-omnibar';
import { openGlobalPalette } from './open-global-palette';
import { setOmnibarGlobalMode } from './set-omnibar-global-mode';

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

export const registrations = new Map<string, Registration>();

export const listeners = new Set<() => void>();

export const modeListeners = new Set<() => void>();

/** Mutable omnibar state shared by the split omnibar units. */
export const omnibarState: {
  version: number;
  workspaceOverride: boolean;
  paletteOpen: boolean;
  modeVersion: number;
} = { version: 0, workspaceOverride: false, paletteOpen: false, modeVersion: 0 };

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

// A newly activated panel's contribution takes over the bar again.
useAppStore.subscribe((state, previous) => {
  if (state.activePanelId !== previous.activePanelId && !omnibarState.paletteOpen) {
    setOmnibarGlobalMode(false);
  }
});

export const focusHandlers: Array<() => void> = [];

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

export const submitBridges = new Map<string, (value: string) => void>();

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
export { fileSearchSuggestions } from './file-search-suggestions';
export { setOmnibarPaletteOpen } from './set-omnibar-palette-open';
export { useActiveOmnibarContribution } from './use-active-omnibar-contribution';
export { useOmnibarContribution } from './use-omnibar-contribution';
