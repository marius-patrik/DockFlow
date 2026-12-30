import { useEffect, useRef, useSyncExternalStore } from 'react';
import { getContextKeys } from './keybinding-when/context-keys';
import { whenClauseMatches } from './keybinding-when/evaluate-when-clause';
import { whenClausesAreDisjoint } from './keybinding-when/when-clauses-are-disjoint';
import type { CommandArgument } from './palette/command-argument';

/**
 * Central keybinding registry.
 *
 * Commands register {id, label, category, defaultBinding, handler}; user
 * overrides live in settings (`keybindings.overrides`, localStorage +
 * account-synced via the settings values record). The shell installs one
 * global keydown listener (App) that matches events against current
 * bindings and runs the command handler. Menus/palette read the current
 * binding via `bindingLabel(commandId)` / `useKeybindingsVersion()`.
 *
 * Binding format: `mod+shift+k`, `mod+enter`, `alt+arrowleft`, … where
 * `mod` is Cmd on macOS / Ctrl elsewhere. Chord bindings join two
 * strokes with a space (`mod+k z`, VS Code style): the first stroke is
 * held briefly; a matching second stroke runs the chord command,
 * otherwise the first stroke's own command runs (after a short wait,
 * or immediately when a non-matching key follows).
 */

export interface KeyCommand {
  id: string;
  label: string;
  category: string;
  defaultBinding: string;
  handler?: ((argument?: string) => void) | undefined;
  /** One value the palette collects inline before running (UX §2). */
  argument?: CommandArgument | undefined;
  /** Allow firing while typing in inputs/Monaco (default: only mod combos). */
  allowInInput?: boolean | undefined;
  /** Set on alias entries: the canonical command id this entry runs. */
  aliasOf?: string | undefined;
  /**
   * Context gate: the command only fires while this returns true.
   * Lets the same binding mean different things in different
   * sub-editors/panels (e.g. PCB schematic vs board `R` rotate);
   * a gated-off command never consumes the key.
   */
  /**
   * Default when-clause expression (.agents/requirements/vscode-when-clauses.md):
   * the binding only fires while it holds in the context keys.
   * `keybindings.whenClauses` settings override it per command.
   */
  whenClause?: string | undefined;
  when?: () => boolean | undefined;
}

/**
 * A command alias: another id/title/category (e.g. a VS Code command id)
 * resolving to an existing Dockflow command. Aliases are data over the
 * shared registry — any profile/keymap can bind them via
 * `keybindings.overrides`, and they appear in the palette, shortcut
 * sheet and keybindings editor like canonical commands. An alias never
 * invents behaviour: it runs its target's handler, and only exists for
 * commands with a real handler.
 */
export interface CommandAlias {
  id: string;
  label: string;
  category: string;
  targetId: string;
  whenClause?: string | undefined;
  defaultBinding?: string | undefined;
  allowInInput?: boolean | undefined;
}

const commands = new Map<string, KeyCommand>();
const aliases = new Map<string, CommandAlias>();
let overrides: Record<string, string> = {};
let whenClauseOverrides: Record<string, string> = {};
const listeners = new Set<() => void>();
let version = 0;

function emit() {
  version += 1;
  for (const listener of listeners) listener();
}

export function registerCommand(command: KeyCommand): () => void {
  const existing = commands.get(command.id);
  commands.set(command.id, command);
  // useKeyCommand re-registers on every render to keep the handler
  // closure fresh; only emit when the visible registry actually
  // changes, otherwise version subscribers re-render -> re-register ->
  // emit loops forever (Maximum update depth in BrowserPanel).
  if (
    !existing ||
    existing.label !== command.label ||
    existing.category !== command.category ||
    existing.defaultBinding !== command.defaultBinding ||
    Boolean(existing.handler) !== Boolean(command.handler)
  ) {
    emit();
  }
  return () => {
    if (commands.get(command.id) === command) {
      commands.delete(command.id);
      emit();
    }
  };
}

/**
 * Register a command for the component's lifetime; handler stays fresh
 * via a ref. Registering in a deps-less effect (dispose + re-register
 * every render) emits on every render, which loops forever in any
 * component that also subscribes to useKeybindingsVersion.
 */
