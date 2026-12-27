import { useId, useState } from 'react';
import { BrushAssetShelf } from '@/components/blender/BrushAssetShelf';
import { BrushTextureControls } from '@/components/blender/BrushTextureControls';
import { FalloffCurveEditor } from '@/components/blender/FalloffCurveEditor';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { BrushAsset } from '@/lib/blender/brush-assets';
import type { BlenderMesh, Vec3 } from '@/lib/blender/scene-types';
import {
  SCULPT_BRUSHES,
  SCULPT_FILTERS,
  SCULPT_STROKE_METHODS,
  type SculptBrush,
  type SculptFaceSetOperator,
  type SculptFilterType,
  type SculptMaskOperator,
  sculptStatistics,
} from '@/lib/blender/sculpt';
import type {
  SculptHideOperator,
  SculptMaskByOperator,
  SculptTrimMode,
} from '@/lib/blender/sculpt-advanced';
import { multiresStatistics, type SculptMultiresOperator } from '@/lib/blender/sculpt-multires';

/** Sculpt properties (slice 14): brush picker + radius/strength/
 * falloff/spacing/plane/autosmooth, symmetry, mask + face-set
 * operators, whole-mesh filters, voxel remesh + dyntopo. Strokes
 * are captured in the viewport and executed server-side through
 * the same procedures agents use over MCP. */
interface Props {
  mesh: BlenderMesh;
  brush: SculptBrush;
  onBrush: (brush: SculptBrush) => void;
  onMaskOperator: (operator: SculptMaskOperator) => void;
  onFaceSetOperator: (operator: SculptFaceSetOperator) => void;
  onFilter: (filter: SculptFilterType, strength: number, iterations: number) => void;
  onRemesh: (mode: 'voxel' | 'dyntopo', size: number) => void;
  onMultires: (operator: SculptMultiresOperator, level?: number) => void;
  onMaskBy: (operator: SculptMaskByOperator) => void;
  onHide: (operator: SculptHideOperator) => void;
  onTrim: (mode: SculptTrimMode) => void;
  assets: BrushAsset[];
  onApplyAsset: (asset: BrushAsset) => void;
  onSaveAsset: (name: string) => void;
  onDeleteAsset: (assetId: string) => void;
}

const selectClass = 'h-9 w-full rounded-md border border-input bg-background px-2 text-sm';

function NumberField(props: {
  label: string;
  value: number;
  step?: string | undefined;
  onChange: (value: number) => void;
}) {
  const id = useId();
  return (
    <label htmlFor={id} className="block text-xs text-muted-foreground">
      {props.label}
      <Input
        id={id}
        type="number"
        step={props.step ?? '0.05'}
        value={Number(props.value.toFixed(4))}
        onChange={(e) => props.onChange(Number(e.target.value) || 0)}
      />
    </label>
  );
}

const brushLabel = (type: string) =>
  type.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase());

