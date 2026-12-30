/**
 * VS Code extension status bar items, contract half (parity §8/§14,
 * PLAN row 49): the pure rules behind
 * `window.createStatusBarItem(id, alignment, priority)` — normalising
 * raw item payloads, priority ordering within the left/right groups,
 * `$(codicon)` text parsing, click/hover/accessibility resolution,
 * width-budget overflow, and the show/hide/update/dispose lifecycle.
 * Pure, shared client/server; rendering the items in the status bar
 * and dispatching their commands to a real extension host remain.
 *
 * Fail-closed with named issues: a malformed item, alignment,
 * priority, command, colour or icon reference is reported by name
 * and excluded, never silently accepted, coerced, or dropped.
 * Ordering follows VS Code: higher priority sits further left within
 * its alignment group; ties break deterministically by owner then id
 * so two runs of the same payload lay out identically.
 */

export type StatusBarAlignment = 'left' | 'right';

export interface ExtensionStatusBarIssue {
  code:
    | 'invalid-item'
    | 'invalid-extension-id'
    | 'invalid-item-id'
    | 'duplicate-item-id'
    | 'invalid-alignment'
    | 'invalid-priority'
    | 'invalid-text'
    | 'invalid-icon-reference'
    | 'invalid-command'
    | 'invalid-colour'
    | 'invalid-accessibility'
    | 'unknown-item'
    | 'disposed-item'
    | 'invalid-mutation';
  message: string;
  detail?: string | undefined;
}

export interface StatusBarTextSegment {
  kind: 'text' | 'icon';
  /** Literal text, or the codicon name without the `$(...)` wrapper. */
  value: string;
  /** Codicon modifier, e.g. `spin` in `$(sync~spin)`. */
  modifier?: string | undefined;
}

export interface ExtensionStatusBarCommand {
  id: string;
  title: string;
  argumentCount: number;
}

export interface ExtensionStatusBarItem {
  /** Fully qualified `extensionId.itemId`, the layout identity. */
  key: string;
  extensionId: string;
  id: string;
  name: string;
  alignment: StatusBarAlignment;
  priority: number;
  text: string;
  segments: StatusBarTextSegment[];
  /** Text with icon references stripped, for tooltips/accessibility. */
  plainText: string;
  tooltip: string | null;
  command: ExtensionStatusBarCommand | null;
  color: string | null;
  backgroundColor: string | null;
  accessibilityLabel: string | null;
  accessibilityRole: string | null;
  visible: boolean;
}

const EXTENSION_ID = /^[A-Za-z0-9][A-Za-z0-9-]*\.[A-Za-z0-9][A-Za-z0-9-]*$/;
const ITEM_ID = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
const COMMAND_ID = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
const ICON_NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const THEME_COLOUR = /^[A-Za-z][A-Za-z0-9]*(?:\.[A-Za-z][A-Za-z0-9]*)+$/;
const HEX_COLOUR = /^#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
const MAX_TEXT = 500;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function issue(
  code: ExtensionStatusBarIssue['code'],
  message: string,
  detail?: string,
): ExtensionStatusBarIssue {
  return detail === undefined ? { code, message } : { code, message, detail };
}

/**
 * Parse `$(icon)` / `$(icon~spin)` references out of status bar text.
 * An unclosed or malformed reference is a named refusal, not literal
 * text: VS Code renders it as an icon slot, so guessing would show
 * the user a different bar than the extension asked for.
 */
export function parseStatusBarText(text: string): {
  segments: StatusBarTextSegment[];
  issues: ExtensionStatusBarIssue[];
} {
  const segments: StatusBarTextSegment[] = [];
  const issues: ExtensionStatusBarIssue[] = [];
  let rest = text;
  while (rest.length > 0) {
    const open = rest.indexOf('$(');
    if (open === -1) {
      segments.push({ kind: 'text', value: rest });
      break;
    }
    if (open > 0) segments.push({ kind: 'text', value: rest.slice(0, open) });
    const close = rest.indexOf(')', open + 2);
    if (close === -1) {
      issues.push(
        issue('invalid-icon-reference', 'unclosed $(...) icon reference', rest.slice(open)),
      );
      break;
    }
    const inner = rest.slice(open + 2, close);
    const [name, modifier, ...extra] = inner.split('~');
    if (
      !name ||
      !ICON_NAME.test(name) ||
      extra.length > 0 ||
      (modifier !== undefined && !ICON_NAME.test(modifier))
    ) {
      issues.push(issue('invalid-icon-reference', 'malformed icon reference', `$(${inner})`));
    } else {
      segments.push(
        modifier === undefined
          ? { kind: 'icon', value: name }
          : { kind: 'icon', value: name, modifier },
      );
    }
    rest = rest.slice(close + 1);
  }
  return { segments, issues };
}

