import { ColorPicker } from '@dockflow/lib/components/ColorPicker';
import { Tip } from '@dockflow/lib/components/Tip';
import { Button } from '@dockflow/lib/components/ui/button';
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
import type {
  ArrowKind,
  Direction,
  EdgeLine,
  EdgeRouting,
} from '@dockflow/plugin-diagram/functions/diagram-model';
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignStartHorizontal,
  AlignStartVertical,
  Columns3,
  CopyPlus,
  Grid3x3,
  Group,
  Magnet,
  Map as MapIcon,
  Rows3,
  Trash2,
  Ungroup,
  WandSparkles,
} from 'lucide-react';
import type { AlignMode, DEdge, DNode, EdgeData, NodeData, VisualPrefs } from './diagram-types';
import { SHAPE_OPTIONS } from './Palette';

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1.5">
      <Label className="text-xs text-muted-foreground">{label}</Label>
      {children}
    </div>
  );
}

function OptionSelect<T extends string>({
  value,
  options,
  onChange,
  ariaLabel,
}: {
  value: T;
  options: Array<{ value: T; label: string }>;
  onChange: (value: T) => void;
  ariaLabel: string;
}) {
  return (
    <Select
      value={value}
      onValueChange={(next) => {
        if (next) onChange(next as T);
      }}
    >
      <SelectTrigger className="w-full" aria-label={ariaLabel}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function Inspector({
  nodeCount,
  edgeCount,
  prefs,
  onPrefsChange,
  direction,
  onDirectionChange,
  onAutoLayout,
  singleNode,
  singleEdge,
  selectedCount,
  onNodeData,
  onEdgeData,
  onAlign,
  onGroup,
  onUngroup,
  onDuplicate,
  onDelete,
}: {
  nodeCount: number;
  edgeCount: number;
  prefs: VisualPrefs;
  onPrefsChange: (prefs: VisualPrefs) => void;
  direction: Direction;
  onDirectionChange: (direction: Direction) => void;
  onAutoLayout: () => void;
  singleNode: DNode | null;
  singleEdge: DEdge | null;
  selectedCount: number;
  onNodeData: (id: string, patch: Partial<NodeData>, coalesceKey?: string) => void;
  onEdgeData: (id: string, patch: Partial<EdgeData>, coalesceKey?: string) => void;
  onAlign: (mode: AlignMode) => void;
  onGroup: () => void;
  onUngroup: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
}) {
  return (
    <div className="flex w-60 shrink-0 flex-col gap-3 overflow-y-auto border-s border-border bg-muted/20 p-3">
      {singleNode ? (
        <>
          <p className="text-sm font-medium">
            {singleNode.data.shape === 'group' ? 'Group' : 'Node'}
          </p>
          <Field label="Label">
            <Input
              value={singleNode.data.label}
              aria-label="Node label"
              onChange={(event) =>
                onNodeData(singleNode.id, { label: event.target.value }, `label-${singleNode.id}`)
              }
            />
          </Field>
          <Field label="Shape">
            <OptionSelect
              ariaLabel="Shape"
              value={singleNode.data.shape}
              options={SHAPE_OPTIONS}
              onChange={(shape) => onNodeData(singleNode.id, { shape })}
            />
          </Field>
          <Field label="Fill">
            <ColorPicker
              label="Fill"
              value={singleNode.data.fill ?? '#00000000'}
              onChange={(fill) => onNodeData(singleNode.id, { fill }, `fill-${singleNode.id}`)}
            />
          </Field>
          <Field label="Stroke">
            <ColorPicker
              label="Stroke"
              value={singleNode.data.stroke ?? '#00000000'}
              onChange={(stroke) =>
                onNodeData(singleNode.id, { stroke }, `stroke-${singleNode.id}`)
              }
            />
          </Field>
          <Field label="Text colour">
            <ColorPicker
              label="Text colour"
              value={singleNode.data.textColor ?? '#00000000'}
              onChange={(textColor) =>
                onNodeData(singleNode.id, { textColor }, `text-${singleNode.id}`)
              }
            />
          </Field>
          <Field label={`Text size · ${singleNode.data.fontSize ?? 13}px`}>
            <Slider
              aria-label="Text size"
              value={[singleNode.data.fontSize ?? 13]}
              min={10}
              max={28}
              step={1}
              onValueChange={(value) => {
                const next = Array.isArray(value) ? value[0] : value;
                if (typeof next === 'number') {
                  onNodeData(singleNode.id, { fontSize: next }, `font-${singleNode.id}`);
                }
              }}
            />
          </Field>
          {(singleNode.data.fill || singleNode.data.stroke || singleNode.data.textColor) && (
            <Button
              variant="ghost"
              size="sm"
              className="justify-start text-start"
              onClick={() =>
                onNodeData(singleNode.id, {
                  fill: undefined,
                  stroke: undefined,
                  textColor: undefined,
                })
              }
            >
              Clear colours
            </Button>
          )}
          {singleNode.data.shape === 'group' && (
            <Button
              variant="outline"
              size="sm"
              className="justify-start text-start"
              onClick={onUngroup}
            >
              <Ungroup className="size-4" /> Ungroup
            </Button>
          )}
        </>
      ) : singleEdge ? (
        <>
          <p className="text-sm font-medium">Edge</p>
          <Field label="Label">
            <Input
              value={singleEdge.data?.label ?? ''}
              aria-label="Edge label"
              placeholder="No label"
              onChange={(event) =>
                onEdgeData(
                  singleEdge.id,
                  { label: event.target.value || undefined },
                  `edge-label-${singleEdge.id}`,
                )
              }
            />
          </Field>
          <Field label="Arrows">
            <OptionSelect<ArrowKind>
              ariaLabel="Arrows"
              value={singleEdge.data?.arrow ?? 'arrow'}
              options={[
                { value: 'none', label: 'None' },
                { value: 'arrow', label: 'Arrow at end' },
                { value: 'both', label: 'Arrows both ends' },
                { value: 'circle', label: 'Circle at end' },
                { value: 'cross', label: 'Cross at end' },
              ]}
              onChange={(arrow) => onEdgeData(singleEdge.id, { arrow })}
            />
          </Field>
          <Field label="Line style">
            <OptionSelect<EdgeLine>
              ariaLabel="Line style"
              value={singleEdge.data?.line ?? 'solid'}
              options={[
                { value: 'solid', label: 'Solid' },
                { value: 'dashed', label: 'Dashed' },
                { value: 'dotted', label: 'Dotted' },
              ]}
              onChange={(line) => onEdgeData(singleEdge.id, { line })}
            />
          </Field>
          <Field label="Routing">
            <OptionSelect<EdgeRouting>
              ariaLabel="Routing"
              value={singleEdge.data?.routing ?? 'bezier'}
              options={[
                { value: 'bezier', label: 'Curved' },
                { value: 'straight', label: 'Straight' },
                { value: 'step', label: 'Step' },
                { value: 'smoothstep', label: 'Smooth step' },
              ]}
              onChange={(routing) => onEdgeData(singleEdge.id, { routing })}
            />
          </Field>
          <Field label="Stroke">
            <ColorPicker
              label="Edge stroke"
              value={singleEdge.data?.stroke ?? '#00000000'}
              onChange={(stroke) =>
                onEdgeData(singleEdge.id, { stroke }, `edge-stroke-${singleEdge.id}`)
              }
            />
          </Field>
          <Field label={`Width · ${singleEdge.data?.strokeWidth ?? 1.5}px`}>
            <Slider
              aria-label="Edge width"
              value={[singleEdge.data?.strokeWidth ?? 1.5]}
              min={1}
              max={5}
              step={0.5}
              onValueChange={(value) => {
                const next = Array.isArray(value) ? value[0] : value;
                if (typeof next === 'number') {
                  onEdgeData(singleEdge.id, { strokeWidth: next }, `edge-width-${singleEdge.id}`);
                }
              }}
            />
          </Field>
        </>
      ) : selectedCount > 1 ? (
        <>
          <p className="text-sm font-medium">{selectedCount} nodes selected</p>
          <Field label="Align">
            <div className="grid grid-cols-3 gap-1">
              {(
                [
                  ['left', AlignStartVertical, 'Align left'],
                  ['centerX', AlignCenterVertical, 'Align centre horizontally'],
                  ['right', AlignEndVertical, 'Align right'],
                  ['top', AlignStartHorizontal, 'Align top'],
                  ['centerY', AlignCenterHorizontal, 'Align centre vertically'],
                  ['bottom', AlignEndHorizontal, 'Align bottom'],
                ] as const
              ).map(([mode, Icon, label]) => (
                <Tip key={mode} content={label}>
                  <Button
                    variant="outline"
                    size="icon-sm"
                    aria-label={label}
                    onClick={() => onAlign(mode)}
                  >
                    <Icon className="size-4" />
                  </Button>
                </Tip>
              ))}
            </div>
          </Field>
          <Field label="Distribute">
            <div className="flex gap-1">
              <Tip content="Distribute horizontally">
                <Button
                  variant="outline"
                  size="icon-sm"
                  aria-label="Distribute horizontally"
                  disabled={selectedCount < 3}
                  onClick={() => onAlign('distributeX')}
                >
                  <Columns3 className="size-4" />
                </Button>
              </Tip>
              <Tip content="Distribute vertically">
                <Button
                  variant="outline"
                  size="icon-sm"
                  aria-label="Distribute vertically"
                  disabled={selectedCount < 3}
                  onClick={() => onAlign('distributeY')}
                >
                  <Rows3 className="size-4" />
                </Button>
              </Tip>
            </div>
          </Field>
          <Button
            variant="outline"
            size="sm"
            className="justify-start text-start"
            onClick={onGroup}
          >
            <Group className="size-4" /> Group selection
          </Button>
        </>
      ) : (
        <>
          {/* Nothing selected: diagram properties, not an empty panel. */}
          <p className="text-sm font-medium">Diagram</p>
          <p className="text-xs text-muted-foreground">
            {nodeCount} {nodeCount === 1 ? 'node' : 'nodes'} · {edgeCount}{' '}
            {edgeCount === 1 ? 'edge' : 'edges'}
            {nodeCount === 0 ? ' — add a shape from the palette to start.' : ''}
          </p>
          <Field label="Flow direction (Mermaid)">
            <OptionSelect<Direction>
              ariaLabel="Flow direction"
              value={direction}
              options={[
                { value: 'TD', label: 'Top to bottom' },
                { value: 'LR', label: 'Left to right' },
                { value: 'RL', label: 'Right to left' },
                { value: 'BT', label: 'Bottom to top' },
              ]}
              onChange={onDirectionChange}
            />
          </Field>
          <Button
            variant="outline"
            size="sm"
            className="justify-start text-start"
            disabled={nodeCount === 0}
            onClick={onAutoLayout}
          >
            <WandSparkles className="size-4" /> Auto-layout
          </Button>
          <Field label="Canvas">
            <div className="flex flex-col gap-1">
              {(
                [
                  ['grid', 'Grid', Grid3x3],
                  ['snap', 'Snap to grid', Magnet],
                  ['minimap', 'Minimap', MapIcon],
                ] as const
              ).map(([key, label, Icon]) => (
                <Button
                  key={key}
                  variant={prefs[key] ? 'secondary' : 'ghost'}
                  size="sm"
                  aria-pressed={prefs[key]}
                  className="justify-start"
                  onClick={() => onPrefsChange({ ...prefs, [key]: !prefs[key] })}
                >
                  <Icon className="size-4" /> {label}
                  <span className="ms-auto text-xs text-muted-foreground">
                    {prefs[key] ? 'On' : 'Off'}
                  </span>
                </Button>
              ))}
            </div>
          </Field>
          <p className="text-xs leading-prose text-muted-foreground">
            Click or drag shapes from the palette. Drag between the dots on a shape to connect, drag
            an edge end to reconnect, double-click a shape or edge to rename. Shift-click or drag
            with Shift for multi-select; ⌘D duplicates, ⌘C/⌘V copy and paste.
          </p>
        </>
      )}
      {(singleNode || singleEdge || selectedCount > 1) && (
        <div className="mt-auto flex gap-1 pt-2">
          {selectedCount > 0 && (
            <Button variant="outline" size="sm" className="flex-1" onClick={onDuplicate}>
              <CopyPlus className="size-4" /> Duplicate
            </Button>
          )}
          <Button variant="destructive" size="sm" className="flex-1" onClick={onDelete}>
            <Trash2 className="size-4" /> Delete
          </Button>
        </div>
      )}
    </div>
  );
}
