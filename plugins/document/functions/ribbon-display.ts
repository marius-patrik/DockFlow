/**
 * Ribbon display options engine (document.md §1): the three Word
 * display modes — auto-hide, show tabs, show tabs and commands —
 * plus the visibility each mode resolves to for a given interaction
 * state. Pure: the bar component renders from the resolved shape,
 * persistence stores the mode id.
 * Form follows function.
 */

export type RibbonDisplayMode = 'auto-hide' | 'show-tabs' | 'show-tabs-and-commands';

export const RIBBON_DISPLAY_MODES: readonly RibbonDisplayMode[] = [
  'auto-hide',
  'show-tabs',
  'show-tabs-and-commands',
];

export const DEFAULT_RIBBON_DISPLAY_MODE: RibbonDisplayMode = 'show-tabs-and-commands';

const MODE_ALIASES: Readonly<Record<string, RibbonDisplayMode>> = {
  'auto-hide': 'auto-hide',
  autohide: 'auto-hide',
  hidden: 'auto-hide',
  'show-tabs': 'show-tabs',
  tabs: 'show-tabs',
  collapsed: 'show-tabs',
  'show-tabs-and-commands': 'show-tabs-and-commands',
  'tabs-and-commands': 'show-tabs-and-commands',
  commands: 'show-tabs-and-commands',
  full: 'show-tabs-and-commands',
  expanded: 'show-tabs-and-commands',
};

/** Junk-tolerant parse of a persisted/imported mode; default = full. */
export function normalizeRibbonDisplayMode(value: unknown): RibbonDisplayMode {
  if (typeof value !== 'string') return DEFAULT_RIBBON_DISPLAY_MODE;
  return MODE_ALIASES[value.trim().toLowerCase()] ?? DEFAULT_RIBBON_DISPLAY_MODE;
}

export interface RibbonInteractionState {
  /** Pointer is at the top edge / over the revealed ribbon. */
  pointerRevealing?: boolean;
  /** A tab was clicked (or Alt-key tab access requested the commands). */
  tabActivated?: boolean;
  /** Keyboard focus is inside the ribbon commands. */
  commandFocus?: boolean;
}

export interface RibbonVisibility {
  tabsVisible: boolean;
  commandsVisible: boolean;
  /** Revealed ribbon floats over the document instead of pushing it. */
  overlay: boolean;
}

/**
 * Visibility for a mode + interaction state. Auto-hide shows nothing
 * until revealed, then tabs and commands as an overlay. Show-tabs
 * keeps the tab row and reveals commands as an overlay on tab
 * activation or command focus. Show-tabs-and-commands always shows
 * both in flow.
 */
export function resolveRibbonVisibility(
  mode: RibbonDisplayMode,
  state: RibbonInteractionState = {},
): RibbonVisibility {
  const revealed = Boolean(state.pointerRevealing || state.tabActivated || state.commandFocus);
  switch (mode) {
    case 'auto-hide':
      return { tabsVisible: revealed, commandsVisible: revealed, overlay: revealed };
    case 'show-tabs': {
      const commands = Boolean(state.tabActivated || state.commandFocus);
      return { tabsVisible: true, commandsVisible: commands, overlay: commands };
    }
    case 'show-tabs-and-commands':
      return { tabsVisible: true, commandsVisible: true, overlay: false };
  }
}

/** Cycle through the modes in catalogue order (wraps both ways). */
export function nextRibbonDisplayMode(
  mode: RibbonDisplayMode,
  direction: 1 | -1 = 1,
): RibbonDisplayMode {
  const index = RIBBON_DISPLAY_MODES.indexOf(mode);
  const next = (index + direction + RIBBON_DISPLAY_MODES.length) % RIBBON_DISPLAY_MODES.length;
  return RIBBON_DISPLAY_MODES[next] ?? DEFAULT_RIBBON_DISPLAY_MODE;
}

/**
 * Ctrl+F1 collapse/expand: full collapses to tabs-only, tabs-only
 * expands back to full, and auto-hide expands to full (the explicit
 * keypress is a request to see the commands).
 */
export function toggleRibbonCollapsed(mode: RibbonDisplayMode): RibbonDisplayMode {
  return mode === 'show-tabs-and-commands' ? 'show-tabs' : 'show-tabs-and-commands';
}
