import {
  closestCenter,
  DndContext,
  type DragEndEvent,
  type DragOverEvent,
  DragOverlay,
  type DragStartEvent,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { arrayMove, sortableKeyboardCoordinates } from '@dnd-kit/sortable';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { addShellElement } from '@/lib/add-shell-element';
import { applyShellLayout } from '@/lib/apply-shell-layout';
import { computedThemeVar } from '@/lib/computed-theme-var';
import { closePanelById, floatPanelById, openPanel } from '@/lib/layout';
import { TAB_BAR_SELECTION_ID } from '@/lib/layout-edit-forms';
import { requestSettingsTab } from '@/lib/palette/settings-tab-request';
import {
  findShellInstance,
  isElementAllowedInBar,
  resolveShellBars,
  SHELL_ELEMENT_MAP,
  type ShellLayoutConfig,
  type ShellRegionId,
} from '@/lib/shell-layout';
import { tabBarPositionFromDrag } from '@/lib/tab-bar-position-from-drag';
import { updateSettingsValues } from '@/lib/update-settings-values';
import { parseMotionDurationMs } from '@/lib/window-minimize/parse-motion-duration-ms';
import { useAppStore } from '@/store/app-store';
import { REGION_PREFIX } from './ShellLayout';

export function ShellLayoutProvider({ children }: { children: ReactNode }) {
  const editMode = useAppStore((state) => state.shellEditMode);
  const [activeDrag, setActiveDrag] = useState<{ label: string } | null>(null);
  const dragOrigin = useRef<ShellLayoutConfig | null>(null);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  // The Layout editor is a view of the one Settings app: entering edit
  // mode opens that app at its Layout editor view — floating when it
  // was not already open, revealed in place when it was. Leaving edit
  // mode closes the app only when edit mode opened it; a Settings tab
  // the user already had stays open.
  const wasEditMode = useRef(false);
  const editModeOpenedSettings = useRef(false);
  useEffect(() => {
    if (editMode && !wasEditMode.current) {
      const alreadyOpen = useAppStore.getState().panelIds.includes('settings');
      editModeOpenedSettings.current = !alreadyOpen;
      requestSettingsTab('layout-editor');
      openPanel('settings');
      if (!alreadyOpen) floatPanelById('settings', { width: 760, height: window.innerHeight - 24 });
    } else if (!editMode && wasEditMode.current) {
      if (editModeOpenedSettings.current) closePanelById('settings');
      editModeOpenedSettings.current = false;
    }
    wasEditMode.current = editMode;
  }, [editMode]);

  // Esc exits edit mode (the chrome itself is pointer-events-none while
  // editing, so menu/account entry points can't be used to leave).
  // Clicking the Dockview tab bar selects it for the generated tab-bar
  // inspector instead of switching tabs while editing.
  useEffect(() => {
    if (!editMode) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') useAppStore.getState().setShellEditMode(false);
    };
    const onClick = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target?.closest('.dv-tabs-and-actions-container')) return;
      if (target.closest('[data-shell-edit-panel]')) return;
      // The Settings app's own floating tab bar (Layout editor view)
      // is not the shell tab bar.
      if (target.closest('.dv-groupview')?.querySelector('[data-panel-id="settings"]')) return;
      event.preventDefault();
      event.stopPropagation();
      useAppStore.getState().setSelectedShellInstance(TAB_BAR_SELECTION_ID);
    };
    // Dragging the tab bar toward an edge moves it there
    // (appearance.tabBarPosition); a plain click just selects it.
    let dragStart: { x: number; y: number } | null = null;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target?.closest('.dv-tabs-and-actions-container')) return;
      if (target.closest('[data-shell-edit-panel]')) return;
      if (target.closest('.dv-groupview')?.querySelector('[data-panel-id="settings"]')) return;
      dragStart = { x: event.clientX, y: event.clientY };
    };
    const onPointerUp = (event: PointerEvent) => {
      if (!dragStart) return;
      const dx = event.clientX - dragStart.x;
      const dy = event.clientY - dragStart.y;
      dragStart = null;
      const position = tabBarPositionFromDrag(dx, dy);
      if (position) {
        updateSettingsValues({ 'appearance.tabBarPosition': position });
        useAppStore.getState().setSelectedShellInstance(TAB_BAR_SELECTION_ID);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('click', onClick, true);
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('pointerup', onPointerUp, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('click', onClick, true);
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('pointerup', onPointerUp, true);
    };
  }, [editMode]);

  const regionOfOver = (overId: string): ShellRegionId | null => {
    if (overId.startsWith(REGION_PREFIX))
      return overId.slice(REGION_PREFIX.length) as ShellRegionId;
    const found = findShellInstance(
      useAppStore.getState().shellLayout,
      overId.startsWith('row:') ? overId.slice(4) : overId,
    );
    return found?.region ?? null;
  };

  const normalizeDragId = (id: string) => (id.startsWith('row:') ? id.slice(4) : id);

  const onDragStart = (event: DragStartEvent) => {
    dragOrigin.current = useAppStore.getState().shellLayout;
    const data = event.active.data.current as { elementId?: string } | undefined;
    const def = data?.elementId ? SHELL_ELEMENT_MAP.get(data.elementId) : undefined;
    setActiveDrag({ label: def?.label ?? 'Element' });
    if (!String(event.active.id).startsWith('palette:')) {
      useAppStore.getState().setSelectedShellInstance(String(event.active.id));
    }
  };

  const onDragOver = (event: DragOverEvent) => {
    const { active, over } = event;
    if (!over || String(active.id).startsWith('palette:')) return;
    const config = useAppStore.getState().shellLayout;
    const from = findShellInstance(config, normalizeDragId(String(active.id)));
    if (!from) return;
    const targetRegion = regionOfOver(String(over.id));
    if (!targetRegion || targetRegion === from.region) return;
    const targetBar = resolveShellBars(config).find((bar) => bar.id === targetRegion);
    if (!targetBar || !isElementAllowedInBar(from.instance.elementId, targetBar)) return;
    const regions = { ...config.regions };
    regions[from.region] = (regions[from.region] ?? []).filter(
      (entry) => entry.instanceId !== from.instance.instanceId,
    );
    const overFound = findShellInstance(config, normalizeDragId(String(over.id)));
    const list = [...(regions[targetRegion] ?? [])];
    list.splice(overFound ? overFound.index : list.length, 0, from.instance);
    regions[targetRegion] = list;
    // Live move only; persisted on drag end.
    useAppStore.getState().setShellLayout({ ...config, regions }, true);
  };

  const onDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveDrag(null);
    const activeId = normalizeDragId(String(active.id));

    if (activeId.startsWith('palette:')) {
      if (!over) return;
      const elementId = activeId.slice('palette:'.length);
      const targetRegion = regionOfOver(String(over.id));
      if (!targetRegion) return;
      const overFound = findShellInstance(useAppStore.getState().shellLayout, String(over.id));
      addShellElement(elementId, targetRegion, overFound?.index);
      return;
    }

    const config = useAppStore.getState().shellLayout;
    if (over && String(over.id) !== activeId) {
      const from = findShellInstance(config, activeId);
      const to = findShellInstance(config, normalizeDragId(String(over.id)));
      if (from && to && from.region === to.region) {
        const regions = { ...config.regions };
        regions[from.region] = arrayMove(regions[from.region] ?? [], from.index, to.index);
        applyShellLayout({ ...config, regions });
        return;
      }
    }
    // Cross-region move already applied live in onDragOver: persist it.
    if (dragOrigin.current && dragOrigin.current !== config) {
      applyShellLayout(config);
    }
    dragOrigin.current = null;
  };

  const onDragCancel = () => {
    setActiveDrag(null);
    if (dragOrigin.current) {
      useAppStore.getState().setShellLayout(dragOrigin.current, true);
      dragOrigin.current = null;
    }
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragEnd={onDragEnd}
      onDragCancel={onDragCancel}
    >
      {children}
      <DragOverlay
        dropAnimation={{
          // Cancel/drop returns smoothly to the origin on the move
          // tokens (UX §9); reduced motion collapses the duration via
          // the same html[data-motion] stamp the CSS uses.
          duration:
            document.documentElement.dataset.motion === 'reduced' ||
            document.documentElement.dataset.motion === 'off'
              ? 0
              : parseMotionDurationMs(computedThemeVar('--motion-duration-move'), 180),
          easing: computedThemeVar('--motion-ease-move') || 'cubic-bezier(0.4, 0, 0.2, 1)',
        }}
      >
        {activeDrag ? (
          <div
            data-drag-ghost
            className="rounded-md border border-primary bg-popover px-2 py-1 text-xs font-medium text-popover-foreground"
          >
            {activeDrag.label}
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}
