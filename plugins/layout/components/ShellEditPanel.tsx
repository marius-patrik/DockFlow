/**
 * Shell layout editor content (palette + inspector + region visibility),
 * hosted by the `layout` Dockview tab (LayoutEditorPanel). Lazy-loaded
 * with the panel chunk so the inspector, colour picker and
 * settings-schema field map stay out of the shell chunk (perf budget).
 * Rendered inside ShellLayoutProvider's DndContext, so palette drags
 * work across regions wherever the tab is docked or floating.
 */
import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { handleRovingKeyDown } from '@dockflow/lib/accessibility/handle-roving-key-down';
import { applyShellLayout } from '@dockflow/lib/apply-shell-layout';
import {
  Check,
  Copy,
  GripVertical,
  Plus,
  RotateCcw,
  X,
} from '@dockflow/lib/components/AnimatedIcon';
import { AllSettingsForm } from '@dockflow/lib/components/all-settings-form';
import { ColorPicker } from '@dockflow/lib/components/ColorPicker';
import {
  GeometryProbeOverlay,
  type GeometryProbeReading,
} from '@dockflow/lib/components/GeometryProbeOverlay';
import { GeneratedSettingField } from '@dockflow/lib/components/generated-setting-field';
import { NumericInput } from '@dockflow/lib/components/NumericInput';
import { TabBarInspector } from '@dockflow/lib/components/tab-bar-inspector';
import { ThemeVariablesForm } from '@dockflow/lib/components/theme-variables-form';
import { Button } from '@dockflow/lib/components/ui/button';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import { Input } from '@dockflow/lib/components/ui/input';
import { Label } from '@dockflow/lib/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@dockflow/lib/components/ui/select';
import { Slider } from '@dockflow/lib/components/ui/slider';
import {
  formatProbeValue,
  summariseMeasurements,
} from '@dockflow/lib/geometry-probe/summarise-measurements';
import {
  matchesSearch,
  SHELL_STYLE_DESCRIPTORS,
  TAB_BAR_SELECTION_ID,
} from '@dockflow/lib/layout-edit-forms';
import type { SettingField } from '@dockflow/lib/settings';
import { updateSettingsValues, useSetting } from '@dockflow/lib/settings';
import { SETTINGS_SCHEMA } from '@dockflow/lib/settings-schema';
import { setSelectedShellInstance } from '@dockflow/lib/shell-host/set-selected-shell-instance';
import { setShellEditMode } from '@dockflow/lib/shell-host/set-shell-edit-mode';
import { useSelectedShellInstance } from '@dockflow/lib/shell-host/use-selected-shell-instance';
import { useShellLayoutConfig } from '@dockflow/lib/shell-host/use-shell-layout-config';
import {
  addShellBar,
  createShellInstance,
  findShellInstance,
  isBuiltinShellBar,
  isElementAllowedInBar,
  isFlexibleShellElement,
  isShellElementPlaced,
  removeShellBar,
  resolveShellBars,
  SHELL_ELEMENT_MAP,
  SHELL_ELEMENTS,
  type ShellBarPlacement,
  type ShellElementInstance,
  type ShellRegionId,
  withShellBarLabel,
  withShellBarOrder,
  withShellBarPlacement,
  withShellRegionVisible,
} from '@dockflow/lib/shell-layout';
import {
  addShellElement,
  removeShellElementInstance,
  updateShellInstance,
} from '@dockflow/lib/shell-layout-actions';
import { useToolbarContributions } from '@dockflow/lib/toolbar';
import { DeclarativeLayoutEditor } from '@dockflow/plugin-layout/components/declarative-layout/DeclarativeLayoutEditor';
import { ChevronDown, ChevronUp, Trash2 } from 'lucide-react';
import { useState } from 'react';

