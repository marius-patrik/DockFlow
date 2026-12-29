import { Command, PanelBottom, PanelLeft, Redo2, Save, Undo2 } from 'lucide-react';
import { LayoutGrid, RotateCcw, Search, Settings } from '@/components/AnimatedIcon';
import { toast } from '@/components/ui/toast';
import i18n from '@/i18n';
import { bindingLabel } from '@/lib/keybindings';
import {
  openPanel,
  PANEL_IDS,
  panelTitle,
  resetLayout,
  saveLayout,
  stepLayoutArrangement,
  toggleSecondaryPanel,
  toggleSecondarySidebar,
} from '@/lib/layout';
import { buildPanelMenuActions } from '@/lib/discoverability/build-panel-menu-actions';
import type { ToolbarAction } from '@/lib/toolbar';

const shortcutLabel = (commandId: string) => bindingLabel(commandId) || undefined;

/** Step through layout history (UX §12 time machine) and apply it. */
function stepLayout(direction: -1 | 1) {
  const position = stepLayoutArrangement(direction);
  toast.add({
    title: position
      ? i18n.t('dataLoss.layoutRestored')
      : i18n.t(direction < 0 ? 'dataLoss.layoutNoEarlier' : 'dataLoss.layoutNoLater'),
  });
}

/** Layout submenu actions (save / history / reset / edit shell layout). */
export function buildLayoutActions(editLayoutAction: ToolbarAction): ToolbarAction[] {
  return [
    {
      id: 'layout.save',
      label: 'Save layout',
      icon: Save,
      shortcut: shortcutLabel('view.save-layout'),
      onSelect: () => {
        saveLayout();
        toast.add({ title: 'Layout saved', description: 'Synced to your account.' });
      },
    },
    {
      id: 'layout.undo',
      label: i18n.t('dataLoss.layoutUndo'),
      icon: Undo2,
      onSelect: () => stepLayout(-1),
    },
    {
      id: 'layout.redo',
      label: i18n.t('dataLoss.layoutRedo'),
      icon: Redo2,
      onSelect: () => stepLayout(1),
    },
    {
      id: 'layout.reset',
      label: 'Reset layout (close all)',
      icon: RotateCcw,
      shortcut: shortcutLabel('view.reset-layout'),
      onSelect: () => {
        resetLayout();
        toast.add({ title: 'Layout reset — workspace empty' });
      },
    },
    { ...editLayoutAction, separatorBefore: true },
  ];
}

/** View submenu actions (sidebar/panel toggles + panel picker). */
export function buildViewActions(toggleSidebar: () => void): ToolbarAction[] {
  return [
    {
      id: 'view.toggle-sidebar',
      label: 'Toggle sidebar',
      icon: PanelLeft,
      shortcut: shortcutLabel('view.toggle-sidebar'),
      onSelect: toggleSidebar,
    },
    {
      id: 'view.toggle-secondary-sidebar',
      label: 'Toggle secondary sidebar',
      icon: PanelLeft,
      shortcut: shortcutLabel('view.toggle-secondary-sidebar'),
      onSelect: toggleSecondarySidebar,
    },
    {
      id: 'view.toggle-secondary-panel',
      label: 'Toggle secondary panel',
      icon: PanelBottom,
      shortcut: shortcutLabel('view.toggle-secondary-panel'),
      onSelect: toggleSecondaryPanel,
    },
    {
      id: 'view.panels',
      label: 'Panels',
      icon: LayoutGrid,
      submenu: buildPanelMenuActions({
        panelIds: PANEL_IDS,
        title: panelTitle,
        open: (id) => openPanel(id as (typeof PANEL_IDS)[number]),
      }),
    },
  ];
}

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