export function plainStatusBarText(segments: StatusBarTextSegment[]): string {
  return segments
    .filter((segment) => segment.kind === 'text')
    .map((segment) => segment.value)
    .join('')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseAlignment(raw: unknown): StatusBarAlignment | null {
  if (raw === undefined) return 'left';
  if (raw === 'left' || raw === 1) return 'left';
  if (raw === 'right' || raw === 2) return 'right';
  return null;
}

function parseCommand(raw: unknown): ExtensionStatusBarCommand | null | 'invalid' {
  if (raw === undefined || raw === null) return null;
  if (typeof raw === 'string') {
    return COMMAND_ID.test(raw) ? { id: raw, title: raw, argumentCount: 0 } : 'invalid';
  }
  if (!isRecord(raw) || typeof raw.id !== 'string' || !COMMAND_ID.test(raw.id)) return 'invalid';
  if (raw.title !== undefined && typeof raw.title !== 'string') return 'invalid';
  if (raw.arguments !== undefined && !Array.isArray(raw.arguments)) return 'invalid';
  return {
    id: raw.id,
    title: typeof raw.title === 'string' && raw.title.length > 0 ? raw.title : raw.id,
    argumentCount: Array.isArray(raw.arguments) ? raw.arguments.length : 0,
  };
}

function parseColour(raw: unknown): string | null | 'invalid' {
  if (raw === undefined || raw === null) return null;
  if (typeof raw !== 'string') return 'invalid';
  // VS Code accepts a hex string or a ThemeColor id; the object form
  // `{ id: 'statusBarItem.errorBackground' }` is the API spelling.
  return HEX_COLOUR.test(raw) || THEME_COLOUR.test(raw) ? raw : 'invalid';
}

function parseColourField(raw: unknown): string | null | 'invalid' {
  if (isRecord(raw)) return typeof raw.id === 'string' ? parseColour(raw.id) : 'invalid';
  return parseColour(raw);
}

function parseAccessibility(raw: unknown): {
  label: string | null;
  role: string | null;
  invalid: boolean;
} {
  if (raw === undefined) return { label: null, role: null, invalid: false };
  if (!isRecord(raw) || typeof raw.label !== 'string' || raw.label.length === 0) {
    return { label: null, role: null, invalid: true };
  }
  return {
    label: raw.label,
    role: typeof raw.role === 'string' ? raw.role : null,
    invalid: false,
  };
}

function checkColour(
  issues: ExtensionStatusBarIssue[],
  field: string,
  value: string | null | 'invalid',
): void {
  if (value === 'invalid') {
    issues.push(issue('invalid-colour', `${field} is neither hex nor a theme colour id`));
  }
}

/** Normalise one raw payload; any issue excludes the item entirely. */
export function normalizeExtensionStatusBarItem(raw: unknown): {
  item: ExtensionStatusBarItem | null;
  issues: ExtensionStatusBarIssue[];
} {
  if (!isRecord(raw)) {
    return { item: null, issues: [issue('invalid-item', 'status bar item is not an object')] };
  }
  const issues: ExtensionStatusBarIssue[] = [];
  const extensionId = typeof raw.extensionId === 'string' ? raw.extensionId : '';
  if (!EXTENSION_ID.test(extensionId)) {
    issues.push(
      issue('invalid-extension-id', 'extensionId must be publisher.name', String(raw.extensionId)),
    );
  }
  const id = typeof raw.id === 'string' ? raw.id : '';
  if (!ITEM_ID.test(id)) {
    issues.push(issue('invalid-item-id', 'item id is missing or malformed', String(raw.id)));
  }
  const alignment = parseAlignment(raw.alignment);
  if (alignment === null) {
    issues.push(
      issue('invalid-alignment', 'alignment must be left/right (1/2)', String(raw.alignment)),
    );
  }
  const priority = raw.priority === undefined ? 0 : raw.priority;
  if (typeof priority !== 'number' || !Number.isFinite(priority)) {
    issues.push(
      issue('invalid-priority', 'priority must be a finite number', String(raw.priority)),
    );
  }
  const text = typeof raw.text === 'string' ? raw.text : '';
  if (typeof raw.text !== 'string' || text.length > MAX_TEXT) {
    issues.push(issue('invalid-text', `text must be a string of at most ${MAX_TEXT} characters`));
  }
  const parsed = parseStatusBarText(text);
  issues.push(...parsed.issues);
  const command = parseCommand(raw.command);
  if (command === 'invalid') issues.push(issue('invalid-command', 'command is malformed'));
  const color = parseColourField(raw.color);
  checkColour(issues, 'color', color);
  const backgroundColor = parseColourField(raw.backgroundColor);
  checkColour(issues, 'backgroundColor', backgroundColor);
  const accessibility = parseAccessibility(raw.accessibilityInformation);
  if (accessibility.invalid) {
    issues.push(issue('invalid-accessibility', 'accessibilityInformation needs a non-empty label'));
  }
  const accessibilityLabel = accessibility.label;
  const accessibilityRole = accessibility.role;
  if (raw.tooltip !== undefined && typeof raw.tooltip !== 'string') {
    issues.push(issue('invalid-text', 'tooltip must be a string'));
  }
  if (issues.length > 0 || alignment === null || typeof priority !== 'number') {
    return { item: null, issues };
  }
  const plainText = plainStatusBarText(parsed.segments);
  return {
    item: {
      key: `${extensionId}.${id}`,
      extensionId,
      id,
      name: typeof raw.name === 'string' && raw.name.length > 0 ? raw.name : plainText || id,
      alignment,
      priority,
      text,
      segments: parsed.segments,
      plainText,
      tooltip: typeof raw.tooltip === 'string' && raw.tooltip.length > 0 ? raw.tooltip : null,
      command: command === 'invalid' ? null : command,
      color: color === 'invalid' ? null : color,
      backgroundColor: backgroundColor === 'invalid' ? null : backgroundColor,
      accessibilityLabel,
      accessibilityRole,
      visible: raw.visible !== false,
    },
    issues,
  };
}

export function normalizeExtensionStatusBarItems(rawItems: unknown[]): {
  items: ExtensionStatusBarItem[];
  issues: ExtensionStatusBarIssue[];
} {
  const items: ExtensionStatusBarItem[] = [];
  const issues: ExtensionStatusBarIssue[] = [];
  const seen = new Set<string>();
  for (const raw of rawItems) {
    const { item, issues: itemIssues } = normalizeExtensionStatusBarItem(raw);
    issues.push(...itemIssues);
    if (!item) continue;
    if (seen.has(item.key)) {
      issues.push(
        issue('duplicate-item-id', 'duplicate status bar item id for extension', item.key),
      );
      continue;
    }
    seen.add(item.key);
    items.push(item);
  }
  return { items, issues };
}

/** Higher priority further left; deterministic tie-break. */
export function compareStatusBarItems(
  a: ExtensionStatusBarItem,
  b: ExtensionStatusBarItem,
): number {
  if (a.priority !== b.priority) return b.priority - a.priority;
  if (a.extensionId !== b.extensionId) return a.extensionId < b.extensionId ? -1 : 1;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

export interface StatusBarLayoutRow extends ExtensionStatusBarItem {
  /** Hover text: explicit tooltip, else name + plain text. */
  hover: string;
  /** Screen-reader label: accessibility label, else hover. */
  ariaLabel: string;
  /** Click target, or null when the item is inert. */
  clickCommandId: string | null;
  /** Estimated rendered width in characters (icon = 2, padding = 2). */
  estimatedWidth: number;
}

export function statusBarRow(item: ExtensionStatusBarItem): StatusBarLayoutRow {
  const hover = item.tooltip ?? (item.plainText ? `${item.name}: ${item.plainText}` : item.name);
  const icons = item.segments.filter((segment) => segment.kind === 'icon').length;
  return {
    ...item,
    hover,
    ariaLabel: item.accessibilityLabel ?? hover,
    clickCommandId: item.command?.id ?? null,
    estimatedWidth: item.plainText.length + icons * 2 + 2,
  };
}

export interface StatusBarLayout {
  left: StatusBarLayoutRow[];
  right: StatusBarLayoutRow[];
  /** Visible items dropped by the width budget, lowest priority first. */
  overflow: StatusBarLayoutRow[];
  /** Items the extension hid with hide(); never laid out. */
  hidden: string[];
}

/**
 * Lay out visible items. With `maxWidthChars`, overflow drops the
 * lowest-priority items first (right group and left group compete in
 * one budget, as they share the bar); dropped items are named in
 * `overflow`, never silently vanished.
 */
export function layoutExtensionStatusBar(
  items: ExtensionStatusBarItem[],
  options: { maxWidthChars?: number } = {},
): StatusBarLayout {
  const visible = items.filter((item) => item.visible).map(statusBarRow);
  const hidden = items.filter((item) => !item.visible).map((item) => item.key);
  const overflow: StatusBarLayoutRow[] = [];
  if (options.maxWidthChars !== undefined) {
    let total = visible.reduce((sum, row) => sum + row.estimatedWidth, 0);
    const droppable = [...visible].sort((a, b) => compareStatusBarItems(b, a));
    for (const row of droppable) {
      if (total <= options.maxWidthChars) break;
      overflow.push(row);
      total -= row.estimatedWidth;
    }
  }
  const dropped = new Set(overflow.map((row) => row.key));
  const kept = visible.filter((row) => !dropped.has(row.key));
  return {
    left: kept.filter((row) => row.alignment === 'left').sort(compareStatusBarItems),
    right: kept.filter((row) => row.alignment === 'right').sort(compareStatusBarItems),
    overflow,
    hidden,
  };
}

export type StatusBarMutation =
  | { type: 'show' | 'hide' | 'dispose'; key: string }
  | { type: 'setText'; key: string; text: string }
  | { type: 'setTooltip'; key: string; tooltip: string | null }
  | { type: 'setCommand'; key: string; command: unknown };

/**
 * Apply extension-host mutations in order. Mutating an unknown or
 * disposed item is a named refusal and changes nothing; dispose is
 * terminal. Returns the surviving items, not a mutated input.
 */
export function applyStatusBarMutations(
  items: ExtensionStatusBarItem[],
  mutations: StatusBarMutation[],
): { items: ExtensionStatusBarItem[]; issues: ExtensionStatusBarIssue[] } {
  const byKey = new Map(items.map((item) => [item.key, { ...item }]));
  const disposed = new Set<string>();
  const issues: ExtensionStatusBarIssue[] = [];
  for (const mutation of mutations) {
    if (disposed.has(mutation.key)) {
      issues.push(issue('disposed-item', 'mutation after dispose()', mutation.key));
      continue;
    }
    const item = byKey.get(mutation.key);
    if (!item) {
      issues.push(issue('unknown-item', 'mutation for unknown status bar item', mutation.key));
      continue;
    }
    switch (mutation.type) {
      case 'show':
        item.visible = true;
        break;
      case 'hide':
        item.visible = false;
        break;
      case 'dispose':
        byKey.delete(mutation.key);
        disposed.add(mutation.key);
        break;
      case 'setText': {
        if (typeof mutation.text !== 'string' || mutation.text.length > MAX_TEXT) {
          issues.push(issue('invalid-mutation', 'setText text is malformed', mutation.key));
          break;
        }
        const parsed = parseStatusBarText(mutation.text);
        if (parsed.issues.length > 0) {
          issues.push(...parsed.issues);
          break;
        }
        item.text = mutation.text;
        item.segments = parsed.segments;
        item.plainText = plainStatusBarText(parsed.segments);
        break;
      }
      case 'setTooltip':
        item.tooltip = mutation.tooltip;
        break;
      case 'setCommand': {
        const command = parseCommand(mutation.command);
        if (command === 'invalid') {
          issues.push(issue('invalid-command', 'setCommand command is malformed', mutation.key));
          break;
        }
        item.command = command;
        break;
      }
    }
  }
  return { items: [...byKey.values()], issues };
}

export interface ExtensionStatusBarSurfaceInput {
  items: unknown[];
  mutations?: StatusBarMutation[] | undefined;
  maxWidthChars?: number | undefined;
}

export function planExtensionStatusBarSurface(input: ExtensionStatusBarSurfaceInput): {
  layout: StatusBarLayout;
  issues: ExtensionStatusBarIssue[];
} {
  const { items, issues } = normalizeExtensionStatusBarItems(input.items);
  const mutated = input.mutations
    ? applyStatusBarMutations(items, input.mutations)
    : { items, issues: [] as ExtensionStatusBarIssue[] };
  return {
    layout: layoutExtensionStatusBar(
      mutated.items,
      input.maxWidthChars === undefined ? {} : { maxWidthChars: input.maxWidthChars },
    ),
    issues: [...issues, ...mutated.issues],
  };
}