export function SculptProperties({
  mesh,
  brush,
  onBrush,
  onMaskOperator,
  onFaceSetOperator,
  onFilter,
  onRemesh,
  onMultires,
  onMaskBy,
  onHide,
  onTrim,
  assets,
  onApplyAsset,
  onSaveAsset,
  onDeleteAsset,
}: Props) {
  const [filter, setFilter] = useState<SculptFilterType>('smooth');
  const [filterStrength, setFilterStrength] = useState(0.5);
  const [filterIterations, setFilterIterations] = useState(1);
  const [voxelSize, setVoxelSize] = useState(0.05);
  const [detailSize, setDetailSize] = useState(0.05);
  const brushId = useId();
  const falloffId = useId();
  const filterId = useId();
  const statistics = sculptStatistics(mesh);
  const multires = multiresStatistics(mesh);
  const set = (patch: Partial<SculptBrush>) => onBrush({ ...brush, ...patch });

  return (
    <div className="space-y-2">
      <p className="text-xs font-medium text-muted-foreground">
        Sculpt · {statistics.vertexCount} verts · {statistics.faceCount} faces · mask{' '}
        {Math.round(statistics.maskCoverage * 100)}% · {statistics.faceSetCount} face sets ·{' '}
        {statistics.paintedVertices} painted · {statistics.hiddenFaces} hidden
      </p>
      <label htmlFor={brushId} className="block text-xs text-muted-foreground">
        Brush
        <select
          id={brushId}
          className={selectClass}
          value={brush.type}
          onChange={(e) => set({ type: e.target.value as SculptBrush['type'] })}
        >
          {SCULPT_BRUSHES.map((type) => (
            <option key={type} value={type}>
              {brushLabel(type)}
            </option>
          ))}
        </select>
      </label>
      <div className="grid grid-cols-2 gap-2">
        <NumberField label="Radius" value={brush.radius} onChange={(radius) => set({ radius })} />
        <NumberField
          label="Strength"
          value={brush.strength}
          onChange={(strength) => set({ strength })}
        />
        <NumberField
          label="Spacing"
          value={brush.spacing}
          step="0.01"
          onChange={(spacing) => set({ spacing })}
        />
        <NumberField
          label="Plane offset"
          value={brush.planeOffset}
          onChange={(planeOffset) => set({ planeOffset })}
        />
        <NumberField
          label="Autosmooth"
          value={brush.autosmooth}
          step="0.05"
          onChange={(autosmooth) => set({ autosmooth })}
        />
        <NumberField
          label="Face set id"
          value={brush.faceSetId}
          step="1"
          onChange={(faceSetId) => set({ faceSetId: Math.round(faceSetId) })}
        />
        <NumberField
          label="Radial symmetry"
          value={brush.radialCount ?? 1}
          step="1"
          onChange={(radialCount) =>
            set({ radialCount: Math.max(1, Math.min(64, Math.round(radialCount))) })
          }
        />
        <NumberField
          label="Tile X spacing"
          value={brush.tileOffsets?.[0] ?? 0}
          onChange={(v) =>
            set({ tileOffsets: [v, brush.tileOffsets?.[1] ?? 0, brush.tileOffsets?.[2] ?? 0] })
          }
        />
        <NumberField
          label="Tile Z spacing"
          value={brush.tileOffsets?.[2] ?? 0}
          onChange={(v) =>
            set({ tileOffsets: [brush.tileOffsets?.[0] ?? 0, brush.tileOffsets?.[1] ?? 0, v] })
          }
        />
        <NumberField
          label="Pose segments"
          value={brush.poseSegments ?? 1}
          step="1"
          onChange={(poseSegments) =>
            set({ poseSegments: Math.max(1, Math.min(16, Math.round(poseSegments))) })
          }
        />
        <NumberField
          label="Cloth gravity"
          value={brush.clothGravity ?? 1}
          onChange={(clothGravity) => set({ clothGravity })}
        />
        <NumberField
          label="Cloth damping"
          value={brush.clothDamping ?? 0.5}
          step="0.05"
          onChange={(clothDamping) => set({ clothDamping })}
        />
        <NumberField
          label="Jitter"
          value={brush.jitter ?? 0}
          step="0.05"
          onChange={(jitter) => set({ jitter })}
        />
        <NumberField
          label="Lazy mouse"
          value={brush.lazyRadius ?? 0}
          step="0.05"
          onChange={(lazyRadius) => set({ lazyRadius })}
        />
        <NumberField
          label="Hardness"
          value={brush.hardness ?? 0}
          step="0.05"
          onChange={(hardness) => set({ hardness })}
        />
        <NumberField
          label="Detail size"
          value={brush.detailSize ?? 0.05}
          step="0.01"
          onChange={(detailSize) => set({ detailSize })}
        />
        <NumberField
          label="Normal radius"
          value={brush.normalRadius ?? 0}
          step="0.05"
          onChange={(normalRadius) => set({ normalRadius })}
        />
        <NumberField
          label="Stabilizer"
          value={brush.stabilizer ?? 0}
          step="0.05"
          onChange={(stabilizer) => set({ stabilizer })}
        />
      </div>
      <p className="text-xs text-muted-foreground">
        F sizes the brush, Shift+F sets strength — move the mouse, click to confirm, Esc to cancel.
      </p>
      <label className="block text-xs text-muted-foreground">
        Stroke method
        <select
          className={selectClass}
          value={brush.strokeMethod ?? 'space'}
          onChange={(e) => set({ strokeMethod: e.target.value as SculptBrush['strokeMethod'] })}
        >
          {SCULPT_STROKE_METHODS.map((method) => (
            <option key={method} value={method}>
              {brushLabel(method)}
            </option>
          ))}
        </select>
      </label>
      <label className="block text-xs text-muted-foreground">
        Pose mode
        <select
          className={selectClass}
          value={brush.poseMode ?? 'rotate'}
          onChange={(e) => set({ poseMode: e.target.value as SculptBrush['poseMode'] })}
        >
          {['rotate', 'scale', 'squash'].map((mode) => (
            <option key={mode} value={mode}>
              {brushLabel(mode)}
            </option>
          ))}
        </select>
      </label>
      <label htmlFor={falloffId} className="block text-xs text-muted-foreground">
        Falloff
        <select
          id={falloffId}
          className={selectClass}
          value={brush.falloff}
          onChange={(e) => set({ falloff: e.target.value as SculptBrush['falloff'] })}
        >
          {['smooth', 'sharp', 'root', 'linear', 'constant', 'custom'].map((falloff) => (
            <option key={falloff} value={falloff}>
              {brushLabel(falloff)}
            </option>
          ))}
        </select>
      </label>
      <FalloffCurveEditor
        label="Falloff curve"
        curve={brush.falloffCurve ?? [1, 0.92, 0.71, 0.38, 0.12, 0]}
        onChange={(falloffCurve) => set({ falloff: 'custom', falloffCurve })}
      />
      <FalloffCurveEditor
        label="Pressure curve"
        curve={brush.pressureCurve ?? [0, 0.25, 0.5, 0.75, 1]}
        onChange={(pressureCurve) => set({ pressureCurve })}
      />
      <BrushTextureControls texture={brush.texture} onChange={(texture) => set({ texture })} />
      <BrushAssetShelf
        assets={assets}
        mode="sculpt"
        onApply={onApplyAsset}
        onSave={onSaveAsset}
        onDelete={onDeleteAsset}
      />
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <label className="flex items-center gap-1">
          <input
            type="checkbox"
            checked={brush.invert}
            onChange={(e) => set({ invert: e.target.checked })}
          />
          Invert
        </label>
        {(['X', 'Y', 'Z'] as const).map((axis, i) => (
          <label key={axis} className="flex items-center gap-1">
            <input
              type="checkbox"
              checked={brush.symmetryLock?.[i] ?? false}
              onChange={(e) => {
                const symmetryLock = [...(brush.symmetryLock ?? [false, false, false])] as [
                  boolean,
                  boolean,
                  boolean,
                ];
                symmetryLock[i] = e.target.checked;
                set({ symmetryLock });
              }}
            />
            Lock {axis}
          </label>
        ))}
        {(['X', 'Y', 'Z'] as const).map((axis, i) => (
          <label key={axis} className="flex items-center gap-1">
            <input
              type="checkbox"
              checked={brush.symmetry[i]}
              onChange={(e) => {
                const symmetry = [...brush.symmetry] as [boolean, boolean, boolean];
                symmetry[i] = e.target.checked;
                set({ symmetry });
              }}
            />
            Mirror {axis}
          </label>
        ))}
        <label className="flex items-center gap-1">
          Paint
          <input
            type="color"
            value={`#${brush.color
              .map((c) =>
                Math.round(c * 255)
                  .toString(16)
                  .padStart(2, '0'),
              )
              .join('')}`}
            onChange={(e) => {
              const hex = e.target.value;
              const color = [1, 3, 5].map(
                (offset) => Number.parseInt(hex.slice(offset, offset + 2), 16) / 255,
              ) as Vec3;
              set({ color });
            }}
          />
        </label>
      </div>
      <p className="text-xs font-medium text-muted-foreground">Mask</p>
      <div className="flex flex-wrap gap-1">
        {(['invert', 'clear', 'blur', 'sharpen', 'expand', 'contract'] as const).map((operator) => (
          <Button
            key={operator}
            size="sm"
            variant="outline"
            onClick={() => onMaskOperator(operator)}
          >
            {brushLabel(operator)}
          </Button>
        ))}
      </div>
      <div className="flex flex-wrap gap-1">
        {(
          [
            ['byCavity', 'Mask cavity'],
            ['byNormal', 'Mask normal'],
            ['byFaceSet', 'Mask face set'],
            ['byColor', 'Mask colour'],
            ['sliceByMask', 'Slice by mask'],
            ['box', 'Mask box (top)'],
          ] as Array<[SculptMaskByOperator, string]>
        ).map(([operator, label]) => (
          <Button key={operator} size="sm" variant="outline" onClick={() => onMaskBy(operator)}>
            {label}
          </Button>
        ))}
      </div>
      <p className="text-xs font-medium text-muted-foreground">Hide / trim</p>
      <div className="flex flex-wrap gap-1">
        {(
          [
            ['hideFaceSet', 'Hide face set'],
            ['hideOtherFaceSets', 'Hide others'],
            ['invertHidden', 'Invert hidden'],
            ['showAll', 'Show all'],
          ] as Array<[SculptHideOperator, string]>
        ).map(([operator, label]) => (
          <Button key={operator} size="sm" variant="outline" onClick={() => onHide(operator)}>
            {label}
          </Button>
        ))}
        {(
          [
            ['box', 'Trim box'],
            ['plane', 'Trim plane'],
            ['projectLine', 'Project line'],
          ] as Array<[SculptTrimMode, string]>
        ).map(([mode, label]) => (
          <Button key={mode} size="sm" variant="outline" onClick={() => onTrim(mode)}>
            {label}
          </Button>
        ))}
      </div>
      <p className="text-xs font-medium text-muted-foreground">Face sets</p>
      <div className="flex flex-wrap gap-1">
        {(
          [
            ['byNormals', 'By normals'],
            ['bySharpEdges', 'By sharp edges'],
            ['boundarySmooth', 'Smooth boundary'],
            ['randomColors', 'Random'],
            ['expand', 'Expand'],
            ['shrink', 'Shrink'],
            ['clear', 'Clear'],
          ] as Array<[SculptFaceSetOperator, string]>
        ).map(([operator, label]) => (
          <Button
            key={operator}
            size="sm"
            variant="outline"
            onClick={() => onFaceSetOperator(operator)}
          >
            {label}
          </Button>
        ))}
      </div>
      <p className="text-xs font-medium text-muted-foreground">Filter</p>
      <label htmlFor={filterId} className="block text-xs text-muted-foreground">
        Type
        <select
          id={filterId}
          className={selectClass}
          value={filter}
          onChange={(e) => setFilter(e.target.value as SculptFilterType)}
        >
          {SCULPT_FILTERS.map((type) => (
            <option key={type} value={type}>
              {brushLabel(type)}
            </option>
          ))}
        </select>
      </label>
      <div className="grid grid-cols-2 gap-2">
        <NumberField label="Filter strength" value={filterStrength} onChange={setFilterStrength} />
        <NumberField
          label="Iterations"
          value={filterIterations}
          step="1"
          onChange={(v) => setFilterIterations(Math.max(1, Math.round(v)))}
        />
      </div>
      <Button
        size="sm"
        variant="outline"
        onClick={() => onFilter(filter, filterStrength, filterIterations)}
      >
        Apply filter
      </Button>
      <p className="text-xs font-medium text-muted-foreground">Remesh</p>
      <div className="grid grid-cols-2 gap-2">
        <NumberField label="Voxel size" value={voxelSize} step="0.01" onChange={setVoxelSize} />
        <NumberField
          label="Dyntopo detail"
          value={detailSize}
          step="0.01"
          onChange={setDetailSize}
        />
      </div>
      <div className="flex flex-wrap gap-1">
        <Button size="sm" variant="outline" onClick={() => onRemesh('voxel', voxelSize)}>
          Voxel remesh
        </Button>
        <Button size="sm" variant="outline" onClick={() => onRemesh('dyntopo', detailSize)}>
          Dyntopo flood
        </Button>
      </div>
      <p className="text-xs font-medium text-muted-foreground">Multiresolution</p>
      <p className="text-xs text-muted-foreground">
        {multires.hasMultires
          ? `Level ${multires.sculptLevel} of ${multires.levelCount - 1} · preview ${multires.previewLevel} · render ${multires.renderLevel} · ${multires.subdivisionType === 'simple' ? 'simple' : 'Catmull-Clark'} · ${multires.levels.map((l) => l.vertices).join(' → ')} verts`
          : 'No multires stack yet — subdivide to start one.'}
      </p>
      <div className="flex flex-wrap gap-1">
        <Button size="sm" variant="outline" onClick={() => onMultires('subdivide')}>
          Subdivide
        </Button>
        <Button size="sm" variant="outline" onClick={() => onMultires('subdivideSimple')}>
          Subdivide simple
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={!multires.hasMultires || multires.sculptLevel === 0}
          onClick={() => onMultires('setSculptLevel', multires.sculptLevel - 1)}
        >
          Level −
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={!multires.hasMultires || multires.sculptLevel >= multires.levelCount - 1}
          onClick={() => onMultires('setSculptLevel', multires.sculptLevel + 1)}
        >
          Level +
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={!multires.hasMultires}
          onClick={() => onMultires('setPreviewLevel', multires.sculptLevel)}
        >
          Preview = sculpt
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={!multires.hasMultires}
          onClick={() => onMultires('setRenderLevel', multires.sculptLevel)}
        >
          Render = sculpt
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={!multires.hasMultires}
          onClick={() => onMultires('reshape')}
        >
          Reshape
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={!multires.hasMultires || multires.sculptLevel === 0}
          onClick={() => onMultires('applyBase')}
        >
          Apply base
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={!multires.hasMultires || multires.sculptLevel >= multires.levelCount - 1}
          onClick={() => onMultires('deleteHigher')}
        >
          Delete higher
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={!multires.hasMultires || multires.sculptLevel === 0}
          onClick={() => onMultires('deleteLower')}
        >
          Delete lower
        </Button>
        <Button size="sm" variant="outline" onClick={() => onMultires('unsubdivide')}>
          Unsubdivide
        </Button>
        <Button size="sm" variant="outline" onClick={() => onMultires('rebuildSubdivisions')}>
          Rebuild subdivisions
        </Button>
      </div>
    </div>
  );
}
