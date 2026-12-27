import { useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { SurfaceOperator } from '@/lib/blender/evaluate-surface';
import { surfaceStatistics } from '@/lib/blender/evaluate-surface';
import type { BlenderSurface, Vec3 } from '@/lib/blender/scene-types';

/** NURBS surface properties (slice 10): U/V order, resolution,
 * cyclic + endpoint toggles, per-control-point position/weight, and
 * the surface operators. Mutations go through the server procedures,
 * the same API agents use over MCP. */
interface Props {
  surface: BlenderSurface;
  onUpdateSurface: (surface: BlenderSurface) => void;
  onSurfaceOperator: (operator: SurfaceOperator) => void;
  onConvertToMesh: () => void;
}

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

const clampInt = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(max, Math.round(value) || min));

export function SurfaceProperties({
  surface,
  onUpdateSurface,
  onSurfaceOperator,
  onConvertToMesh,
}: Props) {
  const [pointIndex, setPointIndex] = useState(0);
  const index = Math.min(pointIndex, surface.points.length - 1);
  const point = surface.points[index] as BlenderSurface['points'][number];
  const statistics = surfaceStatistics(surface);
  const set = (patch: Partial<BlenderSurface>) => onUpdateSurface({ ...surface, ...patch });
  const setPoint = (patch: Partial<typeof point>) =>
    set({
      points: surface.points.map((candidate, i) =>
        i === index ? { ...candidate, ...patch } : candidate,
      ),
    });
  const setVec = (axis: number, value: number) => {
    const co = [...point.co] as Vec3;
    co[axis] = value;
    setPoint({ co });
  };

  return (
    <div className="space-y-2">
      <p className="text-xs font-medium text-muted-foreground">
        Surface · {surface.pointsU}×{surface.pointsV} net · area {statistics.area.toFixed(3)} ·{' '}
        {statistics.faces} faces
        {statistics.closedU || statistics.closedV
          ? ` · closed ${statistics.closedU ? 'U' : ''}${statistics.closedV ? 'V' : ''}`
          : ''}
      </p>
      <div className="grid grid-cols-2 gap-1">
        <NumberField
          label="Order U"
          step="1"
          value={surface.orderU}
          onChange={(orderU) => set({ orderU: clampInt(orderU, 2, 6) })}
        />
        <NumberField
          label="Order V"
          step="1"
          value={surface.orderV}
          onChange={(orderV) => set({ orderV: clampInt(orderV, 2, 6) })}
        />
        <NumberField
          label="Resolution U"
          step="1"
          value={surface.resolutionU}
          onChange={(resolutionU) => set({ resolutionU: clampInt(resolutionU, 1, 64) })}
        />
        <NumberField
          label="Resolution V"
          step="1"
          value={surface.resolutionV}
          onChange={(resolutionV) => set({ resolutionV: clampInt(resolutionV, 1, 64) })}
        />
      </div>
      <div className="flex flex-wrap gap-1">
        {(
          [
            ['cyclicU', 'Cyclic U'],
            ['cyclicV', 'Cyclic V'],
            ['endpointU', 'Endpoint U'],
            ['endpointV', 'Endpoint V'],
          ] as const
        ).map(([field, label]) => (
          <Button
            key={field}
            variant="ghost"
            size="sm"
            aria-pressed={surface[field]}
            onClick={() => set({ [field]: !surface[field] })}
          >
            {label} {surface[field] ? 'on' : 'off'}
          </Button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-1">
        <span className="text-xs text-muted-foreground">Point</span>
        <select
          aria-label="Active control point"
          className="rounded-md border border-border bg-background px-1 py-0.5 text-xs"
          value={index}
          onChange={(e) => setPointIndex(Number(e.target.value))}
        >
          {surface.points.map((candidate, i) => (
            <option key={candidate.id ?? `point-${i}`} value={i}>
              U{i % surface.pointsU} V{Math.floor(i / surface.pointsU)}
            </option>
          ))}
        </select>
      </div>
      <div className="grid grid-cols-4 gap-1">
        {point.co.map((value, axis) => (
          <NumberField
            key={`co-${'XYZ'[axis]}`}
            label={`Pos ${'XYZ'[axis]}`}
            value={value}
            onChange={(next) => setVec(axis, next)}
          />
        ))}
        <NumberField
          label="Weight"
          value={point.weight}
          onChange={(weight) => setPoint({ weight: Math.max(0.001, weight) })}
        />
      </div>
      <div className="flex flex-wrap gap-1">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => onSurfaceOperator({ type: 'extrude', axis: 'u' })}
        >
          Extrude U
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => onSurfaceOperator({ type: 'extrude', axis: 'v' })}
        >
          Extrude V
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => onSurfaceOperator({ type: 'subdivide', axis: 'u' })}
        >
          Subdivide U
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => onSurfaceOperator({ type: 'subdivide', axis: 'v' })}
        >
          Subdivide V
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => onSurfaceOperator({ type: 'switchDirection', axis: 'u' })}
        >
          Switch U
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => onSurfaceOperator({ type: 'switchDirection', axis: 'v' })}
        >
          Switch V
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => onSurfaceOperator({ type: 'switchDirection', axis: 'both' })}
        >
          Transpose
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={() =>
            onSurfaceOperator({
              type: 'deleteRow',
              axis: 'v',
              index: Math.floor(index / surface.pointsU),
            })
          }
        >
          Delete row
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={() =>
            onSurfaceOperator({ type: 'deleteRow', axis: 'u', index: index % surface.pointsU })
          }
        >
          Delete column
        </Button>
        <Button variant="ghost" size="sm" onClick={onConvertToMesh}>
          Convert to mesh
        </Button>
      </div>
    </div>
  );
}
