import { detectShellKind, type ShellKind } from '@dockflow/lib/detect-shell-kind';
import { effectiveBinding } from './effective-binding';
import { formatShortcutBinding } from './format-shortcut-binding';
import {
  SHORTCUT_CATEGORIES,
  type ShortcutCategory,
  type ShortcutPlatform,
} from './keyboard-shortcut-catalogue';
import { DOCUMENT_SHORTCUTS, type ShortcutOverrides } from './keyboard-shortcuts';
import { shortcutLabel } from './shortcut-label';

/** Printable key-assignments listing, grouped by category. */
export function keyAssignmentsText(
  overrides: ShortcutOverrides,
  platform: ShortcutPlatform,
  locale: string,
  categoryLabel: (category: ShortcutCategory) => string,
  shell: ShellKind = detectShellKind(),
): string {
  const lines: string[] = [];
  for (const category of SHORTCUT_CATEGORIES) {
    const rows = DOCUMENT_SHORTCUTS.filter((shortcut) => shortcut.category === category)
      .map((shortcut) => ({
        label: shortcutLabel(shortcut, locale),
        binding: formatShortcutBinding(effectiveBinding(shortcut, overrides, shell), platform),
      }))
      .filter((row) => row.binding);
    if (!rows.length) continue;
    lines.push(categoryLabel(category));
    for (const row of rows) lines.push(`  ${row.binding.padEnd(18)} ${row.label}`);
    lines.push('');
  }
  return lines.join('\n').trimEnd();
}
