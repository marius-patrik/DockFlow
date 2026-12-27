import { Columns2, PictureInPicture2, Rows2 } from 'lucide-react';
import { Maximize2, X } from '@/components/AnimatedIcon';
import { bindingLabel } from '@/lib/keybindings';
import { closePanelById, floatPanelById, maximizePanelById } from '@/lib/layout';
import type { ToolbarAction } from '@/lib/toolbar';

/** Window actions for the target panel (split / float / maximize / close). */
export function buildWindowActions(
  targetPanelId: string | null,
  split: (direction: 'right' | 'below') => void,
): ToolbarAction[] {
  const shortcutLabel = (commandId: string) => bindingLabel(commandId) || undefined;
  return [
    {
      id: 'window.split-right',
      label: 'Split right',
      icon: Columns2,
      shortcut: shortcutLabel('view.split-right'),
      onSelect: () => split('right'),
    },
    {
      id: 'window.split-below',
      label: 'Split below',
      icon: Rows2,
      shortcut: shortcutLabel('view.split-below'),
      onSelect: () => split('below'),
    },
    {
      id: 'window.float',
      label: 'Float panel',
      icon: PictureInPicture2,
      shortcut: shortcutLabel('view.float'),
      onSelect: () => targetPanelId && floatPanelById(targetPanelId),
    },
    {
      id: 'window.maximize',
      label: 'Maximize / restore',
      icon: Maximize2,
      shortcut: shortcutLabel('window.maximize'),
      onSelect: () => targetPanelId && maximizePanelById(targetPanelId),
    },
    {
      id: 'window.close',
      label: 'Close panel',
      icon: X,
      shortcut: shortcutLabel('window.close-panel'),
      onSelect: () => targetPanelId && closePanelById(targetPanelId),
    },
  ];
}
