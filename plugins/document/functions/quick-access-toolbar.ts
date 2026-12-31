/**
 * Quick Access Toolbar engine (document.md §1): the default
 * Save / Undo / Redo / Print strip plus user-customised commands,
 * their order, and placement above or below the ribbon. Pure: the
 * bar renders from the normalised config, persistence stores it
 * as-is, and every customise operation returns a new config.
 * Form follows function.
 */

export interface QuickAccessCommand {
  id: string;
  label: string;
}

/** Commands the customise picker can place on the toolbar. */
export const QUICK_ACCESS_COMMANDS: readonly QuickAccessCommand[] = [
  { id: 'save', label: 'Save' },
  { id: 'undo', label: 'Undo' },
  { id: 'redo', label: 'Redo' },
  { id: 'print', label: 'Print' },
  { id: 'new', label: 'New' },
  { id: 'open', label: 'Open' },
  { id: 'save-as', label: 'Save As' },
  { id: 'cut', label: 'Cut' },
  { id: 'copy', label: 'Copy' },
  { id: 'paste', label: 'Paste' },
  { id: 'find', label: 'Find' },
  { id: 'replace', label: 'Replace' },
  { id: 'spelling-grammar', label: 'Spelling & Grammar' },
  { id: 'word-count', label: 'Word Count' },
];

const KNOWN_IDS: ReadonlySet<string> = new Set(QUICK_ACCESS_COMMANDS.map((c) => c.id));

export function isQuickAccessCommandId(value: unknown): value is string {
  return typeof value === 'string' && KNOWN_IDS.has(value);
}

export type QuickAccessPosition = 'above-ribbon' | 'below-ribbon';

export interface QuickAccessToolbarConfig {
  /** Command ids in display order; each known id at most once. */
  commands: string[];
  position: QuickAccessPosition;
  showLabels: boolean;
}

export const DEFAULT_QUICK_ACCESS_COMMANDS: readonly string[] = ['save', 'undo', 'redo', 'print'];

export function defaultQuickAccessToolbar(): QuickAccessToolbarConfig {
  return {
    commands: [...DEFAULT_QUICK_ACCESS_COMMANDS],
    position: 'above-ribbon',
    showLabels: false,
  };
}

function normalizeCommands(value: unknown): string[] {
  if (!Array.isArray(value)) return [...DEFAULT_QUICK_ACCESS_COMMANDS];
  const seen = new Set<string>();
  const commands: string[] = [];
  for (const entry of value) {
    if (!isQuickAccessCommandId(entry) || seen.has(entry)) continue;
    seen.add(entry);
    commands.push(entry);
  }
  return commands;
}

function normalizePosition(value: unknown): QuickAccessPosition {
  return value === 'below-ribbon' || value === 'below' ? 'below-ribbon' : 'above-ribbon';
}

/**
 * Junk-tolerant parse of a persisted/imported config. A bare array is
 * the command list; an object carries commands/position/showLabels.
 * Unknown or duplicated command ids drop out, order is preserved,
 * and an explicitly empty list stays empty (toolbar hidden by the
 * user is a choice, not corruption).
 */
export function normalizeQuickAccessToolbar(value: unknown): QuickAccessToolbarConfig {
  if (Array.isArray(value)) {
    return { commands: normalizeCommands(value), position: 'above-ribbon', showLabels: false };
  }
  const v = (value ?? {}) as Record<string, unknown>;
  return {
    commands: normalizeCommands(v.commands),
    position: normalizePosition(v.position),
    showLabels: v.showLabels === true,
  };
}

/** Append a known command; unknown or already-present is a no-op. */
export function addQuickAccessCommand(
  config: QuickAccessToolbarConfig,
  id: string,
): QuickAccessToolbarConfig {
  if (!isQuickAccessCommandId(id) || config.commands.includes(id)) return config;
  return { ...config, commands: [...config.commands, id] };
}

export function removeQuickAccessCommand(
  config: QuickAccessToolbarConfig,
  id: string,
): QuickAccessToolbarConfig {
  if (!config.commands.includes(id)) return config;
  return { ...config, commands: config.commands.filter((c) => c !== id) };
}

export function toggleQuickAccessCommand(
  config: QuickAccessToolbarConfig,
  id: string,
): QuickAccessToolbarConfig {
  return config.commands.includes(id)
    ? removeQuickAccessCommand(config, id)
    : addQuickAccessCommand(config, id);
}

/** Move a command one step (-1/+1); edges and unknown ids are no-ops. */
export function moveQuickAccessCommand(
  config: QuickAccessToolbarConfig,
  id: string,
  direction: -1 | 1,
): QuickAccessToolbarConfig {
  const from = config.commands.indexOf(id);
  const to = from + direction;
  if (from < 0 || to < 0 || to >= config.commands.length) return config;
  const commands = [...config.commands];
  const [moved] = commands.splice(from, 1);
  if (moved === undefined) return config;
  commands.splice(to, 0, moved);
  return { ...config, commands };
}

/** Catalogue commands not yet on the toolbar, for the picker. */
export function availableQuickAccessCommands(
  config: QuickAccessToolbarConfig,
): QuickAccessCommand[] {
  return QUICK_ACCESS_COMMANDS.filter((c) => !config.commands.includes(c.id));
}