function PaletteItem({ elementId }: { elementId: string }) {
  const def = SHELL_ELEMENT_MAP.get(elementId);
  const config = useShellLayoutConfig();
  const selectedId = useSelectedShellInstance();
  const placed = def && !def.multi && isShellElementPlaced(config, elementId);
  const { attributes, listeners, setNodeRef, isDragging } = useSortable({
    id: `palette:${elementId}`,
    data: { palette: true, elementId },
    disabled: Boolean(placed),
  });
  if (!def) return null;

  const add = () => {
    const selected = selectedId ? findShellInstance(config, selectedId) : null;
    // A selected bar (empty bars have no element instance to select)
    // is the add target when the element fits its orientation.
    const selectedBarId = selectedId?.startsWith('bar:') ? selectedId.slice(4) : selected?.region;
    const selectedBar = selectedBarId
      ? resolveShellBars(config).find((bar) => bar.id === selectedBarId)
      : undefined;
    const region =
      selectedBar && isElementAllowedInBar(elementId, selectedBar)
        ? selectedBar.id
        : def.allowedRegions[0];
    if (region) addShellElement(elementId, region);
  };

  return (
    <div
      ref={setNodeRef}
      className={`flex items-center gap-1 rounded-md border border-border px-1.5 py-1 text-xs ${
        placed ? 'opacity-40' : ''
      } ${isDragging ? 'opacity-40' : ''}`}
    >
      <Button
        variant="plain"
        size="none"
        type="button"
        aria-label={`Drag ${def.label} into a region`}
        className="cursor-grab text-muted-foreground active:cursor-grabbing disabled:cursor-default"
        disabled={Boolean(placed)}
        {...attributes}
        {...listeners}
      >
        <GripVertical className="size-3.5" />
      </Button>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{def.label}</span>
        <span className="block truncate text-mini text-muted-foreground">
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

const SETTING_FIELD_MAP = new Map<string, SettingField>(
  SETTINGS_SCHEMA.sections.flatMap((section) =>
    section.fields.map((field) => [field.key, field] as const),
  ),
);

/** One global setting owned by the selected shell element (Configure…). */
function ElementSettingField({ fieldKey }: { fieldKey: string }) {
  const field: SettingField | undefined = SETTING_FIELD_MAP.get(fieldKey);
  if (!field) return null;
  return <GeneratedSettingField field={field} />;
}

function Inspector() {
  const config = useShellLayoutConfig();
  const selectedId = useSelectedShellInstance();
  const found = selectedId ? findShellInstance(config, selectedId) : null;
  if (selectedId === TAB_BAR_SELECTION_ID) return <TabBarInspector />;
  if (!found) {
    const selectedBar = selectedId?.startsWith('bar:')
      ? resolveShellBars(config).find((bar) => bar.id === selectedId.slice(4))
      : undefined;
    return (
      <p className="text-xs text-muted-foreground">
        {selectedBar
          ? `${selectedBar.label} selected — add elements from the palette below, or drag them onto the bar.`
          : 'Click an element in any bar or the tab bar to edit it, or pick one from the region list below. Drag the handle to move elements between bars.'}
      </p>
    );
  }
  const { instance, region } = found;
  const def = SHELL_ELEMENT_MAP.get(instance.elementId);
  const style = instance.style ?? {};
  const patchStyle = (patch: Partial<NonNullable<ShellElementInstance['style']>>) =>
    updateShellInstance(instance.instanceId, { style: { ...style, ...patch } });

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
      <NumericInput
        id={`shell-geometry-${label.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}`}
        className="h-7 px-1.5 text-xs"
        value={value}
        min={min}
        max={max}
        step={step}
        aria-label={label}
        onChange={onChange}
      />
    </div>
  );

  return (
    <div className="grid gap-2.5">
      <div className="flex items-center gap-2">
        <p className="min-w-0 flex-1 truncate text-sm font-medium">{def?.label}</p>
        <span className="rounded bg-muted px-1.5 py-0.5 text-mini text-muted-foreground">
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
              const list = [...(regions[region] ?? [])];
              list.splice(found.index + 1, 0, copy);
              regions[region] = list;
              applyShellLayout({ ...config, regions });
              setSelectedShellInstance(copy.instanceId);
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
          onClick={() => removeShellElementInstance(instance.instanceId)}
        >
          <Trash2 className="size-3.5" />
        </Button>
      </div>

      {instance.elementId.startsWith('chevron-') ? (
        <div className="grid gap-2">
          <div className="grid grid-cols-[72px_1fr] items-center gap-2">
            <Label className="text-xs">Action</Label>
            <Select
              value={instance.props?.action ?? 'none'}
              onValueChange={(value) =>
                updateShellInstance(instance.instanceId, {
                  props: { ...instance.props, action: value ?? undefined },
                })
              }
            >
              <SelectTrigger className="h-7 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="toggle-sidebar">Toggle sidebar</SelectItem>
                <SelectItem value="toggle-secondary-sidebar">Toggle secondary sidebar</SelectItem>
                <SelectItem value="toggle-secondary-panel">Toggle secondary panel</SelectItem>
                <SelectItem value="none">Decorative</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-[72px_1fr] items-center gap-2">
            <Label className="text-xs">Label</Label>
            <Input
              className="h-7 text-xs"
              value={instance.props?.text ?? ''}
              placeholder="Optional text"
              onChange={(event) =>
                updateShellInstance(instance.instanceId, {
                  props: { ...instance.props, text: event.target.value || undefined },
                })
              }
            />
          </div>
        </div>
      ) : null}

      {instance.elementId === 'label' ? (
        <div className="grid gap-1">
          <Label className="text-xs">Text</Label>
          <Input
            aria-label="Text"
            className="h-8"
            value={instance.props?.text ?? ''}
            onChange={(event) =>
              updateShellInstance(instance.instanceId, { props: { text: event.target.value } })
            }
          />
        </div>
      ) : null}

      {def?.settingsKeys?.length ? (
        <div className="grid gap-2 border-t border-border pt-2">
          <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
            {def.label} settings
          </p>
          {def.settingsKeys.map((key) => (
            <ElementSettingField key={key} fieldKey={key} />
          ))}
        </div>
      ) : null}

      {numberRow('Flex grow', instance.flexGrow ?? 0, 0, 4, 0.25, (value) =>
        updateShellInstance(instance.instanceId, { flexGrow: value }),
      )}
      {/* Shrink is registry-declared (#1854): only flexible absorbers
          can give up width, so the control exists only for them —
          a shrink row on a fixed-content element would be dead. */}
      {isFlexibleShellElement(instance.elementId)
        ? numberRow('Flex shrink', instance.flexShrink ?? 1, 0, 3, 0.25, (value) =>
            updateShellInstance(instance.instanceId, { flexShrink: value }),
          )
        : null}
      <div className="grid grid-cols-[72px_1fr] items-center gap-2">
        <Label className="text-xs">Flex basis</Label>
        <Input
          className="h-7 text-xs"
          value={instance.flexBasis ?? 'auto'}
          placeholder="auto / 120px / 25%"
          onChange={(event) =>
            updateShellInstance(instance.instanceId, { flexBasis: event.target.value })
          }
        />
      </div>
      <div className="grid grid-cols-[72px_1fr] items-center gap-2">
        <Label className="text-xs">Align</Label>
        <Select
          value={instance.align ?? 'auto'}
          onValueChange={(value) =>
            updateShellInstance(instance.instanceId, {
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

      <div className="grid gap-2 border-t border-border pt-2">
        <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Style</p>
        {SHELL_STYLE_DESCRIPTORS.map((descriptor) => {
          const raw = style[descriptor.key];
          if (descriptor.kind === 'boolean') {
            return (
              <label key={descriptor.key} className="flex items-center gap-2 text-xs">
                <Checkbox
                  className="size-4 accent-primary"
                  checked={Boolean(raw)}
                  onCheckedChange={(event) => patchStyle({ [descriptor.key]: event || undefined })}
                />
                {descriptor.label}
              </label>
            );
          }
          if (descriptor.kind === 'color') {
            return (
              <div
                key={descriptor.key}
                className="grid grid-cols-[96px_1fr_auto] items-center gap-2"
              >
                <Label className="text-xs">{descriptor.label}</Label>
                <ColorPicker
                  value={typeof raw === 'string' ? raw : 'transparent'}
                  onChange={(value) => patchStyle({ [descriptor.key]: value })}
                  label={descriptor.label}
                />
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 px-1.5 text-xs"
                  disabled={raw === undefined}
                  onClick={() => patchStyle({ [descriptor.key]: undefined })}
                >
                  Clear
                </Button>
              </div>
            );
          }
          const fallback = descriptor.key === 'opacity' ? 1 : 0;
          return (
            <div key={descriptor.key}>
              {numberRow(
                descriptor.label,
                typeof raw === 'number' ? raw : fallback,
                descriptor.min ?? 0,
                descriptor.max ?? 32,
                descriptor.step ?? 1,
                (value) =>
                  patchStyle({
                    [descriptor.key]: value === descriptor.unsetValue ? undefined : value,
                  }),
              )}
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap gap-1">
        {resolveShellBars(config)
          .filter(
            (entry) => entry.id !== region && isElementAllowedInBar(instance.elementId, entry),
          )
          .map((entry) => (
            <Button
              key={entry.id}
              variant="outline"
              size="sm"
              className="h-7 text-xs"
              onClick={() => {
                const regions = { ...config.regions };
                regions[region] = (regions[region] ?? []).filter(
                  (item) => item.instanceId !== instance.instanceId,
                );
                regions[entry.id] = [...(regions[entry.id] ?? []), instance];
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

function RegionElementRow({
  instance,
  region,
}: {
  instance: ShellElementInstance;
  region: ShellRegionId;
}) {
  const selectedId = useSelectedShellInstance();
  const setSelected = setSelectedShellInstance;
  const def = SHELL_ELEMENT_MAP.get(instance.elementId);
  const selected = selectedId === instance.instanceId;
  const { attributes, listeners, setNodeRef, isDragging } = useSortable({
    id: `row:${instance.instanceId}`,
    data: { region, elementId: instance.elementId },
  });
  return (
    <div
      ref={setNodeRef}
      className={`flex items-center gap-1 px-1.5 py-0.5 ${isDragging ? 'opacity-40' : ''} ${
        selected ? 'bg-(--highlight-fill)' : 'hover:bg-muted/60'
      }`}
    >
      <Button
        variant="plain"
        size="none"
        type="button"
        aria-label={`Drag ${def?.label ?? instance.elementId}`}
        className="cursor-grab text-muted-foreground active:cursor-grabbing"
        {...attributes}
        {...listeners}
      >
        <GripVertical className="size-3.5" />
      </Button>
      <Button
        variant="plain"
        size="none"
        type="button"
        aria-pressed={selected}
        className={`flex min-w-0 flex-1 items-center gap-2 py-0.5 text-start text-xs ${
          selected ? 'font-medium text-foreground' : 'text-muted-foreground hover:text-foreground'
        }`}
        onClick={() => setSelected(instance.instanceId)}
      >
        <span className="min-w-0 flex-1 truncate">{def?.label ?? instance.elementId}</span>
        <span className="truncate text-mini">{instance.elementId}</span>
      </Button>
    </div>
  );
}

function RegionList() {
  const config = useShellLayoutConfig();
  const selectedId = useSelectedShellInstance();
  const setSelected = setSelectedShellInstance;
  const hidden = config.hiddenRegions ?? [];
  const toggle = (region: ShellRegionId, show: boolean) => {
    applyShellLayout(withShellRegionVisible(config, region, show));
  };
  return (
    <div className="grid gap-2">
      <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
        Regions & elements
      </p>
      {resolveShellBars(config).map(({ id, label, placement }) => (
        <div key={id} className="rounded-lg border border-border">
          <div className="flex items-center gap-2 px-2.5 py-2">
            <Button
              variant="plain"
              size="none"
              type="button"
              aria-pressed={selectedId === `bar:${id}`}
              className="flex-1 text-start text-xs font-medium"
              onClick={() => setSelected(`bar:${id}`)}
            >
              {label}
              <span className="ms-1.5 font-normal text-muted-foreground">{placement}</span>
            </Button>
            {id !== 'sidebar' ? (
              <>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-6 shrink-0"
                  aria-label={`Move ${label} earlier`}
                  onClick={() => applyShellLayout(withShellBarOrder(config, id, -1))}
                >
                  <ChevronUp className="size-3.5" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-6 shrink-0"
                  aria-label={`Move ${label} later`}
                  onClick={() => applyShellLayout(withShellBarOrder(config, id, 1))}
                >
                  <ChevronDown className="size-3.5" />
                </Button>
              </>
            ) : null}
            {!isBuiltinShellBar(id) || id === 'activitybar' ? (
              <Select
                value={placement}
                onValueChange={(value) =>
                  value &&
                  applyShellLayout(withShellBarPlacement(config, id, value as ShellBarPlacement))
                }
              >
                <SelectTrigger className="h-7 w-24 text-xs" aria-label={`Placement of ${label}`}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="top">Top</SelectItem>
                  <SelectItem value="bottom">Bottom</SelectItem>
                  <SelectItem value="left">Left</SelectItem>
                  <SelectItem value="right">Right</SelectItem>
                  {id === 'activitybar' ? <SelectItem value="side">Side</SelectItem> : null}
                </SelectContent>
              </Select>
            ) : null}
            {!isBuiltinShellBar(id) ? (
              <Button
                variant="ghost"
                size="icon"
                className="size-6 shrink-0"
                aria-label={`Remove ${label}`}
                onClick={() => applyShellLayout(removeShellBar(config, id))}
              >
                <Trash2 className="size-3.5" />
              </Button>
            ) : null}
            {hidden.includes(id) ? (
              <span className="rounded bg-muted px-1.5 py-0.5 text-mini text-muted-foreground">
                hidden
              </span>
            ) : null}
            <label className="flex items-center gap-1.5 text-caption text-muted-foreground">
              <Checkbox
                className="size-3.5 accent-primary"
                checked={!hidden.includes(id)}
                onCheckedChange={(event) => toggle(id, event)}
                aria-label={`Show ${label}`}
              />
              Show
            </label>
          </div>
          {!isBuiltinShellBar(id) ? (
            <div className="border-t border-border px-2.5 py-1.5">
              <Input
                className="h-7 text-xs"
                aria-label={`Rename ${label}`}
                defaultValue={label}
                key={label}
                onBlur={(event) =>
                  applyShellLayout(withShellBarLabel(config, id, event.target.value))
                }
                onKeyDown={(event) => {
                  if (event.key === 'Enter') event.currentTarget.blur();
                }}
              />
            </div>
          ) : null}
          <div className="grid border-t border-border py-1">
            <SortableContext
              items={(config.regions[id] ?? []).map((instance) => `row:${instance.instanceId}`)}
              strategy={verticalListSortingStrategy}
            >
              {(config.regions[id] ?? []).map((instance) => (
                <RegionElementRow key={instance.instanceId} instance={instance} region={id} />
              ))}
            </SortableContext>
            {(config.regions[id] ?? []).length === 0 ? (
              <p className="px-2.5 py-1 text-caption text-muted-foreground italic">
                No elements — add one below.
              </p>
            ) : null}
          </div>
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-1">
        <span className="text-xs text-muted-foreground">Add bar:</span>
        {(['top', 'bottom', 'left', 'right'] as const).map((placement) => (
          <Button
            key={placement}
            variant="outline"
            size="sm"
            className="h-7 text-xs"
            onClick={() => applyShellLayout(addShellBar(config, placement))}
          >
            <Plus className="size-3.5" /> {placement}
          </Button>
        ))}
      </div>
      <Button
        variant="default"
        size="sm"
        type="button"
        aria-pressed={selectedId === TAB_BAR_SELECTION_ID}
        className={`rounded-lg border px-2.5 py-2 text-start text-xs font-medium ${
          selectedId === TAB_BAR_SELECTION_ID
            ? 'border-primary bg-primary/10'
            : 'border-border hover:bg-muted/60'
        }`}
        onClick={() => setSelected(TAB_BAR_SELECTION_ID)}
      >
        Tab bar
        <span className="ms-1.5 font-normal text-muted-foreground">
          tab settings + theme variables
        </span>
      </Button>
    </div>
  );
}

/**
 * Geometry probe (STYLING-ENGINE §X): live spacing measurements over
 * the rendered shell, drawn by GeometryProbeOverlay; this section is
 * the toggle + verdict list. Off by default, nothing persists.
 */
function GeometryProbeSection() {
  const [enabled, setEnabled] = useState(false);
  const [reading, setReading] = useState<GeometryProbeReading | null>(null);
  const dockOffset = useSetting<number>('general.pinnedDockOffset');
  const summary = reading ? summariseMeasurements(reading.measurements) : null;
  return (
    <div className="grid gap-1.5 border-t border-border pt-2">
      <label className="flex items-center gap-2 text-xs font-medium">
        <Checkbox
          checked={enabled}
          onCheckedChange={(event) => {
            setEnabled(event);
            if (!event) setReading(null);
          }}
        />
        Geometry probe
      </label>
      {enabled ? (
        <GeometryProbeOverlay
          dockOffset={typeof dockOffset === 'number' ? dockOffset : 4}
          onReading={setReading}
        />
      ) : null}
      {enabled && reading && summary ? (
        <>
          <p className="text-caption text-muted-foreground">
            Spacing {formatProbeValue(reading.spacing)} · main gap{' '}
            {formatProbeValue(reading.mainGap)} · min target{' '}
            {formatProbeValue(reading.minTargetSize)} · {summary.counts.pass} pass ·{' '}
            {summary.counts.info} flex · {summary.counts.warn} warn · {summary.counts.fail} fail
          </p>
          {summary.problems.length === 0 ? (
            <p className="text-caption text-(--success)">Every measured junction matches.</p>
          ) : (
            <ul className="grid gap-0.5">
              {summary.problems.slice(0, 12).map((problem) => (
                <li
                  key={problem.id}
                  className={`text-caption ${problem.status === 'fail' ? 'text-destructive' : 'text-(--warning)'}`}
                >
                  {problem.label}: {formatProbeValue(problem.value)} (expected{' '}
                  {formatProbeValue(problem.expected)})
                </li>
              ))}
            </ul>
          )}
        </>
      ) : null}
    </div>
  );
}

const EDIT_TABS = [
  { id: 'layout', label: 'Layout' },
  { id: 'tab-bar', label: 'Tab bar' },
  { id: 'settings', label: 'Preferences' },
  { id: 'theme', label: 'Theme' },
] as const;
type EditTabId = (typeof EDIT_TABS)[number]['id'];

function Palette() {
  const [query, setQuery] = useState('');
  const elements = SHELL_ELEMENTS.filter((def) =>
    matchesSearch(query, [def.label, def.id, def.description]),
  );
  return (
    <div className="grid gap-1.5">
      <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
        Add element
      </p>
      <Input
        className="h-8 text-xs"
        value={query}
        placeholder={`Search ${SHELL_ELEMENTS.length} elements…`}
        aria-label="Search elements"
        onChange={(event) => setQuery(event.target.value)}
      />
      <SortableContext items={elements.map((def) => `palette:${def.id}`)}>
        {elements.map((def) => (
          <PaletteItem key={def.id} elementId={def.id} />
        ))}
      </SortableContext>
      {elements.length === 0 ? (
        <p className="text-xs text-muted-foreground">No elements match “{query}”.</p>
      ) : null}
      <p className="text-caption text-muted-foreground">
        Click + to add, or drag into the titlebar, sidebar or status bar. Everything saves
        automatically to this browser and your account.
      </p>
    </div>
  );
}

export function ShellEditPanel() {
  const setEditMode = setShellEditMode;
  const selectedId = useSelectedShellInstance();
  const [tab, setTab] = useState<EditTabId>('layout');
  // Selecting the tab bar (clicking it, or its region-list row) opens
  // its inspector tab.
  const activeTab: EditTabId = selectedId === TAB_BAR_SELECTION_ID ? 'tab-bar' : tab;
  // Tools live in the global toolbar (PanelToolbar fallback when it is
  // not placed); no in-panel header row.
  useToolbarContributions('layout', {
    actions: [
      {
        id: 'layout-reset',
        label: 'Reset layout',
        icon: RotateCcw,
        onSelect: () => {
          updateSettingsValues({ 'general.shellLayout': null });
          setSelectedShellInstance(null);
        },
      },
      {
        id: 'layout-done',
        label: 'Done editing layout',
        icon: Check,
        onSelect: () => setEditMode(false),
      },
      {
        id: 'layout-exit',
        label: 'Exit edit mode',
        icon: X,
        onSelect: () => setEditMode(false),
      },
    ],
  });
  return (
    <section
      aria-label="Edit shell layout"
      data-shell-edit-panel=""
      className="flex h-full min-h-0 flex-col overflow-hidden bg-popover text-popover-foreground"
    >
      <div
        role="tablist"
        aria-label="Layout editor sections"
        onKeyDown={(event) => handleRovingKeyDown(event, '[role="tab"]')}
        className="flex gap-1 border-b border-border px-3 py-2"
      >
        {EDIT_TABS.map((entry) => (
          <Button
            variant="ghost"
            size="sm"
            key={entry.id}
            type="button"
            role="tab"
            aria-selected={activeTab === entry.id}
            tabIndex={activeTab === entry.id ? 0 : -1}
            className={`rounded-(--segmented-trigger-radius) px-2.5 py-1 text-xs font-medium ${
              activeTab === entry.id
                ? ''
                : 'text-muted-foreground hover:bg-muted hover:text-foreground'
            }`}
            onClick={() => {
              setTab(entry.id);
              if (entry.id !== 'tab-bar' && selectedId === TAB_BAR_SELECTION_ID) {
                setSelectedShellInstance(null);
              }
            }}
          >
            {entry.label}
          </Button>
        ))}
      </div>
      <div className="grid min-h-0 content-start gap-4 overflow-y-auto p-3">
        {activeTab === 'layout' ? (
          <>
            <Inspector />
            <RegionList />
            <Palette />
            <DeclarativeLayoutEditor />
            <GeometryProbeSection />
          </>
        ) : activeTab === 'tab-bar' ? (
          <TabBarInspector />
        ) : activeTab === 'settings' ? (
          <AllSettingsForm />
        ) : (
          <ThemeVariablesForm />
        )}
      </div>
    </section>
  );
}
