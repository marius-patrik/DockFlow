import { useDroppable } from '@dnd-kit/core';
import {
  horizontalListSortingStrategy,
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical } from '@/components/AnimatedIcon';
import { SHELL_ELEMENT_RENDERERS } from '@/components/shell-elements';
import { Button } from '@/components/ui/button';
import { useSidebar } from '@/components/ui/sidebar';
import { isStatusItemVisible } from '@/lib/is-status-item-visible';
import { parseHiddenStatusItems } from '@/lib/parse-hidden-status-items';
import {
  resolveShellBars,
  SHELL_ELEMENT_MAP,
  type ShellElementInstance,
  type ShellRegionId,
  shellBarOrientation,
} from '@/lib/shell-layout';
import { useSetting } from '@/lib/use-setting';
import { useAppStore } from '@/store/app-store';
import { COLLAPSED_VISIBLE, REGION_PREFIX } from './ShellLayout';
import { instanceStyle } from './ShellLayout-instance-style';

const EMPTY_INSTANCES: never[] = [];

function SortableElement({
  instance,
  region,
  vertical,
}: {
  instance: ShellElementInstance;
  region: ShellRegionId;
  vertical: boolean;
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
      className={`relative flex max-w-full min-w-0 ${
        vertical ? 'w-full flex-col' : 'shrink-0 items-center overflow-visible'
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
          className="absolute -top-2.5 -start-1 z-30 flex h-5 max-w-full cursor-grab items-center gap-0.5 overflow-hidden rounded-full bg-primary pe-1.5 ps-0.5 text-micro font-medium whitespace-nowrap text-primary-foreground shadow-(--menu-shadow) active:cursor-grabbing"
          {...attributes}
          {...listeners}
          onClick={(event) => event.stopPropagation()}
        >
          <GripVertical className="size-3 shrink-0" />
          <span className="min-w-0 truncate">{def?.label ?? instance.elementId}</span>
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
        className={`flex max-w-full min-w-0 ${vertical ? 'flex-1' : 'flex-[1_1_auto]'} ${
          vertical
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
  const instances = useAppStore((state) => state.shellLayout.regions[region] ?? EMPTY_INSTANCES);
  const shellLayout = useAppStore((state) => state.shellLayout);
  const bar = resolveShellBars(shellLayout).find((entry) => entry.id === region);
  const vertical = bar ? shellBarOrientation(bar.placement) === 'vertical' : region === 'sidebar';
  const editMode = useAppStore((state) => state.shellEditMode);
  const { setNodeRef, isOver } = useDroppable({
    id: `${REGION_PREFIX}${region}`,
    data: { region },
    disabled: !editMode,
  });
  const label = bar?.label;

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
      className={`relative flex max-w-full min-w-0 outline-none focus-visible:ring-(length:--ring-width) focus-visible:ring-ring/50 ${
        vertical ? 'min-h-0 flex-1 flex-col gap-1' : 'items-center'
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
        strategy={vertical ? verticalListSortingStrategy : horizontalListSortingStrategy}
      >
        {instances.map((instance) => (
          <SortableElement
            key={instance.instanceId}
            instance={instance}
            region={region}
            vertical={vertical}
          />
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
