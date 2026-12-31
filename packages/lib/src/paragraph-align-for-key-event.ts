import { detectShellKind, type ShellKind } from '@dockflow/lib/detect-shell-kind';

export type ParagraphAlign = 'left' | 'center' | 'right' | 'justify';

const ALIGN_BY_CODE = new Map<string, ParagraphAlign>([
  ['KeyL', 'left'],
  ['KeyE', 'center'],
  ['KeyR', 'right'],
  ['KeyJ', 'justify'],
]);

export interface AlignKeyEvent {
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  shiftKey?: boolean;
  code?: string;
}

/**
 * Paragraph alignment shortcut (2026-12-28, TODO 55): the
 * Word bindings Mod+L/E/R/J in the native shell, remapped to
 * Mod+Alt+Shift+L/E/R/J on the web, where Mod+L (address bar) and
 * Mod+J (downloads) are browser-reserved and never reach the page.
 * Layout-independent via `event.code` (Option+Shift+L on macOS
 * reports a composed `key`, not `l`).
 */
export function paragraphAlignForKeyEvent(
  event: AlignKeyEvent,
  shell: ShellKind = detectShellKind(),
): ParagraphAlign | null {
  const align = event.code ? ALIGN_BY_CODE.get(event.code) : undefined;
  if (!align || !(event.ctrlKey || event.metaKey)) return null;
  if (shell === 'native') return !event.altKey && !event.shiftKey ? align : null;
  return event.altKey && event.shiftKey ? align : null;
}
