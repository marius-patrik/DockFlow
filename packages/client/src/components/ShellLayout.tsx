import {
  closestCenter,
  DndContext,
  type DragEndEvent,
  type DragOverEvent,
  DragOverlay,
  type DragStartEvent,
  KeyboardSensor,
  PointerSensor,
  useDroppable,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  arrayMove,
  horizontalListSortingStrategy,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from 'react';
import { GripVertical } from '@/components/AnimatedIcon';
import { SHELL_ELEMENT_RENDERERS } from '@/components/shell-elements';
import { Button } from '@/components/ui/button';
import { useSidebar } from '@/components/ui/sidebar';
import { applyShellLayout } from '@/lib/apply-shell-layout';
import { isStatusItemVisible } from '@/lib/is-status-item-visible';
import { closePanelById, floatPanelById, openPanel } from '@/lib/layout';
import { TAB_BAR_SELECTION_ID, tabBarPositionFromDrag } from '@/lib/layout-edit-forms';
import { parseHiddenStatusItems } from '@/lib/parse-hidden-status-items';
import { updateSettingsValues, useSetting } from '@/lib/settings';
import {
  findShellInstance,
  SHELL_ELEMENT_MAP,
  SHELL_REGIONS,
  type ShellElementInstance,
  type ShellLayoutConfig,
  type ShellRegionId,
} from '@/lib/shell-layout';
import { addShellElement } from '@/lib/shell-layout-actions';
import { computedThemeVar } from '@/lib/theme';
import { parseMotionDurationMs } from '@/lib/window-minimize/parse-motion-duration-ms';
import { useAppStore } from '@/store/app-store';

export { removeShellElementInstance } from '@/lib/shell-layout-actions';

/**
 * Shell layout edit mode runtime: one DndContext spans titlebar, status bar
 * and sidebar so elements drag between regions; each region renders its
 * instances from the stored config. Outside edit mode this is a plain flex
 * row/column — no handles, no outlines, identical to the static shell.
 */

const REGION_PREFIX = 'region:';

/** Elements hidden when the sidebar is icon-collapsed (pinned + account stay). */
const COLLAPSED_VISIBLE = new Set([
  'pinned-list',
  // Lower section collapses to its view icon (SidebarSection), not vanish.
  'file-tree',
  'account-menu',
  'sidebar-toggle',
  'omnibar',
  'edit-layout-button',
  'layout-controls',
]);

export { applyShellLayout };

function instanceStyle(instance: ShellElementInstance, region: ShellRegionId): CSSProperties {
  const style = instance.style ?? {};
  const sidebar = region === 'sidebar';
  const grow = instance.flexGrow ?? 0;
  // Sidebar column sizing contract: fixed chrome (Pinned, account, …)
  // keeps its intrinsic height and never shrinks; the growing element
  // (the file-tree lower section) starts from a 0% basis and absorbs
  // all leftover/shortfall, scrolling internally. The old 0 1 auto +
  // min-height:0 on every element let a tall lower section (its
  // basis:auto intrinsic height is the full un-scrolled list) force
  // Pinned/account wrappers to shrink below their content, which then
  // overflowed visibly and overlapped the section below. An explicit
  // non-auto basis from layout edit mode is still honoured; the
  // shrink/basis controls keep their meaning in the bars.
  const scrollSection = sidebar && instance.elementId === 'file-tree';
  return {
    flexGrow: grow,
    flexShrink: sidebar && grow === 0 && !scrollSection ? 0 : (instance.flexShrink ?? 1),
    flexBasis:
      sidebar && grow > 0 && (instance.flexBasis ?? 'auto') === 'auto'
        ? '0%'
        : (instance.flexBasis ?? 'auto'),
    alignSelf:
      instance.align && instance.align !== 'auto'
        ? instance.align === 'start'
          ? 'flex-start'
          : instance.align === 'end'
            ? 'flex-end'
            : instance.align
        : undefined,
    background: style.background,
    padding: style.padding !== undefined ? `${style.padding}px` : undefined,
    margin: style.margin !== undefined ? `${style.margin}px` : undefined,
    borderRadius: style.radius !== undefined ? `${style.radius}px` : undefined,
    border:
      style.borderWidth !== undefined
        ? `${style.borderWidth}px solid ${style.borderColor ?? 'var(--border)'}`
        : undefined,
    gap: style.gap !== undefined ? `${style.gap}px` : undefined,
    fontSize: style.fontSize !== undefined ? `${style.fontSize}px` : undefined,
    fontWeight: style.fontWeight !== undefined ? style.fontWeight : undefined,
    opacity: style.opacity,
    marginTop: style.marginAuto && region === 'sidebar' ? 'auto' : undefined,
    marginLeft: style.marginAuto && region !== 'sidebar' ? 'auto' : undefined,
    // min-*: 0 on the region's main axis, or flex-shrink/basis can never
    // go below the content size (the omnibar stayed at its fixed width).
    // In the sidebar only growers / the scroll section may go below
    // content height; fixed elements keep the intrinsic floor (above).
    minWidth: 0,
    minHeight: sidebar && (grow > 0 || scrollSection) ? 0 : undefined,
  };
}

function SortableElement({
  instance,
  region,
}: {
  instance: ShellElementInstance;
  region: ShellRegionId;
}) {
  const editMode = useAppStore((state) => state.shellEditMode);
  const hiddenStatusItems = parseHiddenStatusItems(
    useSetting<unknown>('general.hiddenStatusItems'),
  );
  const selected = useAppStore((state) => state.selectedShellInstance === instance.instanceId);
  const setSelected = useAppStore((state) => state.setSelectedShellInstance);
  const { state: sidebarState } = useSidebar();
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: instance.instanceId,
    data: { region, elementId: instance.elementId },
    disabled: !editMode,
  });
  const Renderer = SHELL_ELEMENT_RENDERERS[instance.elementId];
  if (!Renderer) return null;
  // Status-bar item toggles (right-click menu): hidden items leave the
  // bar entirely; layout edit mode still shows them for rearrangement.
  if (
    region === 'statusbar' &&
    !editMode &&
    !isStatusItemVisible(hiddenStatusItems, instance.elementId)
  ) {
    return null;
  }

  const collapsedSidebar = region === 'sidebar' && sidebarState === 'collapsed';
  if (collapsedSidebar && !COLLAPSED_VISIBLE.has(instance.elementId) && !editMode) return null;

  const def = SHELL_ELEMENT_MAP.get(instance.elementId);

  return (
    <div
      ref={setNodeRef}
      data-shell-element={instance.elementId}
      data-shell-instance={instance.instanceId}
      data-shell-region={region}
      data-highlight-active={(editMode && selected) || undefined}
      className={`relative flex min-w-0 ${
        region === 'sidebar' ? 'w-full flex-col' : 'shrink-0 items-center overflow-visible'
      } ${instance.elementId === 'file-tree' ? 'min-h-0' : ''} ${
        editMode
          ? `cursor-grab rounded-md outline-1 outline-dashed outline-offset-1 active:cursor-grabbing ${
              selected ? 'outline-primary' : 'outline-muted-foreground/40'
            }`
          : ''
      } ${isDragging ? 'opacity-40' : ''}`}
      style={{
        ...instanceStyle(instance, region),
        transform: CSS.Transform.toString(transform),
        transition,
      }}
      {...(editMode ? listeners : {})}
    >
      {editMode ? (
        <Button
          variant="default"
          size="default"
          type="button"
          aria-label={`Drag ${def?.label ?? instance.elementId}`}
          className="absolute -top-2.5 -start-1 z-30 flex h-5 cursor-grab items-center gap-0.5 rounded-full bg-primary pe-1.5 ps-0.5 text-micro font-medium whitespace-nowrap text-primary-foreground shadow-(--menu-shadow) active:cursor-grabbing"
          {...attributes}
          {...listeners}
          onClick={(event) => event.stopPropagation()}
        >
          <GripVertical className="size-3" />
          {def?.label ?? instance.elementId}
        </Button>
      ) : null}
      {editMode ? (
        // Selection overlay: a real button covering the element (inner
        // content is pointer-events-none in edit mode), so selecting an
        // element for the inspector works by click and by keyboard.
        // Dragging still starts anywhere via the wrapper's dnd listeners;
        // keyboard dragging stays on the handle button above.
        <Button
          variant="plain"
          size="none"
          type="button"
          aria-label={`Select ${def?.label ?? instance.elementId}`}
          aria-pressed={selected}
          className="absolute inset-0 z-20 cursor-grab rounded-md outline-none focus-visible:ring-(length:--ring-width) focus-visible:ring-ring/60 active:cursor-grabbing"
          onClick={(event) => {
            event.stopPropagation();
            setSelected(instance.instanceId);
          }}
          onKeyDown={(event) => {
            // Keep Enter/Space for button activation; the wrapper's dnd
            // keyboard activator would otherwise pick the element up.
            if (event.key === 'Enter' || event.key === ' ') event.stopPropagation();
          }}
        />
      ) : null}
      {/* Grow to fill the wrapper in every region: the wrapper above
          carries the instance's flexGrow/Shrink/Basis, and this inner
          box must actually fill it or a growing element (omnibar in
          the status bar) allocates space its content never receives.
          In the bars the basis is auto, not flex-1's 0%: the wrapper's
          intrinsic size must carry the content's measured basis (the
          global toolbar's full action row) or its allocation follows
          the partitioned visible row and collapses to More+help.
          Sidebar keeps flex-1 (column sizing contract above).
          Children keep their natural size unless they opt into
          w-full/flex-1 themselves. */}
      <div
        className={`flex min-w-0 ${region === 'sidebar' ? 'flex-1' : 'flex-[1_1_auto]'} ${
          region === 'sidebar'
            ? // Collapsed rail: centre fixed-width children (the 24/28/32px
              // sidebar toggle) in the 32px column instead of left-aligning
              // them; w-full children (pinned/account/omnibar menus) are
              // unaffected. See index.css collapsed-centering block.
              `min-h-0 w-full flex-col ${collapsedSidebar ? 'items-center' : ''} ${
                instance.elementId === 'file-tree' ? 'overflow-hidden' : ''
              }`
            : 'items-center'
        } ${editMode ? 'pointer-events-none' : ''}`}
      >
        {collapsedSidebar && editMode && !COLLAPSED_VISIBLE.has(instance.elementId) ? (
          <span className="truncate px-1 py-1 text-mini text-muted-foreground">{def?.label}</span>
        ) : (
          <Renderer region={region} instance={instance} />
        )}
      </div>
    </div>
  );
}

