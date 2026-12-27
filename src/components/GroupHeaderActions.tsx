import type { IDockviewHeaderActionsProps } from 'dockview-react';
import {
  Columns2,
  Maximize2,
  Minimize2,
  PictureInPicture2,
  Rows2,
  SquareArrowOutUpRight,
  X,
} from 'lucide-react';
import { Tip } from '@/components/Tip';
import { toast } from '@/components/ui/toast';
import { pathFromPanelId } from '@/lib/layout';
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
      className="mr-1.5 ml-2 flex shrink-0 items-center gap-(--tabbar-control-gap) self-center rounded-(--tabbar-control-radius) border border-(--tab-border) bg-(--tab-background) p-0.5"
      data-group-id={group.id}
    >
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
