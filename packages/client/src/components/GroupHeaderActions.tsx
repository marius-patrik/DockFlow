import { filterTabsByQuery } from '@dockflow/lib/panel-ux/filter-tabs-by-query';
import { panelIconId } from '@dockflow/lib/panel-ux/panel-icon-id';
import { FileTypeIcon } from '@dockflow/plugin-explorer/components/file-icons';
import type { IDockviewHeaderActionsProps } from 'dockview-react';
import { ChevronLeft, ChevronRight, Columns2, List, PictureInPicture2, Rows2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, Maximize, Minimize, Plus, X } from '@/components/AnimatedIcon';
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
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/toast';
import { nextTabIndex } from '@/lib/accessibility/next-tab-index';
import { requestConfirm } from '@/lib/confirm/request-confirm';
import {
  closeSecondaryPanel,
  closeSecondarySidebar,
  edgeAreaOfGroup,
  floatGroup,
  openPanelInGroup,
  pathFromPanelId,
} from '@/lib/layout';
import { getSettingsValues, useSetting } from '@/lib/settings';
import { useAppStore } from '@/store/app-store';

/**
 * Where the "+" new-tab button sits in each group tab bar
 * (`appearance.tabPlusAlignment`): 'right' (default) with the layout
 * controls in Dockview's right header-actions slot, or 'after-tabs'
 * immediately after the last tab in the left header-actions slot (which
 * Dockview renders between the tab strip and the flexible void area, so
 * the button hugs the tabs and stays visible when they overflow/scroll).
 * Unknown/missing values (e.g. before the settings.yaml field lands) fall
 * back to 'right'. Live via useSetting; persisted by the settings record.
 */
export type TabPlusAlignment = 'right' | 'after-tabs';

function useTabPlusAlignment(): TabPlusAlignment {
  const value = useSetting<string | undefined>('appearance.tabPlusAlignment');
  return value === 'after-tabs' ? 'after-tabs' : 'right';
}

