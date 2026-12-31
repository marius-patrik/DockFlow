import { PanelBottom, PanelLeft } from 'lucide-react';
import { LayoutGrid } from '@/components/AnimatedIcon';
import { panelCatalogueIds } from '@/lib/discoverability/panel-catalogue-ids';
import { openPanel, panelTitle, toggleSecondaryPanel, toggleSecondarySidebar } from '@/lib/layout';
import type { ToolbarAction } from '@/lib/toolbar';
import { shortcutLabel } from './scoped-action-lists-shortcut-label';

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
      submenu: panelCatalogueIds().map((id) => ({
        id: `view.panel.${id}`,
        label: panelTitle(id),
        onSelect: () => openPanel(id),
      })),
    },
  ];
}
