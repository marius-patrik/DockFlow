import { useId, useState } from 'react';
import { BrushAssetShelf } from '@/components/blender/BrushAssetShelf';
import { BrushTextureControls } from '@/components/blender/BrushTextureControls';
import { FalloffCurveEditor } from '@/components/blender/FalloffCurveEditor';
import { ColorPicker } from '@/components/ColorPicker';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { BrushAsset } from '@/lib/blender/brush-assets';
import {
  DEFAULT_PALETTE,
  PAINT_BLEND_MODES,
  PAINT_TOOLS,
  type PaintBrush,
  type PaintOperator,
  paintStatistics,
  type VertexGroupOperator,
} from '@/lib/blender/paint';
import type { BlenderMesh, Vec3 } from '@/lib/blender/scene-types';

/** Paint properties (slice 17): vertex paint + weight paint share
 * one brush (tool/blend/falloff/symmetry); weight mode adds the
 * vertex-group list with lock/duplicate/remove and auto-normalize.
 * Strokes are captured in the viewport and executed server-side
 * through the same procedures agents use over MCP. */
interface Props {
  mesh: BlenderMesh;
  brush: PaintBrush;
  onBrush: (brush: PaintBrush) => void;
  onOperator: (operator: PaintOperator) => void;
  onGroupOperator: (
    operator: VertexGroupOperator,
    name?: string | undefined,
    newName?: string | undefined,
  ) => void;
  assets: BrushAsset[];
  onApplyAsset: (asset: BrushAsset) => void;
  onSaveAsset: (name: string) => void;
  onDeleteAsset: (assetId: string) => void;
}

const selectClass = 'h-9 w-full rounded-md border border-input bg-background px-2 text-sm';

