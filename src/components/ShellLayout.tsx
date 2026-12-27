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
import { Trash2 } from 'lucide-react';
import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Copy, GripVertical, Plus, RotateCcw, X } from '@/components/AnimatedIcon';
import { ColorPicker } from '@/components/ColorPicker';
import { SHELL_ELEMENT_RENDERERS } from '@/components/shell-elements';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useSidebar } from '@/components/ui/sidebar';
import { Slider } from '@/components/ui/slider';
import { PINNED_PLACEMENTS } from '@/lib/pinned-placement';
import { updateSettingsValues, useSetting } from '@/lib/settings';
import {
  createShellInstance,
  findShellInstance,
  isShellElementPlaced,
  SHELL_ELEMENT_MAP,
  SHELL_ELEMENTS,
  SHELL_REGIONS,
  type ShellElementInstance,
  type ShellLayoutConfig,
  type ShellRegionId,
} from '@/lib/shell-layout';
import { useAppStore } from '@/store/app-store';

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
]);

let persistTimer: ReturnType<typeof setTimeout> | null = null;

/** Apply a layout change live; persist (debounced) into the settings record. */
export function applyShellLayout(config: ShellLayoutConfig, persist = true) {
  useAppStore.getState().setShellLayout(config, true);
  if (!persist) return;
  if (persistTimer) clearTimeout(persistTimer);
  persistTimer = setTimeout(() => {
    updateSettingsValues({ 'general.shellLayout': config });
  }, 400);
}

function updateInstance(instanceId: string, patch: Partial<ShellElementInstance>) {
  const config = useAppStore.getState().shellLayout;
  const found = findShellInstance(config, instanceId);
  if (!found) return;
  const regions = { ...config.regions };
  regions[found.region] = regions[found.region].map((entry) =>
    entry.instanceId === instanceId ? { ...entry, ...patch } : entry,
  );
  applyShellLayout({ ...config, regions });
}

function removeInstance(instanceId: string) {
  const config = useAppStore.getState().shellLayout;
  const regions = { ...config.regions };
  for (const { id } of SHELL_REGIONS) {
    regions[id] = regions[id].filter((entry) => entry.instanceId !== instanceId);
  }
  if (useAppStore.getState().selectedShellInstance === instanceId) {
    useAppStore.getState().setSelectedShellInstance(null);
  }
  applyShellLayout({ ...config, regions });
}