export function ShellRegion({
  region,
  className = '',
  onClick,
}: {
  region: ShellRegionId;
  className?: string;
  onClick?: (event: React.MouseEvent) => void;
}) {
  const instances = useAppStore((state) => state.shellLayout.regions[region]);
  const editMode = useAppStore((state) => state.shellEditMode);
  const { setNodeRef, isOver } = useDroppable({
    id: `${REGION_PREFIX}${region}`,
    data: { region },
    disabled: !editMode,
  });
  const label = SHELL_REGIONS.find((entry) => entry.id === region)?.label;

  return (
    // Labelled region landmark. The optional click handler (expand the
    // collapsed sidebar from its empty space) gets a keyboard path:
    // the region is focusable when a handler is present and Enter/Space
    // on the region itself activates it.
    <section
      ref={setNodeRef}
      aria-label={label ? `${label} region` : region}
      tabIndex={onClick ? 0 : undefined}
      data-shell-region={region}
      data-shell-region-container={region}
      onClick={onClick}
      onKeyDown={
        onClick
          ? (event) => {
              if (event.target !== event.currentTarget) return;
              if (event.key !== 'Enter' && event.key !== ' ') return;
              event.preventDefault();
              // The handler only inspects event.target.
              onClick(event as unknown as React.MouseEvent);
            }
          : undefined
      }
      className={`relative flex min-w-0 outline-none focus-visible:ring-(length:--ring-width) focus-visible:ring-ring/50 ${
        region === 'sidebar' ? 'min-h-0 flex-1 flex-col gap-1' : 'items-center'
      } ${editMode && isOver ? 'bg-primary/5' : ''} ${className}`}
    >
      {editMode && isOver ? (
        <>
          <span data-snap-guide="top" aria-hidden />
          <span data-snap-guide="bottom" aria-hidden />
          <span data-snap-guide="left" aria-hidden />
          <span data-snap-guide="right" aria-hidden />
        </>
      ) : null}
      {editMode ? (
        <span className="pointer-events-none absolute top-0 start-1 z-30 -translate-y-1/2 rounded bg-primary px-1 text-micro font-medium tracking-wide text-primary-foreground uppercase">
          {label}
        </span>
      ) : null}
      <SortableContext
        items={instances.map((instance) => instance.instanceId)}
        strategy={
          region === 'sidebar' ? verticalListSortingStrategy : horizontalListSortingStrategy
        }
      >
        {instances.map((instance) => (
          <SortableElement key={instance.instanceId} instance={instance} region={region} />
        ))}
      </SortableContext>
      {editMode && instances.length === 0 ? (
        <span className="px-2 py-1 text-caption text-muted-foreground italic">
          Drop elements here
        </span>
      ) : null}
    </section>
  );
}

