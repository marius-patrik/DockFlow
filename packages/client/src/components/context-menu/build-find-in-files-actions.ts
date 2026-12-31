import { Search } from '@/components/AnimatedIcon';
import type { ToolbarAction } from '@/lib/toolbar';
import { shortcutLabel } from './scoped-action-lists-shortcut-label';

/** Find-in-files action (opens the palette, which searches files). */
export function buildFindInFilesActions(onOpenPalette: () => void): ToolbarAction[] {
  return [
    {
      id: 'app.find-in-files',
      label: 'Find in files…',
      icon: Search,
      shortcut: shortcutLabel('palette.open'),
      onSelect: onOpenPalette,
    },
  ];
}
