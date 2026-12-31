import type { IDockviewHeaderActionsProps } from 'dockview-react';
import { useTranslation } from 'react-i18next';
import { Plus } from '@/components/AnimatedIcon';
import { PanelMenuContent } from '@/components/PanelMenu';
import { panelPickerSection } from '@/components/PanelPickerItems';
import { PANEL_ICONS } from '@/components/panel-icons';
import { Tip } from '@/components/Tip';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { openPanelInGroup } from '@/lib/layout';

/** The "+" new-tab dropdown; identical in both alignments. */
export function NewTabMenu({
  group,
  align,
}: {
  group: IDockviewHeaderActionsProps['group'];
  align: 'start' | 'end';
}) {
  const { t } = useTranslation();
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
      <PanelMenuContent
        align={align}
        searchPlaceholder={t('panelUx.searchPanels')}
        emptyLabel={t('panelUx.noPanelsMatch')}
        sections={[
          {
            label: 'New tab',
            items: [
              {
                id: 'new-document',
                title: 'New document / code file',
                icon: (() => {
                  const Icon = PANEL_ICONS.document;
                  return <Icon className="size-(--icon-size) shrink-0" animateOnHover />;
                })(),
                onSelect: () => openPanelInGroup('document', group),
              },
              {
                id: 'new-diagram',
                title: 'New diagram',
                icon: (() => {
                  const Icon = PANEL_ICONS.flow;
                  return <Icon className="size-(--icon-size) shrink-0" animateOnHover />;
                })(),
                onSelect: () => openPanelInGroup('flow', group),
              },
            ],
          },
          panelPickerSection({
            label: 'Panels',
            onOpenPanel: (id) => openPanelInGroup(id, group),
          }),
        ]}
      />
    </DropdownMenu>
  );
}
