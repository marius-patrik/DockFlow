import { Columns2, PictureInPicture2, Rows2 } from 'lucide-react';
import { Maximize2, X } from '@/components/AnimatedIcon';
import { bindingLabel } from '@/lib/binding-label';
import {
  clearWindowRule,
  closePanelById,
  getWindowsMeta,
  maximizePanelById,
  minimizePanelById,
  movePanelToWorkspace,
  pictureInPicturePanelById,
  removePanelFromScratchpad,
  sendPanelToScratchpad,
  setWindowRule,
  snapPanelById,
  stackWindowById,
  toggleAlwaysOnTopById,
  toggleFloatPanelById,
} from '@/lib/layout';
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
      label: 'Float / tile window',
      icon: PictureInPicture2,
      shortcut: shortcutLabel('window.toggle-float'),
      onSelect: () => targetPanelId && toggleFloatPanelById(targetPanelId),
    },
    {
      id: 'window.maximize',
      label: 'Maximize / restore',
      icon: Maximize2,
      shortcut: shortcutLabel('window.maximize'),
      onSelect: () => targetPanelId && maximizePanelById(targetPanelId),
    },
    {
      id: 'window.minimize',
      label: 'Minimize window',
      shortcut: shortcutLabel('window.minimize'),
      onSelect: () => targetPanelId && minimizePanelById(targetPanelId),
    },
    {
      id: 'window.scratchpad-send',
      label: 'Send to scratchpad',
      shortcut: shortcutLabel('window.scratchpad-send'),
      onSelect: () => targetPanelId && sendPanelToScratchpad(targetPanelId),
    },
    {
      id: 'window.scratchpad-remove',
      label: 'Remove from scratchpad',
      onSelect: () => targetPanelId && removePanelFromScratchpad(targetPanelId),
    },
    {
      id: 'window.always-on-top',
      label: 'Toggle always on top',
      onSelect: () => targetPanelId && toggleAlwaysOnTopById(targetPanelId),
    },
    {
      id: 'window.raise',
      label: 'Raise window',
      shortcut: shortcutLabel('window.raise'),
      onSelect: () => targetPanelId && stackWindowById(targetPanelId, 'raise'),
    },
    {
      id: 'window.lower',
      label: 'Lower window',
      shortcut: shortcutLabel('window.lower'),
      onSelect: () => targetPanelId && stackWindowById(targetPanelId, 'lower'),
    },
    {
      id: 'window.bring-to-front',
      label: 'Bring window to front',
      shortcut: shortcutLabel('window.bring-to-front'),
      onSelect: () => targetPanelId && stackWindowById(targetPanelId, 'front'),
    },
    {
      id: 'window.send-to-back',
      label: 'Send window to back',
      shortcut: shortcutLabel('window.send-to-back'),
      onSelect: () => targetPanelId && stackWindowById(targetPanelId, 'back'),
    },
    {
      id: 'window.picture-in-picture',
      label: 'Picture in picture',
      onSelect: () => targetPanelId && pictureInPicturePanelById(targetPanelId),
    },
    {
      id: 'window.snap-left-half',
      label: 'Snap left half',
      shortcut: shortcutLabel('window.snap-left-half'),
      onSelect: () => targetPanelId && snapPanelById(targetPanelId, 'left-half'),
    },
    {
      id: 'window.snap-right-half',
      label: 'Snap right half',
      shortcut: shortcutLabel('window.snap-right-half'),
      onSelect: () => targetPanelId && snapPanelById(targetPanelId, 'right-half'),
    },
    {
      id: 'window.snap-full',
      label: 'Snap full screen',
      shortcut: shortcutLabel('window.snap-full'),
      onSelect: () => targetPanelId && snapPanelById(targetPanelId, 'full'),
    },
    ...getWindowsMeta()
      .workspaces.filter((slot) => slot.id !== getWindowsMeta().activeWorkspaceId)
      .map((slot) => ({
        id: `window.move-to-workspace-${slot.id}`,
        label: `Move window to workspace ${slot.name}`,
        onSelect: () => targetPanelId && movePanelToWorkspace(targetPanelId, slot.id),
      })),
    {
      id: 'window.rule-float',
      label: 'Always open floating (window rule)',
      onSelect: () => targetPanelId && setWindowRule({ match: targetPanelId, mode: 'floating' }),
    },
    {
      id: 'window.rule-tile',
      label: 'Always open tiled (window rule)',
      onSelect: () => targetPanelId && setWindowRule({ match: targetPanelId, mode: 'tiled' }),
    },
    {
      id: 'window.rule-clear',
      label: 'Clear window rule',
      onSelect: () => targetPanelId && clearWindowRule(targetPanelId),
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
