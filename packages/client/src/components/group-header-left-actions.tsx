import type { IDockviewHeaderActionsProps } from 'dockview-react';
import { NewTabMenu } from './GroupHeaderActions-new-tab-menu';
import { useTabPlusAlignment } from './GroupHeaderActions-use-tab-plus-alignment';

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
