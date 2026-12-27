import { useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { LatticeOperator } from '@/lib/blender/evaluate-lattice';
import { latticeStatistics } from '@/lib/blender/evaluate-lattice';
import type { BlenderLattice, LatticeInterpolation, Vec3 } from '@/lib/blender/scene-types';

/** Lattice properties (slice 11): U/V/W resolution (resampling
 * operators preserve the deformed shape), per-axis interpolation,
 * outside flag, per-point position editing, mirror/reset. Mutations
 * go through the server procedures, the same API agents use over
 * MCP. Add a Lattice modifier to a mesh object to deform it. */
interface Props {
  lattice: BlenderLattice;
  onUpdateLattice: (lattice: BlenderLattice) => void;
  onLatticeOperator: (operator: LatticeOperator) => void;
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

const AXES = [
  { axis: 'u', label: 'U', resolution: 'resolutionU', interpolation: 'interpolationU' },
  { axis: 'v', label: 'V', resolution: 'resolutionV', interpolation: 'interpolationV' },
  { axis: 'w', label: 'W', resolution: 'resolutionW', interpolation: 'interpolationW' },
] as const;

export function LatticeProperties({ lattice, onUpdateLattice, onLatticeOperator }: Props) {
  const [pointIndex, setPointIndex] = useState(0);
  const index = Math.min(pointIndex, lattice.points.length - 1);
  const point = lattice.points[index] as Vec3;
  const statistics = latticeStatistics(lattice);
  const setPointAxis = (axis: number, value: number) => {
    const co = [...point] as Vec3;
    co[axis] = value;
    onUpdateLattice({
      ...lattice,
      points: lattice.points.map((candidate, i) => (i === index ? co : candidate)),
    });
  };

  return (
    <div className="space-y-2">
      <p className="text-xs font-medium text-muted-foreground">
        Lattice · {lattice.resolutionU}×{lattice.resolutionV}×{lattice.resolutionW} grid ·{' '}
        {statistics.pointCount} points · max displacement {statistics.maxDisplacement.toFixed(3)}
      </p>
      <div className="grid grid-cols-3 gap-1">
        {AXES.map(({ axis, label, resolution }) => (
          <NumberField
            key={axis}
            label={`Resolution ${label}`}
            step="1"
            value={lattice[resolution]}
            onChange={(count) =>
              onLatticeOperator({
                type: 'setResolution',
                axis,
                count: Math.max(2, Math.min(64, Math.round(count) || 2)),
              })
            }
          />
        ))}
      </div>
      <div className="grid grid-cols-3 gap-1">
        {AXES.map(({ axis, label, interpolation }) => (
          <label key={axis} className="block text-xs text-muted-foreground">
            Interpolation {label}
            <select
              className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
              value={lattice[interpolation]}
              onChange={(e) =>
                onLatticeOperator({
                  type: 'setInterpolation',
                  axis,
                  interpolation: e.target.value as LatticeInterpolation,
                })
              }
            >
              <option value="linear">Linear</option>
              <option value="cardinal">Cardinal</option>
              <option value="bspline">B-Spline</option>
            </select>
          </label>
        ))}
      </div>
      <label className="flex items-center gap-2 text-xs text-muted-foreground">
        <input
          type="checkbox"
          checked={lattice.useOutside}
          onChange={(e) =>
            onLatticeOperator({ type: 'setUseOutside', useOutside: e.target.checked })
          }
        />
        Outside (deform vertices beyond the lattice box)
      </label>
      <div className="grid grid-cols-4 gap-1">
        <NumberField
          label="Point"
          step="1"
          value={index}
          onChange={(value) =>
            setPointIndex(Math.max(0, Math.min(lattice.points.length - 1, Math.round(value) || 0)))
          }
        />
        {(['X', 'Y', 'Z'] as const).map((label, axis) => (
          <NumberField
            key={label}
            label={label}
            value={point[axis] as number}
            onChange={(value) => setPointAxis(axis, value)}
          />
        ))}
      </div>
      <div className="flex flex-wrap gap-1">
        {AXES.map(({ axis, label }) => (
          <Button
            key={axis}
            variant="outline"
            size="sm"
            onClick={() => onLatticeOperator({ type: 'mirrorPoints', axis })}
          >
            Mirror {label}
          </Button>
        ))}
        <Button
          variant="outline"
          size="sm"
          onClick={() => onLatticeOperator({ type: 'resetPoints' })}
        >
          Reset points
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        Deform a mesh with a Lattice modifier pointing at this object.
      </p>
    </div>
  );
}
