import { detectShellKind, type ShellKind } from '@dockflow/lib/detect-shell-kind';
import type { DocumentShortcut } from './keyboard-shortcuts';

/**
 * Default binding for this shell: the web remap when the Word
 * binding is browser-reserved (TODO 55), else the catalogue binding.
 */
export function defaultBinding(
  shortcut: DocumentShortcut,
  shell: ShellKind = detectShellKind(),
): string {
  return shell === 'web' && shortcut.webBinding ? shortcut.webBinding : shortcut.binding;
}
