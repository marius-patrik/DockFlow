import { useRef, useState } from 'react';
import { dropIndicatorAttrs } from '@/lib/accessibility/drop-indicator-attrs';
import type { PanelId } from '@/lib/layout';
import { useAppStore } from '@/store/app-store';
import { setPinnedPanels } from './set-pinned-panels';

/** HTML5 drag-reorder shared by all surfaces (live reorder, persist on drop). */
export function usePinnedDragReorder(pinnedPanels: string[]) {
  const dragging = useRef<string | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [overId, setOverId] = useState<string | null>(null);
  return {
    dragId,
    propsFor: (id: PanelId) => ({
      draggable: true,
      // Insertion line on the landing edge: the live reorder inserts
      // the dragged icon immediately before the hovered one (UX §9).
      ...dropIndicatorAttrs(id, dragId, overId, { placement: 'before-inline' }),
      'data-drag-ghost': dragId === id || undefined,
      onDragStart: (event: React.DragEvent) => {
        dragging.current = id;
        setDragId(id);
        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData('text/plain', id);
      },
      onDragOver: (event: React.DragEvent) => {
        const from = dragging.current;
        if (!from || from === id) return;
        event.preventDefault();
        setOverId(id);
        const next = pinnedPanels.filter((entry) => entry !== from);
        next.splice(next.indexOf(id), 0, from);
        useAppStore.getState().setPinnedPanels(next);
      },
      onDrop: (event: React.DragEvent) => event.preventDefault(),
      onDragEnd: () => {
        dragging.current = null;
        setDragId(null);
        setOverId(null);
        setPinnedPanels(useAppStore.getState().pinnedPanels);
      },
    }),
  };
}
