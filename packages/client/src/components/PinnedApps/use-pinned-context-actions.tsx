import { ArrowDown, ArrowUp, PinOff } from 'lucide-react';
import type { DockSeparatorPlacement } from '@/lib/dock-recents/resolve-dock-separator-placement';
import { openPanel, PANEL_IDS, type PanelId } from '@/lib/layout';
import {
  type PinnedHoverMode,
  resolvePinnedHoverMode,
} from '@/lib/pinned-hover/resolve-pinned-hover-mode';
import {
  PINNED_PLACEMENTS,
  type PinnedDockAlign,
  type PinnedDockPosition,
} from '@/lib/pinned-placement';
import { updateSettingsValues } from '@/lib/update-settings-values';
import { useContextActions } from '@/lib/use-context-actions';
import { useSetting } from '@/lib/use-setting';
import { useAppStore } from '@/store/app-store';
import { setPinnedPanels } from './set-pinned-panels';
import { useDockSettings } from './use-dock-settings';
import { usePinnedPlacement } from './use-pinned-placement';

/** Context actions for every pinned app, whichever surface renders it. */
export function usePinnedContextActions() {
  const pinnedPanels = useAppStore((state) => state.pinnedPanels);
  const placement = usePinnedPlacement();
  const dock = useDockSettings();
  const hoverMode = resolvePinnedHoverMode(useSetting<unknown>('general.pinnedHoverPreview')).mode;
  useContextActions(['sidebar-panel', 'pinned-app'], (target) => {
    const id = target.payload['panel-id'] as PanelId | undefined;
    if (!id || !(PANEL_IDS as readonly string[]).includes(id)) return null;
    const index = pinnedPanels.indexOf(id);
    const move = (delta: number) => {
      const next = [...pinnedPanels];
      const targetIndex = index + delta;
      if (index < 0 || targetIndex < 0 || targetIndex >= next.length) return;
      const currentItem = next[index];
      const nextItem = next[targetIndex];
      if (currentItem === undefined || nextItem === undefined) return;
      next[index] = nextItem;
      next[targetIndex] = currentItem;
      setPinnedPanels(next);
    };
    return [
      { id: 'pinned.open', label: 'Open', onSelect: () => openPanel(id) },
      {
        id: 'pinned.move-earlier',
        label: 'Move earlier',
        icon: ArrowUp,
        disabled: index <= 0,
        onSelect: () => move(-1),
      },
      {
        id: 'pinned.move-later',
        label: 'Move later',
        icon: ArrowDown,
        disabled: index < 0 || index >= pinnedPanels.length - 1,
        onSelect: () => move(1),
      },
      {
        id: 'pinned.placement',
        label: 'Placement',
        submenu: PINNED_PLACEMENTS.map((option) => ({
          id: `pinned.placement.${option.value}`,
          label: option.label,
          checked: placement === option.value,
          onSelect: () => updateSettingsValues({ 'general.pinnedPlacement': option.value }),
        })),
      },
      ...(placement === 'dock-floating'
        ? [
            {
              id: 'pinned.dock',
              label: 'Dock',
              submenu: [
                ...(['bottom', 'left', 'right', 'top'] as PinnedDockPosition[]).map((position) => ({
                  id: `pinned.dock.position.${position}`,
                  label: `Position: ${position}`,
                  checked: dock.position === position,
                  onSelect: () => updateSettingsValues({ 'general.pinnedDockPosition': position }),
                })),
                ...(['start', 'center', 'end'] as PinnedDockAlign[]).map((align) => ({
                  id: `pinned.dock.align.${align}`,
                  label: `Align: ${align}`,
                  checked: dock.align === align,
                  onSelect: () => updateSettingsValues({ 'general.pinnedDockAlign': align }),
                })),
                {
                  id: 'pinned.dock.auto-hide',
                  label: 'Auto-hide',
                  checked: dock.autoHide,
                  onSelect: () =>
                    updateSettingsValues({ 'general.pinnedDockAutoHide': !dock.autoHide }),
                },
                {
                  id: 'pinned.dock.magnification',
                  label: 'Magnification',
                  checked: dock.magnification,
                  onSelect: () =>
                    updateSettingsValues({
                      'general.pinnedDockMagnification': !dock.magnification,
                    }),
                },
                {
                  id: 'pinned.dock.recents',
                  label: 'Recents section',
                  checked: dock.showRecents,
                  onSelect: () =>
                    updateSettingsValues({
                      'general.pinnedDockShowRecents': !dock.showRecents,
                    }),
                },
                ...(
                  ['before-settings', 'before-recents', 'both', 'none'] as DockSeparatorPlacement[]
                ).map((placement) => ({
                  id: `pinned.dock.separator.${placement}`,
                  label: `Separator: ${placement.replace('-', ' ')}`,
                  checked: dock.separator === placement,
                  onSelect: () =>
                    updateSettingsValues({ 'general.pinnedDockSeparator': placement }),
                })),
                {
                  id: 'pinned.dock.labels',
                  label: 'Labels',
                  checked: dock.dockLabels,
                  onSelect: () =>
                    updateSettingsValues({ 'general.pinnedDockShowLabels': !dock.dockLabels }),
                },
                {
                  id: 'pinned.dock.hover-preview',
                  label: 'Hover preview',
                  submenu: (
                    [
                      ['off', 'Off'],
                      ['preview', 'Preview card'],
                      ['jump-list', 'Jump list'],
                      ['both', 'Preview + jump list'],
                    ] as [PinnedHoverMode, string][]
                  ).map(([mode, label]) => ({
                    id: `pinned.dock.hover-preview.${mode}`,
                    label,
                    checked: hoverMode === mode,
                    onSelect: () => updateSettingsValues({ 'general.pinnedHoverPreview': mode }),
                  })),
                },
              ],
            },
          ]
        : []),
      {
        id: 'pinned.unpin',
        label: 'Unpin',
        icon: PinOff,
        separatorBefore: true,
        onSelect: () => setPinnedPanels(pinnedPanels.filter((entry) => entry !== id)),
      },
    ];
  });
}