export function ShellLayoutProvider({ children }: { children: ReactNode }) {
  const editMode = useAppStore((state) => state.shellEditMode);
  const [activeDrag, setActiveDrag] = useState<{ label: string } | null>(null);
  const dragOrigin = useRef<ShellLayoutConfig | null>(null);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  // The layout editor is a real tab (`layout` panel): entering edit
  // mode opens it as a floating window by default (an already-floating
  // editor stays where it is; a docked one floats), leaving edit mode
  // closes it. It remains a normal tab while open — dock, split, pin.
  const wasEditMode = useRef(false);
  useEffect(() => {
    if (editMode && !wasEditMode.current) {
      openPanel('layout');
      floatPanelById('layout', { width: 400, height: window.innerHeight - 24 });
    } else if (!editMode && wasEditMode.current) {
      closePanelById('layout');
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
      // The layout editor's own floating tab bar is not the shell tab bar.
      if (target.closest('.dv-groupview')?.querySelector('[data-panel-id="layout"]')) return;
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
      if (target.closest('.dv-groupview')?.querySelector('[data-panel-id="layout"]')) return;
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
    const def = SHELL_ELEMENT_MAP.get(from.instance.elementId);
    if (!def?.allowedRegions.includes(targetRegion)) return;
    const regions = { ...config.regions };
    regions[from.region] = regions[from.region].filter(
      (entry) => entry.instanceId !== from.instance.instanceId,
    );
    const overFound = findShellInstance(config, normalizeDragId(String(over.id)));
    const list = [...regions[targetRegion]];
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
        regions[from.region] = arrayMove(regions[from.region], from.index, to.index);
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
// inspector instead of switching tabs while editing; dragging it
