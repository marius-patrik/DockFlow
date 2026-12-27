import type { IDockviewHeaderActionsProps } from 'dockview-react';
import {
  Columns2,
  Maximize2,
  Minimize2,
  PictureInPicture2,
  Plus,
  Rows2,
  SquareArrowOutUpRight,
  X,
} from 'lucide-react';
import { PANEL_ICONS } from '@/components/panel-icons';
import { Tip } from '@/components/Tip';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { toast } from '@/components/ui/toast';
import { openPanelInGroup, PANEL_IDS, panelTitle, pathFromPanelId } from '@/lib/layout';
import { getSettingsValues } from '@/lib/settings';
import { useAppStore } from '@/store/app-store';

/**
 * Layout controls in every Dockview group tab bar (right side), acting on
 * that group specifically — split / float / pop out / maximize / close.
 */
export function GroupHeaderActions(props: IDockviewHeaderActionsProps) {
  const { api, containerApi, group, panels, activePanel } = props;
  const dirtyFiles = useAppStore((state) => state.dirtyFiles);
  const maximized = api.isMaximized();
  const canSplit = panels.length > 1 && Boolean(activePanel);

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

  const closeGroup = () => {
    const dirty = panels
      .map((panel) => pathFromPanelId(panel.id))
      .filter((path): path is string => Boolean(path && dirtyFiles[path]));
    if (
      dirty.length > 0 &&
      getSettingsValues()['general.confirmCloseDirty'] !== false &&
      !window.confirm(`Close group with unsaved changes in ${dirty.join(', ')}?`)
    ) {
      return;
    }
    api.close();
  };

  const button = (
    label: string,
    icon: React.ReactNode,
    onClick: () => void,
    options: { disabled?: boolean; active?: boolean; destructive?: boolean } = {},
  ) => (
    <Tip content={label}>
      <button
        type="button"
        aria-label={label}
        aria-pressed={options.active || undefined}
        disabled={options.disabled}
        className={`flex size-(--tabbar-control-size) items-center justify-center rounded-(--tabbar-control-radius) text-(--group-control-foreground) transition-colors outline-none hover:bg-(--group-control-hover-background) hover:text-(--group-control-hover-foreground) focus-visible:ring-(length:--ring-width) focus-visible:ring-ring/50 active:bg-(--group-control-active-background) disabled:pointer-events-none disabled:opacity-(--disabled-opacity) ${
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
      </button>
    </Tip>
  );

  return (
    <div
      className="ml-2 flex h-full shrink-0 items-center gap-(--tabbar-control-gap) self-stretch [&_svg]:block"
      data-group-id={group.id}
    >
      <DropdownMenu>
        <Tip content="New tab">
          <DropdownMenuTrigger
            render={
              <button
                type="button"
                aria-label="New tab"
                className="flex size-(--tabbar-control-size) items-center justify-center rounded-(--tabbar-control-radius) text-(--group-control-foreground) transition-colors outline-none hover:bg-(--group-control-hover-background) hover:text-(--group-control-hover-foreground) focus-visible:ring-(length:--ring-width) focus-visible:ring-ring/50 active:bg-(--group-control-active-background) data-popup-open:bg-(--group-control-active-background)"
                onPointerDown={(event) => event.stopPropagation()}
              >
                <Plus className="size-(--tabbar-control-icon-size)" strokeWidth={1.75} />
              </button>
            }
          />
        </Tip>
        <DropdownMenuContent align="end" className="w-52">
          <DropdownMenuGroup>
            <DropdownMenuLabel>New tab</DropdownMenuLabel>
            <DropdownMenuItem onClick={() => openPanelInGroup('editor', group)}>
              {(() => {
                const Icon = PANEL_ICONS.editor;
                return <Icon size={16} animateOnHover />;
              })()}
              New file (untitled code)
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => openPanelInGroup('flow', group)}>
              {(() => {
                const Icon = PANEL_ICONS.flow;
                return <Icon size={16} animateOnHover />;
              })()}
              New diagram
            </DropdownMenuItem>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuGroup>
            <DropdownMenuLabel>Panels</DropdownMenuLabel>
            {PANEL_IDS.map((id) => {
              const Icon = PANEL_ICONS[id];
              return (
                <DropdownMenuItem key={id} onClick={() => openPanelInGroup(id, group)}>
                  <Icon size={16} animateOnHover />
                  {panelTitle(id)}
                </DropdownMenuItem>
              );
            })}
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      {button(
        'Split right',
        <Columns2 className="size-(--tabbar-control-icon-size)" strokeWidth={1.75} />,
        () => split('right'),
        { disabled: !canSplit },
      )}
      {button(
        'Split below',
        <Rows2 className="size-(--tabbar-control-icon-size)" strokeWidth={1.75} />,
        () => split('below'),
        { disabled: !canSplit },
      )}
      {button(
        'Float group',
        <PictureInPicture2 className="size-(--tabbar-control-icon-size)" strokeWidth={1.75} />,
        () => containerApi.addFloatingGroup(group, { x: 120, y: 80, width: 720, height: 480 }),
      )}
      {button(
        'Pop out group',
        <SquareArrowOutUpRight className="size-(--tabbar-control-icon-size)" strokeWidth={1.75} />,
        () => {
          void containerApi.addPopoutGroup(group).then((opened) => {
            if (!opened) toast.add({ title: 'Pop-out was blocked by the browser' });
          });
        },
      )}
      {button(
        maximized ? 'Restore group' : 'Maximize group',
        maximized ? (
          <Minimize2 className="size-(--tabbar-control-icon-size)" strokeWidth={1.75} />
        ) : (
          <Maximize2 className="size-(--tabbar-control-icon-size)" strokeWidth={1.75} />
        ),
        () => (maximized ? api.exitMaximized() : api.maximize()),
        { active: maximized },
      )}
      <span aria-hidden="true" className="mx-0.5 h-5 w-(--border-width) bg-(--tab-border)" />
      {button(
        'Close group',
        <X className="size-(--tabbar-control-icon-size)" strokeWidth={1.75} />,
        closeGroup,
        {
          destructive: true,
        },
      )}
    </div>
  );
}
