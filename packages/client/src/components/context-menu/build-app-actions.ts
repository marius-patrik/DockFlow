import { Command } from 'lucide-react';
import { Settings } from '@/components/AnimatedIcon';
import { openPanel } from '@/lib/layout';
import type { ToolbarAction } from '@/lib/toolbar';
import { shortcutLabel } from './scoped-action-lists-shortcut-label';

/** App submenu actions (command palette + settings). */
export function buildAppActions(onOpenPalette: () => void): ToolbarAction[] {
  return [
    {
      id: 'app.palette',
      label: 'Command palette',
      icon: Command,
      shortcut: shortcutLabel('palette.open'),
      onSelect: onOpenPalette,
    },
    {
      id: 'app.settings',
      label: 'Preferences',
      icon: Settings,
      onSelect: () => openPanel('settings'),
    },
  ];
}