const toHex = (color: Vec3) =>
  `#${color
    .map((c) =>
      Math.round(c * 255)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
const fromHex = (hex: string): Vec3 =>
  [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255) as Vec3;

function NumberField(props: { label: string; value: number; onChange: (value: number) => void }) {
  const id = useId();
  return (
    <label htmlFor={id} className="block text-xs text-muted-foreground">
      {props.label}
      <Input
        id={id}
        type="number"
        step="0.05"
        value={Number(props.value.toFixed(4))}
        onChange={(e) => props.onChange(Number(e.target.value) || 0)}
      />
    </label>
  );
}

const label = (value: string) =>
  value.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase());

export function PaintProperties({
  mesh,
  brush,
  onBrush,
  onOperator,
  onGroupOperator,
  assets,
  onApplyAsset,
  onSaveAsset,
  onDeleteAsset,
}: Props) {
  const [newGroup, setNewGroup] = useState('');
  const toolId = useId();
  const blendId = useId();
  const falloffId = useId();
  const statistics = paintStatistics(mesh);
  const palettes = mesh.paint?.palettes?.length ? mesh.paint.palettes : [DEFAULT_PALETTE];
  const set = (patch: Partial<PaintBrush>) => onBrush({ ...brush, ...patch });
  const weightMode = brush.mode === 'weight';

  return (
    <div className="space-y-2">
      <p className="text-xs font-medium text-muted-foreground">
        {weightMode ? 'Weight Paint' : 'Vertex Paint'} · {statistics.paintedVertices} painted ·{' '}
        {statistics.groupCount} groups
        {statistics.activeGroup ? ` · active ${statistics.activeGroup}` : ''}
      </p>
      <div className="grid grid-cols-2 gap-2">
        <label htmlFor={toolId} className="block text-xs text-muted-foreground">
          Tool
          <select
            id={toolId}
            className={selectClass}
            value={brush.tool}
            onChange={(e) => set({ tool: e.target.value as PaintBrush['tool'] })}
          >
            {PAINT_TOOLS.map((tool) => (
              <option key={tool} value={tool}>
                {label(tool)}
              </option>
            ))}
          </select>
        </label>
        <label htmlFor={blendId} className="block text-xs text-muted-foreground">
          Blend
          <select
            id={blendId}
            className={selectClass}
            value={brush.blend}
            onChange={(e) => set({ blend: e.target.value as PaintBrush['blend'] })}
          >
            {PAINT_BLEND_MODES.map((mode) => (
              <option key={mode} value={mode}>
                {label(mode)}
              </option>
            ))}
          </select>
        </label>
        <NumberField label="Radius" value={brush.radius} onChange={(radius) => set({ radius })} />
        <NumberField
          label="Strength"
          value={brush.strength}
          onChange={(strength) => set({ strength })}
        />
        <label htmlFor={falloffId} className="block text-xs text-muted-foreground">
          Falloff
          <select
            id={falloffId}
            className={selectClass}
            value={brush.falloff}
            onChange={(e) => set({ falloff: e.target.value as PaintBrush['falloff'] })}
          >
            {['smooth', 'sharp', 'root', 'linear', 'constant', 'custom'].map((falloff) => (
              <option key={falloff} value={falloff}>
                {label(falloff)}
              </option>
            ))}
          </select>
        </label>
        <NumberField
          label="Spacing"
          value={brush.spacing}
          onChange={(spacing) => set({ spacing })}
        />
      </div>
      <FalloffCurveEditor
        label="Falloff curve"
        curve={brush.falloffCurve ?? [1, 0.92, 0.71, 0.38, 0.12, 0]}
        onChange={(falloffCurve) => set({ falloff: 'custom', falloffCurve })}
      />
      <BrushTextureControls texture={brush.texture} onChange={(texture) => set({ texture })} />
      <BrushAssetShelf
        assets={assets}
        mode={brush.mode}
        onApply={onApplyAsset}
        onSave={onSaveAsset}
        onDelete={onDeleteAsset}
      />
      <div className="flex gap-1">
        {(['X', 'Y', 'Z'] as const).map((axis, index) => (
          <Button
            key={axis}
            type="button"
            size="sm"
            variant={brush.symmetry[index] ? 'default' : 'outline'}
            onClick={() => {
              const symmetry = [...brush.symmetry] as [boolean, boolean, boolean];
              symmetry[index] = !symmetry[index];
              set({ symmetry });
            }}
          >
            Mirror {axis}
          </Button>
        ))}
      </div>

      {!weightMode && (
        <>
          <ColorPicker
            label="Colour"
            value={toHex(brush.color)}
            onChange={(hex) => {
              if (/^#[0-9a-fA-F]{6}$/.test(hex)) set({ color: fromHex(hex) });
            }}
          />
          {brush.tool === 'gradient' && (
            <ColorPicker
              label="Gradient end"
              value={toHex(brush.color2)}
              onChange={(hex) => {
                if (/^#[0-9a-fA-F]{6}$/.test(hex)) set({ color2: fromHex(hex) });
              }}
            />
          )}
          {palettes.map((palette) => (
            <div key={palette.name}>
              <p className="text-xs text-muted-foreground">{palette.name} palette</p>
              <div className="flex flex-wrap gap-1">
                {palette.colors.map((color) => (
                  <button
                    key={toHex(color)}
                    type="button"
                    aria-label={`Paint ${toHex(color)}`}
                    className="size-6 rounded border border-border"
                    style={{ backgroundColor: toHex(color) }}
                    onClick={() => set({ color })}
                  />
                ))}
              </div>
            </div>
          ))}
          <div className="flex flex-wrap gap-1">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => onOperator('dirtyVertexColors')}
            >
              Dirty colours
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => onOperator('smoothVertexColors')}
            >
              Smooth
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => onOperator('invertVertexColors')}
            >
              Invert
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => onOperator('clearVertexColors')}
            >
              Clear
            </Button>
          </div>
        </>
      )}

      {weightMode && (
        <>
          <div className="grid grid-cols-2 gap-2">
            <NumberField
              label="Weight"
              value={brush.weight}
              onChange={(weight) => set({ weight })}
            />
            {brush.tool === 'gradient' && (
              <NumberField
                label="Gradient end weight"
                value={brush.weight2}
                onChange={(weight2) => set({ weight2 })}
              />
            )}
          </div>
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            <input
              type="checkbox"
              checked={brush.autoNormalize}
              onChange={(e) => set({ autoNormalize: e.target.checked })}
            />
            Auto-normalize
          </label>
          <p className="text-xs font-medium text-muted-foreground">Vertex groups</p>
          {statistics.groups.map((group) => (
            <div key={group.name} className="flex items-center gap-1">
              <button
                type="button"
                className={
                  group.name === brush.group
                    ? 'min-w-0 flex-1 truncate rounded-md bg-accent px-2 py-1 text-left text-sm'
                    : 'min-w-0 flex-1 truncate rounded-md px-2 py-1 text-left text-sm hover:bg-accent/50'
                }
                onClick={() => {
                  set({ group: group.name });
                  onGroupOperator('setActive', group.name);
                }}
              >
                {group.name}
                {group.locked ? ' (locked)' : ''} · max {group.maxWeight.toFixed(2)}
              </button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => onGroupOperator(group.locked ? 'unlock' : 'lock', group.name)}
              >
                {group.locked ? 'Unlock' : 'Lock'}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => onGroupOperator('duplicate', group.name)}
              >
                Duplicate
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => onGroupOperator('remove', group.name)}
              >
                Remove
              </Button>
            </div>
          ))}
          <div className="flex gap-1">
            <Input
              value={newGroup}
              onChange={(e) => setNewGroup(e.target.value)}
              placeholder="New group name"
              aria-label="New group name"
            />
            <Button
              type="button"
              size="sm"
              onClick={() => {
                onGroupOperator('add', newGroup || undefined);
                setNewGroup('');
              }}
            >
              Add
            </Button>
          </div>
          <div className="flex flex-wrap gap-1">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => onOperator('normalizeAllWeights')}
            >
              Normalize all
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => onOperator('normalizeGroupWeights')}
            >
              Normalize group
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => onOperator('invertWeights')}
            >
              Invert
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => onOperator('smoothWeights')}
            >
              Smooth
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => onOperator('mirrorWeights')}
            >
              Mirror weights
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => onOperator('cleanWeights')}
            >
              Clean
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => onOperator('limitTotalWeights')}
            >
              Limit total
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => onOperator('assignWeight')}
            >
              Assign
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => onOperator('removeWeight')}
            >
              Remove weight
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
