import { Plus } from '@/components/AnimatedIcon';
import { PANEL_ICONS } from '@/components/panel-icons';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { PANEL_IDS, panelTitle } from '@/lib/layout';

/**
 * Empty edge area (secondary panel / secondary sidebar): hint + "+"
 * tab-type dropdown, overlaid on the edge group's content area (below
 * its tab bar). The tab bar's own + (GroupHeaderActions) works too;
 * this is the discoverable empty state. Default is empty — no panel
 * is auto-opened here.
 */
export function EdgeAreaEmptyHint({
  name,
  open,
  empty,
  location,
  size,
  onOpenPanel,
}: {
  /** e.g. 'Secondary panel' / 'Secondary sidebar'. */
  name: string;
  open: boolean;
  empty: boolean;
  location: 'bottom' | 'right' | 'left' | 'top';
  size: number;
  onOpenPanel: (id: (typeof PANEL_IDS)[number]) => void;
}) {
  if (!open || !empty || size <= 0) return null;
  // Exact content box of the area card (index.css): the edge slot is
  // padded half --main-gap, the card border is --border-width, and the
  // header (always on top) is --tabbar-height tall including its
  // border. Centring in the raw slot instead left the hint half a gap
  // + half a header off the visible content area.
  const inset = 'calc(var(--main-gap) / 2 + var(--border-width))';
  const belowHeader = 'calc(var(--main-gap) / 2 + var(--tabbar-height))';
  const contentHeight = `calc(${size}px - var(--main-gap) - var(--border-width) - var(--tabbar-height))`;
  const contentWidth = `calc(${size}px - var(--main-gap) - 2 * var(--border-width))`;
  const style: React.CSSProperties =
    location === 'bottom'
      ? { left: inset, right: inset, bottom: inset, height: contentHeight }
      : location === 'top'
        ? { left: inset, right: inset, top: belowHeader, height: contentHeight }
        : location === 'left'
          ? { left: inset, top: belowHeader, bottom: inset, width: contentWidth }
          : { right: inset, top: belowHeader, bottom: inset, width: contentWidth };
  return (
    <div
      className="pointer-events-none absolute z-10 flex flex-col items-center justify-center gap-2 overflow-hidden px-4 text-center"
      style={style}
    >
      <p className="max-w-xs text-sm text-muted-foreground">
        {name} is empty. Drag a tab here, or add one:
      </p>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button variant="outline" size="sm" className="pointer-events-auto">
              <Plus className="size-4" /> Add tab
            </Button>
          }
        />
        <DropdownMenuContent align="center" className="w-52">
          <DropdownMenuGroup>
            <DropdownMenuLabel>Open in {name.toLowerCase()}</DropdownMenuLabel>
            {PANEL_IDS.map((id) => {
              const Icon = PANEL_ICONS[id];
              return (
                <DropdownMenuItem key={id} onClick={() => onOpenPanel(id)}>
                  <Icon className="size-4" animateOnHover />
                  {panelTitle(id)}
                </DropdownMenuItem>
              );
            })}
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