export function useKeyCommand(command: KeyCommand) {
  const handlerRef = useRef(command.handler);
  handlerRef.current = command.handler;
  const whenRef = useRef(command.when);
  whenRef.current = command.when;
  const { id, label, category, defaultBinding, allowInInput, whenClause, argument } = command;
  useEffect(
    () =>
      registerCommand({
        id,
        label,
        category,
        defaultBinding,
        allowInInput,
        whenClause,
        argument,
        when: () => whenRef.current?.() ?? true,
        handler: (value) => handlerRef.current?.(value),
      }),
    [id, label, category, defaultBinding, allowInInput, whenClause, argument],
  );
}

export function registerCommandAlias(alias: CommandAlias): () => void {
  const existing = aliases.get(alias.id);
  aliases.set(alias.id, alias);
  if (
    !existing ||
    existing.label !== alias.label ||
    existing.category !== alias.category ||
    existing.targetId !== alias.targetId ||
    existing.defaultBinding !== alias.defaultBinding
  ) {
    emit();
  }
  return () => {
    if (aliases.get(alias.id) === alias) {
      aliases.delete(alias.id);
      emit();
    }
  };
}

/** Canonical command id for an id or alias id (cycle-safe). */
export function resolveCommandId(commandId: string): string {
  const seen = new Set<string>();
  let current = commandId;
  while (aliases.has(current) && !seen.has(current)) {
    seen.add(current);
    current = aliases.get(current)?.targetId ?? current;
  }
  return current;
}

function aliasAsCommand(alias: CommandAlias): KeyCommand {
  return {
    id: alias.id,
    label: alias.label,
    category: alias.category,
    defaultBinding: alias.defaultBinding ?? '',
    allowInInput: alias.allowInInput,
    whenClause: alias.whenClause,
    aliasOf: alias.targetId,
    handler: () => runCommandById(alias.targetId),
  };
}

export function listCommands(): KeyCommand[] {
  return [...commands.values(), ...[...aliases.values()].map(aliasAsCommand)].sort(
    (a, b) => a.category.localeCompare(b.category) || a.label.localeCompare(b.label),
  );
}

export function setBindingOverrides(next: Record<string, string>) {
  const signature = JSON.stringify(next);
  if (signature === JSON.stringify(overrides)) return;
  overrides = { ...next };
  emit();
}

export function getBindingOverrides(): Record<string, string> {
  return overrides;
}

export function setWhenClauseOverrides(next: Record<string, string>) {
  const signature = JSON.stringify(next);
  if (signature === JSON.stringify(whenClauseOverrides)) return;
  whenClauseOverrides = { ...next };
  emit();
}

export function getWhenClauseOverrides(): Record<string, string> {
  return whenClauseOverrides;
}

/**
 * Effective when-clause for a command/alias id: the settings record
 * wins (empty string clears), then the alias's own default, then the
 * canonical command's registered default.
 */
export function whenClauseFor(commandId: string): string {
  if (commandId in whenClauseOverrides) return whenClauseOverrides[commandId] ?? '';
  const alias = aliases.get(commandId);
  if (alias?.whenClause) return alias.whenClause;
  const canonical = resolveCommandId(commandId);
  if (canonical !== commandId && canonical in whenClauseOverrides) {
    return whenClauseOverrides[canonical] ?? '';
  }
  return commands.get(canonical)?.whenClause ?? '';
}

/** Function gate + when-clause both pass for this command right now. */
function commandEnabled(command: KeyCommand): boolean {
  if (command.when && !command.when()) return false;
  return whenClauseMatches(whenClauseFor(command.id), getContextKeys());
}

export function bindingFor(commandId: string): string {
  return (
    overrides[commandId] ??
    commands.get(commandId)?.defaultBinding ??
    aliases.get(commandId)?.defaultBinding ??
    ''
  );
}

export function isOverridden(commandId: string): boolean {
  return commandId in overrides;
}

/** Human label, e.g. `mod+shift+z` -> `⇧⌘Z` (mac) / `Ctrl+Shift+Z`. */
export function bindingLabel(commandId: string): string {
  const binding = bindingFor(commandId);
  return binding ? formatBinding(binding) : '';
}

export function formatBinding(binding: string): string {
  return binding
    .split(' ')
    .map((stroke) => formatStroke(stroke))
    .join(' ');
}

