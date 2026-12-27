import { useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { BlenderMesh, Vec3 } from '@/lib/blender/scene-types';
import {
  SCULPT_BRUSHES,
  SCULPT_FILTERS,
  type SculptBrush,
  type SculptFaceSetOperator,
  type SculptFilterType,
  type SculptMaskOperator,
  sculptStatistics,
} from '@/lib/blender/sculpt';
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
}

const selectClass = 'h-9 w-full rounded-md border border-input bg-background px-2 text-sm';

function NumberField(props: {
  label: string;
  value: number;
  step?: string;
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
        {statistics.paintedVertices} painted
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
      </div>
      <label htmlFor={falloffId} className="block text-xs text-muted-foreground">
        Falloff
        <select
          id={falloffId}
          className={selectClass}
          value={brush.falloff}
          onChange={(e) => set({ falloff: e.target.value as SculptBrush['falloff'] })}
        >
          {['smooth', 'sharp', 'root', 'linear', 'constant'].map((falloff) => (
            <option key={falloff} value={falloff}>
              {brushLabel(falloff)}
            </option>
          ))}
        </select>
      </label>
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
      <p className="text-xs font-medium text-muted-foreground">Face sets</p>
      <div className="flex flex-wrap gap-1">
        {(
          [
            ['byNormals', 'By normals'],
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