function addElement(elementId: string, region: ShellRegionId, index?: number) {
  const def = SHELL_ELEMENT_MAP.get(elementId);
  if (!def?.allowedRegions.includes(region)) return;
  const config = useAppStore.getState().shellLayout;
  if (!def.multi && isShellElementPlaced(config, elementId)) return;
  const instance = createShellInstance(elementId, region);
  const regions = { ...config.regions };
  const list = [...regions[region]];
  list.splice(index ?? list.length, 0, instance);
  regions[region] = list;
  applyShellLayout({ ...config, regions });
  useAppStore.getState().setSelectedShellInstance(instance.instanceId);
}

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
    borderRadius: style.radius !== undefined ? `${style.radius}px` : undefined,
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

  const collapsedSidebar = region === 'sidebar' && sidebarState === 'collapsed';
  if (collapsedSidebar && !COLLAPSED_VISIBLE.has(instance.elementId) && !editMode) return null;

  const def = SHELL_ELEMENT_MAP.get(instance.elementId);

  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: selection is mouse-driven in edit mode; keyboard drag via handle
    // biome-ignore lint/a11y/noStaticElementInteractions: edit-mode selection wrapper
    <div
      ref={setNodeRef}
      data-shell-element={instance.elementId}
      data-highlight-active={(editMode && selected) || undefined}
      className={`relative flex min-w-0 ${
        region === 'sidebar' ? 'w-full flex-col' : 'items-center'
      } ${instance.elementId === 'file-tree' ? 'min-h-0' : ''} ${
        editMode
          ? `rounded-md outline-1 outline-dashed outline-offset-1 ${
              selected ? 'outline-primary' : 'outline-muted-foreground/40'
            }`
          : ''
      } ${isDragging ? 'opacity-40' : ''}`}
      style={{
        ...instanceStyle(instance, region),
        transform: CSS.Transform.toString(transform),
        transition,
      }}
      onClick={
        editMode
          ? (event) => {
              event.stopPropagation();
              setSelected(instance.instanceId);
            }
          : undefined
      }
    >
      {editMode ? (
        <button
          type="button"
          aria-label={`Drag ${def?.label ?? instance.elementId}`}
          className="absolute -top-2 -left-1 z-30 flex size-4 cursor-grab items-center justify-center rounded bg-primary text-primary-foreground shadow active:cursor-grabbing"
          {...attributes}
          {...listeners}
          onClick={(event) => event.stopPropagation()}
        >
          <GripVertical className="size-3" />
        </button>
      ) : null}
      {/* flex-1 in every region: the wrapper above carries the instance's
          flexGrow/Shrink/Basis, and this inner box must actually fill it
          or a growing element (omnibar in the status bar) allocates space
          its content never receives. Children keep their natural size
          unless they opt into w-full/flex-1 themselves. */}
      <div
        className={`flex min-w-0 flex-1 ${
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
          <span className="truncate px-1 py-1 text-[10px] text-muted-foreground">{def?.label}</span>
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
    // biome-ignore lint/a11y/noStaticElementInteractions: region container; click only expands collapsed sidebar
    // biome-ignore lint/a11y/useKeyWithClickEvents: same as above
    <div
      ref={setNodeRef}
      data-shell-region={region}
      onClick={onClick}
      className={`relative flex min-w-0 ${
        region === 'sidebar' ? 'min-h-0 flex-1 flex-col gap-1' : 'items-center'
      } ${editMode && isOver ? 'bg-primary/5' : ''} ${className}`}
    >
      {editMode ? (
        <span className="pointer-events-none absolute top-0 left-1 z-30 -translate-y-1/2 rounded bg-primary px-1 text-[9px] font-medium tracking-wide text-primary-foreground uppercase">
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
        <span className="px-2 py-1 text-[11px] text-muted-foreground italic">
          Drop elements here
        </span>
      ) : null}
    </div>
  );
}

function PaletteItem({ elementId }: { elementId: string }) {
  const def = SHELL_ELEMENT_MAP.get(elementId);
  const config = useAppStore((state) => state.shellLayout);
  const selectedId = useAppStore((state) => state.selectedShellInstance);
  const placed = def && !def.multi && isShellElementPlaced(config, elementId);
  const { attributes, listeners, setNodeRef, isDragging } = useSortable({
    id: `palette:${elementId}`,
    data: { palette: true, elementId },
    disabled: Boolean(placed),
  });
  if (!def) return null;

  const add = () => {
    const selected = selectedId ? findShellInstance(config, selectedId) : null;
    const region =
      selected && def.allowedRegions.includes(selected.region)
        ? selected.region
        : def.allowedRegions[0];
    addElement(elementId, region);
  };

  return (
    <div
      ref={setNodeRef}
      className={`flex items-center gap-1 rounded-md border border-border px-1.5 py-1 text-xs ${
        placed ? 'opacity-40' : ''
      } ${isDragging ? 'opacity-40' : ''}`}
    >
      <button
        type="button"
        aria-label={`Drag ${def.label} into a region`}
        className="cursor-grab text-muted-foreground active:cursor-grabbing disabled:cursor-default"
        disabled={Boolean(placed)}
        {...attributes}
        {...listeners}
      >
        <GripVertical className="size-3.5" />
      </button>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{def.label}</span>
        <span className="block truncate text-[10px] text-muted-foreground">
          {def.allowedRegions.join(' · ')}
          {placed ? ' · placed' : ''}
        </span>
      </span>
      <Button
        variant="ghost"
        size="icon"
        className="size-6 shrink-0"
        disabled={Boolean(placed)}
        aria-label={`Add ${def.label}`}
        onClick={add}
      >
        <Plus className="size-3.5" />
      </Button>
    </div>
  );
}

function Inspector() {
  const config = useAppStore((state) => state.shellLayout);
  const selectedId = useAppStore((state) => state.selectedShellInstance);
  const pinnedPlacement = useSetting<string>('general.pinnedPlacement');
  const pinnedActivityBarSide = useSetting<string>('general.activityBarSide');
  const pinnedDockPosition = useSetting<string>('general.pinnedDockPosition');
  const found = selectedId ? findShellInstance(config, selectedId) : null;
  if (!found) {
    return (
      <p className="text-xs text-muted-foreground">
        Click an element in the titlebar, status bar or sidebar to edit its flex and styling. Drag
        the handle to move it between regions.
      </p>
    );
  }
  const { instance, region } = found;
  const def = SHELL_ELEMENT_MAP.get(instance.elementId);
  const style = instance.style ?? {};
  const patchStyle = (patch: Partial<NonNullable<ShellElementInstance['style']>>) =>
    updateInstance(instance.instanceId, { style: { ...style, ...patch } });

  const numberRow = (
    label: string,
    value: number,
    min: number,
    max: number,
    step: number,
    onChange: (value: number) => void,
  ) => (
    <div className="grid grid-cols-[72px_1fr_52px] items-center gap-2">
      <Label className="text-xs">{label}</Label>
      <Slider
        value={[value]}
        min={min}
        max={max}
        step={step}
        onValueChange={(next) => onChange(Array.isArray(next) ? next[0] : next)}
      />
      <Input
        type="number"
        className="h-7 px-1.5 text-xs"
        value={value}
        min={min}
        max={max}
        step={step}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </div>
  );

  return (
    <div className="grid gap-2.5">
      <div className="flex items-center gap-2">
        <p className="min-w-0 flex-1 truncate text-sm font-medium">{def?.label}</p>
        <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
          {region}
        </span>
        {def?.multi ? (
          <Button
            variant="ghost"
            size="icon"
            className="size-7"
            aria-label="Duplicate"
            onClick={() => {
              const copy = createShellInstance(instance.elementId, region, {
                flexGrow: instance.flexGrow,
                flexShrink: instance.flexShrink,
                flexBasis: instance.flexBasis,
                align: instance.align,
                style: { ...style },
                props: instance.props ? { ...instance.props } : undefined,
              });
              const regions = { ...config.regions };
              const list = [...regions[region]];
              list.splice(found.index + 1, 0, copy);
              regions[region] = list;
              applyShellLayout({ ...config, regions });
              useAppStore.getState().setSelectedShellInstance(copy.instanceId);
            }}
          >
            <Copy className="size-3.5" />
          </Button>
        ) : null}
        <Button
          variant="ghost"
          size="icon"
          className="size-7 text-destructive"
          aria-label="Remove element"
          onClick={() => removeInstance(instance.instanceId)}
        >
          <Trash2 className="size-3.5" />
        </Button>
      </div>

      {instance.elementId === 'pinned-list' ? (
        <div className="grid gap-1.5">
          <div className="grid grid-cols-[72px_1fr] items-center gap-2">
            <Label className="text-xs">Placement</Label>
            <Select
              value={pinnedPlacement ?? 'sidebar'}
              onValueChange={(value) => updateSettingsValues({ 'general.pinnedPlacement': value })}
            >
              <SelectTrigger className="h-7 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PINNED_PLACEMENTS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {pinnedPlacement === 'activity-bar' ? (
            <div className="grid grid-cols-[72px_1fr] items-center gap-2">
              <Label className="text-xs">Bar side</Label>
              <Select
                value={pinnedActivityBarSide ?? 'left'}
                onValueChange={(value) =>
                  updateSettingsValues({ 'general.activityBarSide': value })
                }
              >
                <SelectTrigger className="h-7 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="left">Left</SelectItem>
                  <SelectItem value="right">Right</SelectItem>
                </SelectContent>
              </Select>
            </div>
          ) : null}
          {pinnedPlacement === 'dock-floating' ? (
            <div className="grid grid-cols-[72px_1fr] items-center gap-2">
              <Label className="text-xs">Dock edge</Label>
              <Select
                value={pinnedDockPosition ?? 'bottom'}
                onValueChange={(value) =>
                  updateSettingsValues({ 'general.pinnedDockPosition': value })
                }
              >
                <SelectTrigger className="h-7 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="bottom">Bottom</SelectItem>
                  <SelectItem value="left">Left</SelectItem>
                  <SelectItem value="right">Right</SelectItem>
                </SelectContent>
              </Select>
            </div>
          ) : null}
        </div>
      ) : null}

      {instance.elementId === 'label' ? (
        <div className="grid gap-1">
          <Label className="text-xs">Text</Label>
          <Input
            className="h-8"
            value={instance.props?.text ?? ''}
            onChange={(event) =>
              updateInstance(instance.instanceId, { props: { text: event.target.value } })
            }
          />
        </div>
      ) : null}

      {numberRow('Flex grow', instance.flexGrow ?? 0, 0, 4, 0.25, (value) =>
        updateInstance(instance.instanceId, { flexGrow: value }),
      )}
      {numberRow('Flex shrink', instance.flexShrink ?? 1, 0, 3, 0.25, (value) =>
        updateInstance(instance.instanceId, { flexShrink: value }),
      )}
      <div className="grid grid-cols-[72px_1fr] items-center gap-2">
        <Label className="text-xs">Flex basis</Label>
        <Input
          className="h-7 text-xs"
          value={instance.flexBasis ?? 'auto'}
          placeholder="auto / 120px / 25%"
          onChange={(event) =>
            updateInstance(instance.instanceId, { flexBasis: event.target.value })
          }
        />
      </div>
      <div className="grid grid-cols-[72px_1fr] items-center gap-2">
        <Label className="text-xs">Align</Label>
        <Select
          value={instance.align ?? 'auto'}
          onValueChange={(value) =>
            updateInstance(instance.instanceId, {
              align: value as ShellElementInstance['align'],
            })
          }
        >
          <SelectTrigger className="h-7 text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {['auto', 'start', 'center', 'end', 'stretch'].map((value) => (
              <SelectItem key={value} value={value}>
                {value}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="grid grid-cols-[72px_1fr_auto] items-center gap-2">
        <Label className="text-xs">Background</Label>
        <ColorPicker
          value={style.background ?? 'transparent'}
          onChange={(value) => patchStyle({ background: value })}
          label="Element background"
        />
        <Button
          variant="ghost"
          size="sm"
          className="h-7 px-1.5 text-xs"
          disabled={!style.background}
          onClick={() => patchStyle({ background: undefined })}
        >
          Clear
        </Button>
      </div>
      {numberRow('Padding', style.padding ?? 0, 0, 24, 1, (value) =>
        patchStyle({ padding: value || undefined }),
      )}
      {numberRow('Radius', style.radius ?? 0, 0, 24, 1, (value) =>
        patchStyle({ radius: value || undefined }),
      )}
      {numberRow('Opacity', style.opacity ?? 1, 0.1, 1, 0.05, (value) =>
        patchStyle({ opacity: value >= 1 ? undefined : value }),
      )}
      <label className="flex items-center gap-2 text-xs">
        <input
          type="checkbox"
          checked={Boolean(style.marginAuto)}
          onChange={(event) => patchStyle({ marginAuto: event.target.checked || undefined })}
        />
        Push to end (margin auto)
      </label>

      <div className="flex flex-wrap gap-1">
        {SHELL_REGIONS.filter(
          (entry) => entry.id !== region && def?.allowedRegions.includes(entry.id),
        ).map((entry) => (
          <Button
            key={entry.id}
            variant="outline"
            size="sm"
            className="h-7 text-xs"
            onClick={() => {
              const regions = { ...config.regions };
              regions[region] = regions[region].filter(
                (item) => item.instanceId !== instance.instanceId,
              );
              regions[entry.id] = [...regions[entry.id], instance];
              applyShellLayout({ ...config, regions });
            }}
          >
            Move to {entry.label}
          </Button>
        ))}
      </div>
    </div>
  );
}

function RegionVisibility() {
  const config = useAppStore((state) => state.shellLayout);
  const hidden = config.hiddenRegions ?? [];
  const toggle = (region: ShellRegionId, show: boolean) => {
    const next = show ? hidden.filter((entry) => entry !== region) : [...hidden, region];
    applyShellLayout({ ...config, hiddenRegions: next.length ? next : undefined });
  };
  return (
    <div className="grid gap-1.5">
      <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
        Bars
      </p>
      {SHELL_REGIONS.filter(({ id }) => id !== 'sidebar').map(({ id, label }) => (
        <label key={id} className="flex items-center gap-2 text-xs">
          <input
            type="checkbox"
            checked={!hidden.includes(id)}
            onChange={(event) => toggle(id, event.target.checked)}
          />
          Show {label.toLowerCase()}
        </label>
      ))}
    </div>
  );
}

function EditPanel() {
  const setEditMode = useAppStore((state) => state.setShellEditMode);
  // Portal to <body>: the panel must never be clipped by the rounded main
  // card or trapped under a chrome stacking context (titlebar z-20,
  // floating Dockview groups z-40, menus/dialogs z-50). React context
  // (DndContext for the palette) still flows through the portal.
  return createPortal(
    <div
      role="dialog"
      aria-label="Edit shell layout"
      data-shell-edit-panel=""
      className="fixed top-12 right-3 z-[100] flex max-h-[calc(100dvh-6rem)] w-80 max-w-[calc(100vw-1.5rem)] flex-col overflow-hidden rounded-xl border border-border bg-popover text-popover-foreground shadow-xl"
    >
      <div className="flex items-center gap-2 border-b border-border px-3 py-2">
        <p className="flex-1 text-sm font-semibold">Edit shell layout</p>
        <Button
          variant="ghost"
          size="sm"
          className="h-7 text-xs"
          onClick={() => {
            updateSettingsValues({ 'general.shellLayout': null });
            useAppStore.getState().setSelectedShellInstance(null);
          }}
        >
          <RotateCcw className="size-3.5" /> Reset
        </Button>
        <Button size="sm" className="h-7 text-xs" onClick={() => setEditMode(false)}>
          <Check className="size-3.5" /> Done
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="size-7"
          aria-label="Exit edit mode"
          onClick={() => setEditMode(false)}
        >
          <X className="size-4" />
        </Button>
      </div>
      <div className="grid min-h-0 gap-3 overflow-y-auto p-3">
        <RegionVisibility />
        <Inspector />
        <div className="grid gap-1.5">
          <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
            Add element
          </p>
          <SortableContext items={SHELL_ELEMENTS.map((def) => `palette:${def.id}`)}>
            {SHELL_ELEMENTS.map((def) => (
              <PaletteItem key={def.id} elementId={def.id} />
            ))}
          </SortableContext>
          <p className="text-[11px] text-muted-foreground">
            Click + to add, or drag into the titlebar, status bar or sidebar. Layout saves
            automatically to this browser and your account.
          </p>
        </div>
      </div>
    </div>,
    document.body,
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

  // Esc exits edit mode (the chrome itself is pointer-events-none while
  // editing, so menu/account entry points can't be used to leave).
  useEffect(() => {
    if (!editMode) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') useAppStore.getState().setShellEditMode(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [editMode]);

  const regionOfOver = (overId: string): ShellRegionId | null => {
    if (overId.startsWith(REGION_PREFIX))
      return overId.slice(REGION_PREFIX.length) as ShellRegionId;
    const found = findShellInstance(useAppStore.getState().shellLayout, overId);
    return found?.region ?? null;
  };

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
    const from = findShellInstance(config, String(active.id));
    if (!from) return;
    const targetRegion = regionOfOver(String(over.id));
    if (!targetRegion || targetRegion === from.region) return;
    const def = SHELL_ELEMENT_MAP.get(from.instance.elementId);
    if (!def?.allowedRegions.includes(targetRegion)) return;
    const regions = { ...config.regions };
    regions[from.region] = regions[from.region].filter(
      (entry) => entry.instanceId !== from.instance.instanceId,
    );
    const overFound = findShellInstance(config, String(over.id));
    const list = [...regions[targetRegion]];
    list.splice(overFound ? overFound.index : list.length, 0, from.instance);
    regions[targetRegion] = list;
    // Live move only; persisted on drag end.
    useAppStore.getState().setShellLayout({ ...config, regions }, true);
  };

  const onDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveDrag(null);
    const activeId = String(active.id);

    if (activeId.startsWith('palette:')) {
      if (!over) return;
      const elementId = activeId.slice('palette:'.length);
      const targetRegion = regionOfOver(String(over.id));
      if (!targetRegion) return;
      const overFound = findShellInstance(useAppStore.getState().shellLayout, String(over.id));
      addElement(elementId, targetRegion, overFound?.index);
      return;
    }

    const config = useAppStore.getState().shellLayout;
    if (over && String(over.id) !== activeId) {
      const from = findShellInstance(config, activeId);
      const to = findShellInstance(config, String(over.id));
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
      {editMode ? <EditPanel /> : null}
      <DragOverlay>
        {activeDrag ? (
          <div className="rounded-md border border-primary bg-popover px-2 py-1 text-xs font-medium text-popover-foreground shadow-lg">
            {activeDrag.label}
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}
