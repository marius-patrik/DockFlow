import { useEffect, useSyncExternalStore } from 'react';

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
 * `mod` is Cmd on macOS / Ctrl elsewhere.
 */

export interface KeyCommand {
  id: string;
  label: string;
  category: string;
  defaultBinding: string;
  handler?: () => void;
  /** Allow firing while typing in inputs/Monaco (default: only mod combos). */
  allowInInput?: boolean;
}

const commands = new Map<string, KeyCommand>();
let overrides: Record<string, string> = {};
const listeners = new Set<() => void>();
let version = 0;

function emit() {
  version += 1;
  for (const listener of listeners) listener();
}

export function registerCommand(command: KeyCommand): () => void {
  commands.set(command.id, command);
  emit();
  return () => {
    if (commands.get(command.id) === command) {
      commands.delete(command.id);
      emit();
    }
  };
}

/** Register a command for the component's lifetime; handler stays fresh. */
export function useKeyCommand(command: KeyCommand) {
  useEffect(() => registerCommand(command));
  useEffect(
    () => () => {
      if (commands.get(command.id)?.label === command.label) {
        commands.delete(command.id);
        emit();
      }
    },
    [command.id, command.label],
  );
}

export function listCommands(): KeyCommand[] {
  return [...commands.values()].sort(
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

export function bindingFor(commandId: string): string {
  return overrides[commandId] ?? commands.get(commandId)?.defaultBinding ?? '';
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
        return part.length === 1 ? part.toUpperCase() : part[0].toUpperCase() + part.slice(1);
    }
  });
  return isMac ? parts.join('') : parts.join('+');
}

/** Binding string for a keyboard event, or null for modifier-only presses. */
export function bindingFromEvent(event: KeyboardEvent): string | null {
  const key = event.key.toLowerCase();
  if (['meta', 'control', 'shift', 'alt'].includes(key)) return null;
  const parts: string[] = [];
  if (event.metaKey || event.ctrlKey) parts.push('mod');
  if (event.altKey) parts.push('alt');
  if (event.shiftKey) parts.push('shift');
  parts.push(key === ' ' ? 'space' : key);
  return parts.join('+');
}

/** Commands (other than `exceptId`) currently bound to `binding`. */
export function conflictsFor(binding: string, exceptId?: string): KeyCommand[] {
  if (!binding) return [];
  return listCommands().filter(
    (command) => command.id !== exceptId && bindingFor(command.id) === binding,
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

/** Global keydown handler; install once in the shell. Returns true if handled. */
export function handleKeybindingEvent(event: KeyboardEvent): boolean {
  if (captureActive) return false;
  const binding = bindingFromEvent(event);
  if (!binding) return false;
  for (const command of commands.values()) {
    if (!command.handler) continue;
    if (bindingFor(command.id) !== binding) continue;
    if (isTypingTarget(event) && !binding.includes('mod') && !command.allowInInput) {
      return false;
    }
    event.preventDefault();
    event.stopPropagation();
    command.handler();
    return true;
  }
  return false;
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
