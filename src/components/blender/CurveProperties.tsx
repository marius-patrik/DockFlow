import { useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { CurveOperator } from '@/lib/blender/evaluate-curve';
import { curveStatistics } from '@/lib/blender/evaluate-curve';
import type { BlenderCurve, CurveHandleType, CurveSplineType } from '@/lib/blender/scene-types';

/** Curve properties (slice 7): geometry (bevel/extrude/resolution),
 * per-spline type/cyclic/order, point radius/tilt/handle, and the
 * edit operators. Mutations go through the server procedures, which
 * are the same API agents use over MCP. */
interface Props {
  curve: BlenderCurve;
  onUpdateCurve: (curve: BlenderCurve) => void;
  onCurveOperator: (operator: CurveOperator) => void;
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

export function CurveProperties({ curve, onUpdateCurve, onCurveOperator, onConvertToMesh }: Props) {
  const [splineIndex, setSplineIndex] = useState(0);
  const [pointIndex, setPointIndex] = useState(0);
  const spline = curve.splines[Math.min(splineIndex, curve.splines.length - 1)];
  const point = spline?.points[Math.min(pointIndex, (spline?.points.length ?? 1) - 1)];
  const statistics = curveStatistics(curve);
  const set = (patch: Partial<BlenderCurve>) => onUpdateCurve({ ...curve, ...patch });

  return (
    <div className="space-y-2">
      <p className="text-xs font-medium text-muted-foreground">
        Curve · {statistics.splines} spline{statistics.splines === 1 ? '' : 's'} ·{' '}
        {statistics.points} points · length {statistics.length.toFixed(3)}
      </p>
      <div className="grid grid-cols-2 gap-1">
        <NumberField
          label="Bevel depth"
          value={curve.bevelDepth}
          onChange={(bevelDepth) => set({ bevelDepth: Math.max(0, bevelDepth) })}
        />
        <NumberField
          label="Bevel resolution"
          step="1"
          value={curve.bevelResolution}
          onChange={(bevelResolution) =>
            set({ bevelResolution: Math.max(0, Math.min(32, Math.round(bevelResolution))) })
          }
        />
        <NumberField
          label="Extrude depth"
          value={curve.extrudeDepth}
          onChange={(extrudeDepth) => set({ extrudeDepth: Math.max(0, extrudeDepth) })}
        />
        <NumberField
          label="Resolution U"
          step="1"
          value={curve.resolutionU}
          onChange={(resolutionU) =>
            set({ resolutionU: Math.max(1, Math.min(64, Math.round(resolutionU))) })
          }
        />
      </div>
      <div className="flex flex-wrap gap-1">
        <Button
          variant="ghost"
          size="sm"
          aria-pressed={curve.fillCaps}
          onClick={() => set({ fillCaps: !curve.fillCaps })}
        >
          Fill caps {curve.fillCaps ? 'on' : 'off'}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => set({ twistMethod: curve.twistMethod === 'minimum' ? 'zUp' : 'minimum' })}
        >
          Twist: {curve.twistMethod === 'minimum' ? 'Minimum' : 'Z-up'}
        </Button>
        <Button variant="ghost" size="sm" onClick={onConvertToMesh}>
          Convert to mesh
        </Button>
      </div>
      {spline && (
        <>
          <div className="flex flex-wrap items-center gap-1">
            <span className="text-xs text-muted-foreground">Spline</span>
            <select
              aria-label="Active spline"
              className="rounded-md border border-border bg-background px-1 py-0.5 text-xs"
              value={splineIndex}
              onChange={(e) => {
                setSplineIndex(Number(e.target.value));
                setPointIndex(0);
              }}
            >
              {curve.splines.map((s, index) => (
                <option key={s.id ?? `${s.type}-${s.points.length}`} value={index}>
                  Spline {index + 1} ({s.type})
                </option>
              ))}
            </select>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onCurveOperator({ type: 'addSpline', splineType: 'bezier' })}
            >
              Add spline
            </Button>
          </div>
          <div className="flex flex-wrap gap-1">
            {(['bezier', 'nurbs', 'poly'] as CurveSplineType[]).map((splineType) => (
              <Button
                key={splineType}
                variant={spline.type === splineType ? 'secondary' : 'ghost'}
                size="sm"
                onClick={() =>
                  onCurveOperator({ type: 'convertSplineType', splineIndex, splineType })
                }
              >
                {splineType === 'bezier' ? 'Bézier' : splineType === 'nurbs' ? 'NURBS' : 'Poly'}
              </Button>
            ))}
            <Button
              variant="ghost"
              size="sm"
              aria-pressed={spline.cyclic}
              onClick={() => onCurveOperator({ type: 'toggleCyclic', splineIndex })}
            >
              Cyclic {spline.cyclic ? 'on' : 'off'}
            </Button>
          </div>
          {spline.type === 'nurbs' && (
            <div className="grid grid-cols-2 gap-1">
              <NumberField
                label="Order"
                step="1"
                value={spline.order}
                onChange={(order) => {
                  const splines = curve.splines.map((s, i) =>
                    i === splineIndex
                      ? { ...s, order: Math.max(2, Math.min(6, Math.round(order))) }
                      : s,
                  );
                  set({ splines });
                }}
              />
              <Button
                variant="ghost"
                size="sm"
                aria-pressed={spline.useEndpoint}
                onClick={() => {
                  const splines = curve.splines.map((s, i) =>
                    i === splineIndex ? { ...s, useEndpoint: !s.useEndpoint } : s,
                  );
                  set({ splines });
                }}
              >
                Endpoint {spline.useEndpoint ? 'on' : 'off'}
              </Button>
            </div>
          )}
          <div className="flex flex-wrap gap-1">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onCurveOperator({ type: 'subdivide', splineIndex })}
            >
              Subdivide
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onCurveOperator({ type: 'switchDirection', splineIndex })}
            >
              Switch direction
            </Button>
            <Button
              variant="ghost"
              size="sm"
              disabled={spline.cyclic}
              onClick={() =>
                onCurveOperator({ type: 'extrudePoint', splineIndex, offset: [1, 0, 0] })
              }
            >
              Extrude point
            </Button>
            <Button
              variant="ghost"
              size="sm"
              disabled={curve.splines.length <= 1}
              onClick={() => onCurveOperator({ type: 'deleteSpline', splineIndex })}
            >
              Delete spline
            </Button>
          </div>
          {point && (
            <>
              <div className="flex flex-wrap items-center gap-1">
                <span className="text-xs text-muted-foreground">Point</span>
                <select
                  aria-label="Active point"
                  className="rounded-md border border-border bg-background px-1 py-0.5 text-xs"
                  value={pointIndex}
                  onChange={(e) => setPointIndex(Number(e.target.value))}
                >
                  {spline.points.map((cp, index) => (
                    <option key={cp.id ?? cp.co.join(',')} value={index}>
                      Point {index + 1}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-3 gap-1">
                {point.co.map((value, axis) => (
                  <NumberField
                    key={'XYZ'[axis]}
                    label={'XYZ'[axis] as string}
                    step="0.1"
                    value={value}
                    onChange={(next) => {
                      const co = [...point.co] as [number, number, number];
                      co[axis] = next;
                      onCurveOperator({ type: 'movePoint', splineIndex, pointIndex, co });
                    }}
                  />
                ))}
                <NumberField
                  label="Radius"
                  value={point.radius}
                  onChange={(radius) =>
                    onCurveOperator({ type: 'setPointRadius', splineIndex, pointIndex, radius })
                  }
                />
                <NumberField
                  label="Tilt (rad)"
                  value={point.tilt}
                  onChange={(tilt) =>
                    onCurveOperator({ type: 'setPointTilt', splineIndex, pointIndex, tilt })
                  }
                />
                <NumberField
                  label="Weight"
                  value={point.weight}
                  onChange={(weight) => {
                    const splines = curve.splines.map((s, i) =>
                      i === splineIndex
                        ? {
                            ...s,
                            points: s.points.map((cp, j) =>
                              j === pointIndex ? { ...cp, weight: Math.max(0, weight) } : cp,
                            ),
                          }
                        : s,
                    );
                    set({ splines });
                  }}
                />
              </div>
              <div className="flex flex-wrap gap-1">
                {(['free', 'aligned', 'vector', 'auto'] as CurveHandleType[]).map((handleType) => (
                  <Button
                    key={handleType}
                    variant={point.handleType === handleType ? 'secondary' : 'ghost'}
                    size="sm"
                    onClick={() =>
                      onCurveOperator({
                        type: 'setHandleType',
                        splineIndex,
                        pointIndex,
                        handleType,
                      })
                    }
                  >
                    {handleType.replace(/^./, (c) => c.toUpperCase())}
                  </Button>
                ))}
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={spline.points.length <= 2}
                  onClick={() => onCurveOperator({ type: 'deletePoint', splineIndex, pointIndex })}
                >
                  Delete point
                </Button>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
