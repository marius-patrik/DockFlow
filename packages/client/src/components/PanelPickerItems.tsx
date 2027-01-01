import type { PanelMenuSection } from '@/components/PanelMenu';
import { PANEL_ICONS } from '@/components/panel-icons';
import { panelCatalogueIds } from '@/lib/discoverability/panel-catalogue-ids';
import { type PanelId, panelTitle } from '@/lib/layout';

/**
 * The panel picker as one section of the canonical panel menu
 * (PanelMenu): every catalogue panel as a menu item — panel icon at
 * the shared icon token, panel title — shared by the tab-group "+"
 * menu and the empty edge-area hint so both pickers enumerate and
 * render identically to the tab list. Callers own the menu shell
 * (PanelMenuContent) and what opening means.
 */
export function panelPickerSection({
  label,
  onOpenPanel,
}: {
  label: string;
  onOpenPanel: (id: PanelId) => void;
}): PanelMenuSection {
  return {
    label,
    items: panelCatalogueIds().map((id) => {
      const Icon = PANEL_ICONS[id];
      return {
        id,
        title: panelTitle(id),
        icon: <Icon className="size-(--icon-size) shrink-0" animateOnHover />,
        onSelect: () => onOpenPanel(id),
      };
    }),
  };
}
