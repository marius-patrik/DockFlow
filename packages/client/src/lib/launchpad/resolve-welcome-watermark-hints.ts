/**
 * Welcome watermark keybinding hints (VS Code parity §16): the empty
 * editor watermark lists Show All Commands / Go to File / Toggle
 * Terminal / Toggle Sidebar / Zen Mode with the key that actually
 * runs each one. A profile keymap binds the VS Code alias ids
 * (`workbench.action.showCommands` mod+shift+p vs
 * `workbench.action.quickOpen` mod+p), while the canonical Dockflow
 * command behind both is the single `palette.open` — reading only
 * the canonical id showed the same wrong key on both rows. Each row
 * therefore names its candidate command ids in preference order: an
 * explicitly bound alias wins, the canonical command is the fallback
 * for profiles that bind no alias. Pure: the component feeds the
 * registry's `bindingLabel` in.
 */

type WatermarkLabelKey =
  | 'launchpad.watermarkCommands'
  | 'launchpad.watermarkFile'
  | 'launchpad.watermarkTerminal'
  | 'launchpad.watermarkSidebar'
  | 'launchpad.watermarkZen';

interface WatermarkHintRow {
  labelKey: WatermarkLabelKey;
  commandIds: readonly string[];
}

export interface WelcomeWatermarkHint {
  labelKey: WatermarkLabelKey;
  bindingLabel: string;
}

const WATERMARK_HINT_ROWS: readonly WatermarkHintRow[] = [
  {
    labelKey: 'launchpad.watermarkCommands',
    commandIds: ['workbench.action.showCommands', 'palette.open'],
  },
  {
    labelKey: 'launchpad.watermarkFile',
    commandIds: ['workbench.action.quickOpen', 'palette.open'],
  },
  {
    labelKey: 'launchpad.watermarkTerminal',
    commandIds: [
      'workbench.action.terminal.toggleTerminal',
      'terminal.toggle',
      'view.toggle-secondary-panel',
    ],
  },
  {
    labelKey: 'launchpad.watermarkSidebar',
    commandIds: ['workbench.action.toggleSidebarVisibility', 'view.toggle-sidebar'],
  },
  {
    labelKey: 'launchpad.watermarkZen',
    commandIds: ['workbench.action.toggleZenMode', 'view.toggle-zen'],
  },
];

/**
 * Watermark rows with their effective binding label, in display
 * order. A row whose candidates are all unbound is dropped: a hint
 * with no key teaches nothing.
 */
export function resolveWelcomeWatermarkHints(
  labelFor: (commandId: string) => string,
): WelcomeWatermarkHint[] {
  const hints: WelcomeWatermarkHint[] = [];
  for (const row of WATERMARK_HINT_ROWS) {
    const bindingLabel = row.commandIds.map(labelFor).find((label) => label !== '') ?? '';
    if (bindingLabel !== '') hints.push({ labelKey: row.labelKey, bindingLabel });
  }
  return hints;
}