function formatStroke(binding: string): string {
  const isMac = /Mac|iPhone|iPad/.test(navigator.platform);
  const parts = binding.split('+').map((part) => {
    switch (part) {
      case 'mod':
        return isMac ? '⌘' : 'Ctrl';
      case 'shift':
        return isMac ? '⇧' : 'Shift';
      case 'alt':
        return isMac ? '⌥' : 'Alt';
      case 'enter':
        return '↵';
      case 'escape':
        return 'Esc';
      case 'arrowleft':
        return '←';
      case 'arrowright':
        return '→';
      case 'arrowup':
        return '↑';
      case 'arrowdown':
        return '↓';
      case 'space':
        return 'Space';
      default:
        return part.length === 1
          ? part.toUpperCase()
          : (part[0] ?? '').toUpperCase() + part.slice(1);
    }
  });
  return isMac ? parts.join('') : parts.join('+');
}

/** Binding string for a keyboard event, or null for modifier-only presses. */
/** Physical punctuation keys spell as their unshifted character
 * (Shift+[ is '{' as a character but '[' as a binding) — parity with
 * the client binding-from-event module (#1819). */
const PUNCTUATION_CODE_KEYS = new Map<string, string>([
  ['Minus', '-'],
  ['Equal', '='],
  ['BracketLeft', '['],
  ['BracketRight', ']'],
  ['Backslash', '\\'],
  ['Semicolon', ';'],
  ['Quote', "'"],
  ['Backquote', '`'],
  ['Comma', ','],
  ['Period', '.'],
  ['Slash', '/'],
]);

/** Shifted glyphs normalise to the unshifted binding key when the
 * physical code is unavailable. */
const SHIFTED_GLYPH_KEYS = new Map<string, string>([
  ['?', '/'],
  ['>', '.'],
  ['<', ','],
  ['{', '['],
  ['}', ']'],
  ['|', '\\'],
  [':', ';'],
  ['"', "'"],
  ['~', '`'],
  ['_', '-'],
  ['+', '='],
]);

export function bindingFromEvent(event: KeyboardEvent): string | null {
  const key = event.key.toLowerCase();
  if (['meta', 'control', 'shift', 'alt'].includes(key)) return null;
  const parts: string[] = [];
  if (event.metaKey || event.ctrlKey) parts.push('mod');
  if (event.altKey) parts.push('alt');
  if (event.shiftKey) parts.push('shift');
  // Letters/digits come from the physical key (`event.code`): with
  // Alt/Option held, `event.key` is a composed character (macOS
  // Option+Shift+L → 'Ò'), which would never match a binding.
  const physical = /^Key([A-Z])$/.test(event.code)
    ? event.code.slice(3).toLowerCase()
    : /^Digit([0-9])$/.test(event.code)
      ? event.code.slice(5)
      : // Comma/Period likewise: Shift+. is '>' and macOS Option+Shift+.
        // composes a character, but bindings spell the physical key
        // (`alt+shift+.` — VS Code auto-fix default).
        (PUNCTUATION_CODE_KEYS.get(event.code) ?? null);
  // `?` is Shift+/ on most layouts; normalise so `shift+/` (the cheat
  // sheet) matches the physical key the user pressed.
  parts.push(physical ?? (key === ' ' ? 'space' : (SHIFTED_GLYPH_KEYS.get(key) ?? key)));
  return parts.join('+');
}

/** Commands (other than `exceptId`) currently bound to `binding`. */
export function conflictsFor(binding: string, exceptId?: string): KeyCommand[] {
  if (!binding) return [];
  const exceptCanonical = exceptId ? resolveCommandId(exceptId) : null;
  return listCommands().filter(
    (command) =>
      command.id !== exceptId &&
      // An alias and its target sharing a binding is one command, not a conflict.
      resolveCommandId(command.id) !== exceptCanonical &&
      bindingFor(command.id) === binding &&
      // Same key under provably disjoint when-clauses is not a conflict.
      !(exceptId && whenClausesAreDisjoint(whenClauseFor(command.id), whenClauseFor(exceptId))),
  );
}

function isTypingTarget(event: KeyboardEvent): boolean {
  const target = event.target as HTMLElement | null;
  if (!target) return false;
  return Boolean(target.closest('input, textarea, [contenteditable="true"], .monaco-editor'));
}

