import type { IDockviewHeaderActionsProps } from 'dockview-react';
import { Plus } from '@/components/AnimatedIcon';
import { PanelPickerItems } from '@/components/PanelPickerItems';
import { PANEL_ICONS } from '@/components/panel-icons';
import { Tip } from '@/components/Tip';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { openPanelInGroup } from '@/lib/layout';

/** The "+" new-tab dropdown; identical in both alignments. */
export function NewTabMenu({
  group,
  align,
}: {
  group: IDockviewHeaderActionsProps['group'];
  align: 'start' | 'end';
}) {
  return (
    <DropdownMenu>
      <Tip content="New tab">
        <DropdownMenuTrigger
          render={
            <Button
              variant="ghost"
              size="default"
              type="button"
              aria-label="New tab"
              className="flex size-(--tabbar-control-size) shrink-0 items-center justify-center rounded-(--tabbar-control-radius) text-(--group-control-foreground) transition-colors outline-none hover:bg-(--group-control-hover-background) hover:text-(--group-control-hover-foreground) focus-visible:ring-(length:--ring-width) focus-visible:ring-ring/50 active:bg-(--group-control-active-background) data-popup-open:bg-(--group-control-active-background)"
              onPointerDown={(event) => event.stopPropagation()}
            >
              <Plus className="size-4" />
            </Button>
          }
        />
      </Tip>
      <DropdownMenuContent align={align} className="w-52">
        <DropdownMenuGroup>
          <DropdownMenuLabel>New tab</DropdownMenuLabel>
          <DropdownMenuItem onClick={() => openPanelInGroup('document', group)}>
            {(() => {
              const Icon = PANEL_ICONS.document;
              return <Icon className="size-(--icon-size) shrink-0" animateOnHover />;
            })()}
            New document / code file
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => openPanelInGroup('flow', group)}>
            {(() => {
              const Icon = PANEL_ICONS.flow;
              return <Icon className="size-(--icon-size) shrink-0" animateOnHover />;
            })()}
            New diagram
          </DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <PanelPickerItems label="Panels" onOpenPanel={(id) => openPanelInGroup(id, group)} />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
