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

  const button = (label: string, icon: React.ReactNode, onClick: () => void, disabled = false) => (
    <Tip content={label}>
      <button
        type="button"
        aria-label={label}
        disabled={disabled}
        className="flex size-6 items-center justify-center rounded-sm text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-40"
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
    <div className="flex items-center gap-0.5 px-1" data-group-id={group.id}>
      {button('Split right', <Columns2 className="size-3.5" />, () => split('right'), !canSplit)}
      {button('Split below', <Rows2 className="size-3.5" />, () => split('below'), !canSplit)}
      {button('Float group', <PictureInPicture2 className="size-3.5" />, () =>
        containerApi.addFloatingGroup(group, { x: 120, y: 80, width: 720, height: 480 }),
      )}
      {button('Pop out group', <SquareArrowOutUpRight className="size-3.5" />, () => {
        void containerApi.addPopoutGroup(group).then((opened) => {
          if (!opened) toast.add({ title: 'Pop-out was blocked by the browser' });
        });
      })}
      {button(
        maximized ? 'Restore group' : 'Maximize group',
        maximized ? <Minimize2 className="size-3.5" /> : <Maximize2 className="size-3.5" />,
        () => (maximized ? api.exitMaximized() : api.maximize()),
      )}
      {button('Close group', <X className="size-3.5" />, closeGroup)}
    </div>
  );
}