let captureActive = false;

/** While Settings captures a new binding, global commands must not fire. */
export function setKeybindingCapture(active: boolean) {
  captureActive = active;
}

const CHORD_TIMEOUT_MS = 500;
let pendingChord: { stroke: string; typing: boolean; timer: ReturnType<typeof setTimeout> } | null =
  null;

function clearPendingChord() {
  if (pendingChord) clearTimeout(pendingChord.timer);
  pendingChord = null;
}

/** True when some command's binding starts with `stroke` as chord prefix. */
export function isChordPrefix(stroke: string): boolean {
  for (const command of listCommands()) {
    if (!command.handler) continue;
    if (!commandEnabled(command)) continue;
    const binding = bindingFor(command.id);
    if (binding.startsWith(`${stroke} `)) return true;
  }
  return false;
}

function runBoundCommand(binding: string, typing: boolean): boolean {
  const candidates = listCommands().filter((command) => {
    if (!command.handler) return false;
    // An alias whose target is not currently registered must not swallow the key.
    if (command.aliasOf && !commands.get(resolveCommandId(command.id))?.handler) return false;
    if (!commandEnabled(command)) return false;
    if (bindingFor(command.id) !== binding) return false;
    if (typing && !binding.includes('mod') && !command.allowInInput) return false;
    return true;
  });
  // Panel-scoped commands (when-clause or function gate) win over
  // ungated shell commands on the same key, so e.g. Video's Ctrl+L
  // A–B loop beats the omnibar focus while the Video panel is active
  // and the shell binding keeps the key everywhere else.
  const scoped = candidates.filter(
    (command) => command.when !== undefined || whenClauseFor(command.id) !== '',
  );
  const winner = scoped[0] ?? candidates[0];
  if (!winner?.handler) return false;
  winner.handler();
  return true;
}

/** Binding strings currently bound to a handler (for iframe key forwarding). */
export function listActiveBindings(): string[] {
  const bindings = new Set<string>();
  for (const command of listCommands()) {
    if (!command.handler) continue;
    if (!commandEnabled(command)) continue;
    const binding = bindingFor(command.id);
    if (binding) bindings.add(binding);
  }
  return [...bindings];
}

/**
 * Run the command bound to `binding`, if any. Used for keydowns forwarded
 * from proxied browser iframes, where the parent never sees the event.
 */
export function handleBinding(binding: string, typing = false): boolean {
  if (captureActive) {
    clearPendingChord();
    return false;
  }
  if (pendingChord) {
    const { stroke, typing: prefixTyping } = pendingChord;
    clearPendingChord();
    if (binding === 'escape') return true;
    if (runBoundCommand(`${stroke} ${binding}`, typing || prefixTyping)) return true;
    // Not a chord completion: the held stroke's own command runs now,
    // then this key is processed normally below.
    runBoundCommand(stroke, prefixTyping);
  }
  if (isChordPrefix(binding)) {
    pendingChord = {
      stroke: binding,
      typing,
      timer: setTimeout(() => {
        const pending = pendingChord;
        pendingChord = null;
        if (pending) runBoundCommand(pending.stroke, pending.typing);
      }, CHORD_TIMEOUT_MS),
    };
    return true;
  }
  return runBoundCommand(binding, typing);
}

/** Run a registered command by id (custom context-menu actions). */
export function runCommandById(commandId: string, argument?: string): boolean {
  const command = commands.get(resolveCommandId(commandId));
  if (!command?.handler) return false;
  command.handler(argument?.trim() ? argument.trim() : undefined);
  return true;
}

/** Global keydown handler; install once in the shell. Returns true if handled. */
export function handleKeybindingEvent(event: KeyboardEvent): boolean {
  if (captureActive) return false;
  const binding = bindingFromEvent(event);
  if (!binding) return false;
  if (!handleBinding(binding, isTypingTarget(event))) return false;
  event.preventDefault();
  event.stopPropagation();
  return true;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Re-render when commands/bindings change (menus, palette, settings). */
export function useKeybindingsVersion(): number {
  return useSyncExternalStore(
    subscribe,
    () => version,
    () => version,
  );
}
