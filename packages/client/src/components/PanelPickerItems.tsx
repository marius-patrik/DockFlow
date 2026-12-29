import { PANEL_ICONS } from '@/components/panel-icons';
import {
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
} from '@/components/ui/dropdown-menu';
import { panelCatalogueIds } from '@/lib/discoverability/panel-catalogue-ids';
import { type PanelId, panelTitle } from '@/lib/layout';

/**
 * The one panel picker list (UX §2 discoverability): every catalogue
 * panel as a canonical dropdown row — panel icon at the shared icon
 * token, truncated label — shared by the tab-group "+" menu and the
 * empty edge-area hint so both pickers enumerate and render
 * identically. Callers own the menu shell and what opening means.
 */
export function PanelPickerItems({
  label,
  onOpenPanel,
}: {
  label: string;
  onOpenPanel: (id: PanelId) => void;
}) {
  return (
    <DropdownMenuGroup>
      <DropdownMenuLabel>{label}</DropdownMenuLabel>
      {panelCatalogueIds().map((id) => {
        const Icon = PANEL_ICONS[id];
        return (
          <DropdownMenuItem key={id} onClick={() => onOpenPanel(id)}>
            <Icon className="size-(--icon-size) shrink-0" animateOnHover />
            <span className="min-w-0 flex-1 truncate">{panelTitle(id)}</span>
          </DropdownMenuItem>
        );
      })}
    </DropdownMenuGroup>
  );
}
