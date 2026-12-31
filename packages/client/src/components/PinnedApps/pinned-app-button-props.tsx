import type { usePinnedDragReorder } from '@/components/PinnedApps/use-pinned-drag-reorder';
import type { PanelId } from '@/lib/layout';
import type { usePinnedDragReorder } from './use-pinned-drag-reorder';

export interface PinnedAppButtonProps {
  id: PanelId;
  active: boolean;
  open: boolean;
  badge: number;
  iconSize: number;
  buttonSize: number | string;
  tooltipSide: 'top' | 'right' | 'bottom' | 'left';
  label?: boolean | undefined;
  showIndicator?: boolean;
  buttonRadius?: string;
  hoverClassName?: string;
  scale?: number | undefined;
  transformOrigin?: string;
  dragging?: boolean;
  dragProps?: ReturnType<ReturnType<typeof usePinnedDragReorder>['propsFor']>;
  /** Floating dock only: play the attention animation on launch. */
  attentionEnabled?: boolean;
}