/** The "+" new-tab dropdown; identical in both alignments. */
function NewTabMenu({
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

/** Tab overflow menu: every tab in the group, searchable (§20 shell). */
function TabOverflowMenu({ panels }: { panels: IDockviewHeaderActionsProps['panels'] }) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const tabs = panels.map((panel) => ({
    id: panel.id,
    title: panel.title ?? panel.id,
    panel,
  }));
  const visible = filterTabsByQuery(tabs, query);
  return (
    <DropdownMenu
      onOpenChange={(open) => {
        if (!open) setQuery('');
      }}
    >
      <Tip content={t('panelUx.allTabs')}>
        <DropdownMenuTrigger
          render={
            <Button
              variant="ghost"
              size="default"
              type="button"
              aria-label={t('panelUx.allTabs')}
              className="flex size-(--tabbar-control-size) shrink-0 items-center justify-center rounded-(--tabbar-control-radius) text-(--group-control-foreground) transition-colors outline-none hover:bg-(--group-control-hover-background) hover:text-(--group-control-hover-foreground) focus-visible:ring-(length:--ring-width) focus-visible:ring-ring/50 data-popup-open:bg-(--group-control-active-background)"
              onPointerDown={(event) => event.stopPropagation()}
            >
              <List className="size-4" />
            </Button>
          }
        />
      </Tip>
      <DropdownMenuContent align="end" className="w-64">
        <div className="p-1">
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => event.stopPropagation()}
            placeholder={t('panelUx.searchTabs')}
            aria-label={t('panelUx.searchTabs')}
            className="h-7 text-xs"
          />
        </div>
        <DropdownMenuGroup>
          <DropdownMenuLabel>{t('panelUx.allTabs')}</DropdownMenuLabel>
          {visible.length === 0 ? (
            <DropdownMenuItem disabled>{t('panelUx.noTabsMatch')}</DropdownMenuItem>
          ) : (
            visible.map(({ id, title, panel }) => {
              const filePath = pathFromPanelId(id);
              const Icon = PANEL_ICONS[panelIconId(id) as keyof typeof PANEL_ICONS];
              return (
                <DropdownMenuItem
                  key={id}
                  aria-current={panel.api.isActive || undefined}
                  onClick={() => panel.api.setActive()}
                >
                  {filePath ? (
                    <FileTypeIcon
                      name={filePath.split('/').pop() ?? title}
                      className="size-(--icon-size) shrink-0"
                    />
                  ) : Icon ? (
                    <Icon className="size-(--icon-size) shrink-0" animateOnHover />
                  ) : null}
                  <span className="min-w-0 flex-1 truncate">{title}</span>
                  {panel.api.isActive ? (
                    <Check className="size-(--icon-size-sm) shrink-0" aria-hidden="true" />
                  ) : null}
                </DropdownMenuItem>
              );
            })
          )}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/**
 * Left header-actions slot: only the "+" button, and only in 'after-tabs'
 * alignment. Dockview places this slot directly after the tab strip
 * (before the void/drag area and the right controls), in grid and
 * floating groups alike. Wired as `leftHeaderActionsComponent` in App.
 */
export function GroupHeaderLeftActions(props: IDockviewHeaderActionsProps) {
  const alignment = useTabPlusAlignment();
  if (alignment !== 'after-tabs') return null;
  return (
    <div
      className="tab-plus-after-tabs ms-(--tabbar-control-gap) flex h-full shrink-0 flex-nowrap items-center self-stretch [&_svg]:block"
      data-group-id={props.group.id}
    >
      <NewTabMenu group={props.group} align="start" />
    </div>
  );
}

/**
 * Layout controls in every Dockview group tab bar (right side), acting on
 * that group specifically — split / float / pop out / maximize / close.
 * The "+" new-tab button leads them unless it is aligned after the tabs
 * (see GroupHeaderLeftActions).
 */
export function GroupHeaderActions(props: IDockviewHeaderActionsProps) {
  const { t } = useTranslation();
  const { api, containerApi, group, panels, activePanel } = props;
  const alignment = useTabPlusAlignment();
  const dirtyFiles = useAppStore((state) => state.dirtyFiles);
  const maximized = api.isMaximized();
  const canSplit = panels.length > 1 && Boolean(activePanel);

  // Keyboard path for tab drag-reorder (UX §8): move the active tab
  // one step within its group; the strip re-renders in place.
  const activeIndex = activePanel ? panels.findIndex((panel) => panel.id === activePanel.id) : -1;
  const moveTab = (delta: -1 | 1) => {
    if (!activePanel || activeIndex < 0) return;
    const target = nextTabIndex(activeIndex, delta, panels.length);
    if (target === activeIndex) return;
    activePanel.api.moveTo({ group, index: target });
    activePanel.api.setActive();
  };

  const split = (direction: 'right' | 'below') => {
    if (!activePanel) return;
    if (panels.length <= 1) {
      toast.add({ title: 'Nothing to split', description: 'Panel is alone in its group.' });
      return;
    }
    const next = containerApi.addGroup({ referencePanel: activePanel, direction });
    activePanel.api.moveTo({ group: next });
    activePanel.api.setActive();
  };

  // The secondary panel/sidebar are Dockview edge groups: api.close()
  // is a no-op for edge groups (removeGroup early-returns), so their X
  // routes to closeSecondaryPanel/closeSecondarySidebar, which close
  // every tab there and collapse + hide the area. Main/floating groups
  // close as before.
  const edgeArea = edgeAreaOfGroup(group);
  // Tag the edge-group element so panel-alignment CSS can inset the
  // secondary panel without touching the secondary sidebar.
  const headerRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const edgeGroup = headerRef.current?.closest('.dv-edge-group');
    if (!(edgeGroup instanceof HTMLElement)) return;
    if (edgeArea) edgeGroup.dataset.dockflowEdgeArea = edgeArea;
    else delete edgeGroup.dataset.dockflowEdgeArea;
  }, [edgeArea]);
  const closeGroup = async () => {
    const dirty = panels
      .map((panel) => pathFromPanelId(panel.id))
      .filter((path): path is string => Boolean(path && dirtyFiles[path]));
    if (
      dirty.length > 0 &&
      getSettingsValues()['general.confirmCloseDirty'] !== false &&
      !(await requestConfirm({
        title: t('confirmDialog.closeGroupTitle'),
        description: t('confirmDialog.closeGroupBody', { files: dirty.join(', ') }),
        actionLabel: t('confirmDialog.closeAnyway'),
        destructive: true,
      }))
    ) {
      return;
    }
    if (edgeArea === 'panel') closeSecondaryPanel();
    else if (edgeArea === 'sidebar') closeSecondarySidebar();
    else api.close();
  };

  const button = (
    label: string,
    icon: React.ReactNode,
    onClick: () => void,
    options: { disabled?: boolean; active?: boolean; destructive?: boolean } = {},
  ) => (
    <Tip content={label}>
      <Button
        variant="ghost"
        size="default"
        type="button"
        aria-label={label}
        aria-pressed={options.active || undefined}
        data-destructive={options.destructive || undefined}
        disabled={options.disabled}
        className={`flex size-(--tabbar-control-size) shrink-0 items-center justify-center rounded-(--tabbar-control-radius) text-(--group-control-foreground) transition-colors outline-none hover:bg-(--group-control-hover-background) hover:text-(--group-control-hover-foreground) focus-visible:ring-(length:--ring-width) focus-visible:ring-ring/50 active:bg-(--group-control-active-background) disabled:pointer-events-none disabled:opacity-(--disabled-opacity) ${
          options.active
            ? 'bg-(--group-control-active-background) text-(--group-control-hover-foreground)'
            : ''
        } ${
          options.destructive
            ? 'hover:bg-(--group-control-close-hover-background) hover:text-(--group-control-close-hover-foreground)'
            : ''
        }`}
        onPointerDown={(event) => event.stopPropagation()}
        onClick={(event) => {
          event.stopPropagation();
          onClick();
        }}
      >
        {icon}
      </Button>
    </Tip>
  );

  return (
    <div
      ref={headerRef}
      /* Leading margin = the same gap as between pills/controls, so
         the last pill and the first control are spaced like pills. */
      className="ms-(--tabbar-control-gap) flex h-full shrink-0 flex-nowrap items-center gap-(--tabbar-control-gap) self-stretch [&_svg]:block"
      data-group-id={group.id}
    >
      {alignment === 'right' ? <NewTabMenu group={group} align="end" /> : null}
      {button(t('a11y.moveTabLeft'), <ChevronLeft className="size-4" />, () => moveTab(-1), {
        disabled: activeIndex <= 0,
      })}
      {button(t('a11y.moveTabRight'), <ChevronRight className="size-4" />, () => moveTab(1), {
        disabled: activeIndex < 0 || activeIndex >= panels.length - 1,
      })}
      <TabOverflowMenu panels={panels} />
      {button('Split right', <Columns2 className="size-4" />, () => split('right'), {
        disabled: !canSplit,
      })}
      {button('Split below', <Rows2 className="size-4" />, () => split('below'), {
        disabled: !canSplit,
      })}
      {button(
        'Float group',
        <PictureInPicture2 className="size-4" />,
        // floatGroup (not containerApi.addFloatingGroup): Dockview
        // silently refuses edge groups, so the secondary panel could
        // never float; the helper routes its panels via a grid group.
        () => floatGroup(group),
        { disabled: panels.length === 0 || group.api.location.type === 'floating' },
      )}
      {button(
        maximized ? 'Restore group' : 'Maximize group',
        maximized ? <Minimize className="size-4" /> : <Maximize className="size-4" />,
        () => (maximized ? api.exitMaximized() : api.maximize()),
        { active: maximized, disabled: panels.length === 0 && !maximized },
      )}
      {/* No extra margin: the row gap already spaces the separator
          exactly like every other control. */}
      <span aria-hidden="true" className="h-5 w-(--border-width) shrink-0 bg-(--tab-border)" />
      {button(
        edgeArea === 'panel'
          ? 'Close secondary panel'
          : edgeArea === 'sidebar'
            ? 'Close secondary sidebar'
            : 'Close group',
        <X className="size-4" />,
        closeGroup,
        {
          destructive: true,
          // The main tab bar never disappears: an empty main group's X
          // has nothing to close (ensureMainGroup would recreate it).
          // An empty edge area's X still closes/hides that area.
          disabled: panels.length === 0 && !edgeArea,
        },
      )}
    </div>
  );
}
