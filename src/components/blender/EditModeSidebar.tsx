import type { EditSelection, EditSelectMode } from '@/components/blender/BlenderViewport';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { MeshOperator, MeshStatistics } from '@/lib/blender/mesh-operators';

export interface EditModeSidebarProps {
  editSelectMode: EditSelectMode;
  editSelection: EditSelection;
  statistics: MeshStatistics;
  extrudeDistance: number;
  setExtrudeDistance: (value: number) => void;
  insetThickness: number;
  setInsetThickness: (value: number) => void;
  proportionalRadius: number;
  setProportionalRadius: (value: number) => void;
  bevelWidth: number;
  setBevelWidth: (value: number) => void;
  bevelSegments: number;
  setBevelSegments: (value: number) => void;
  loopCuts: number;
  setLoopCuts: (value: number) => void;
  loopFactor: number;
  setLoopFactor: (value: number) => void;
  loopSmoothness: number;
  setLoopSmoothness: (value: number) => void;
  loopEven: boolean;
  setLoopEven: (value: boolean) => void;
  loopFlipped: boolean;
  setLoopFlipped: (value: boolean) => void;
  bisectAxis: 0 | 1 | 2;
  setBisectAxis: (value: 0 | 1 | 2) => void;
  bisectOffset: number;
  setBisectOffset: (value: number) => void;
  bisectClear: 'none' | 'inner' | 'outer';
  setBisectClear: (value: 'none' | 'inner' | 'outer') => void;
  runMeshOperator: (operator: MeshOperator) => void;
  knife: {
    active: boolean;
    points: number;
    /** Total path length + last segment, the measure display. */
    measure: string;
    cutThrough: boolean;
    setCutThrough: (value: boolean) => void;
    snap: 'none' | 'vertex' | 'midpoint';
    setSnap: (value: 'none' | 'vertex' | 'midpoint') => void;
    angleSnap: boolean;
    setAngleSnap: (value: boolean) => void;
    axis: 0 | 1 | 2 | null;
    setAxis: (value: 0 | 1 | 2 | null) => void;
    toggle: () => void;
    commit: () => void;
    cancel: () => void;
  };
}

/** Edit-mode operator parameters in the 3D panel sidebar: extrude,
 * inset, bevel (edges + vertices), loop cut, bisect, vertex move. */
export function EditModeSidebar(props: EditModeSidebarProps) {
  const {
    editSelectMode,
    editSelection,
    statistics,
    extrudeDistance,
    setExtrudeDistance,
    insetThickness,
    setInsetThickness,
    proportionalRadius,
    setProportionalRadius,
    bevelWidth,
    setBevelWidth,
    bevelSegments,
    setBevelSegments,
    loopCuts,
    setLoopCuts,
    loopFactor,
    setLoopFactor,
    loopSmoothness,
    setLoopSmoothness,
    loopEven,
    setLoopEven,
    loopFlipped,
    setLoopFlipped,
    bisectAxis,
    setBisectAxis,
    bisectOffset,
    setBisectOffset,
    bisectClear,
    setBisectClear,
    runMeshOperator,
    knife,
  } = props;
  return (
    <div className="shrink-0 space-y-2 border-t border-border p-3">
      <p className="text-xs font-medium text-muted-foreground">
        Edit Mode · {editSelectMode} select
      </p>
      <p className="text-xs text-muted-foreground">
        {editSelection.vertices.length} verts, {editSelection.edges.length} edges,{' '}
        {editSelection.faces.length} faces selected · area {statistics.area.toFixed(2)} · volume{' '}
        {statistics.volume.toFixed(2)}
        {statistics.nonManifoldEdges > 0
          ? ` · ${statistics.nonManifoldEdges} non-manifold edges`
          : ''}
      </p>
      <label className="block text-xs text-muted-foreground" htmlFor="extrude-distance">
        Extrude distance
        <Input
          id="extrude-distance"
          type="number"
          step="0.1"
          value={extrudeDistance}
          onChange={(event) => setExtrudeDistance(Number(event.target.value) || 0)}
        />
      </label>
      <label className="block text-xs text-muted-foreground" htmlFor="inset-thickness">
        Inset thickness
        <Input
          id="inset-thickness"
          type="number"
          step="0.05"
          min="0"
          value={insetThickness}
          onChange={(event) => setInsetThickness(Number(event.target.value) || 0)}
        />
      </label>
      <label className="block text-xs text-muted-foreground" htmlFor="proportional-radius">
        Proportional radius (0 = off)
        <Input
          id="proportional-radius"
          type="number"
          step="0.5"
          min="0"
          value={proportionalRadius}
          onChange={(event) => setProportionalRadius(Number(event.target.value) || 0)}
        />
      </label>
      <label className="block text-xs text-muted-foreground" htmlFor="bevel-width">
        Bevel width (Ctrl+B edges · Ctrl+Shift+B vertices)
        <Input
          id="bevel-width"
          type="number"
          step="0.05"
          min="0"
          value={bevelWidth}
          onChange={(event) => setBevelWidth(Number(event.target.value) || 0)}
        />
      </label>
      <label className="block text-xs text-muted-foreground" htmlFor="bevel-segments">
        Bevel segments
        <Input
          id="bevel-segments"
          type="number"
          step="1"
          min="1"
          max="16"
          value={bevelSegments}
          onChange={(event) => setBevelSegments(Number(event.target.value) || 1)}
        />
      </label>
      <label className="block text-xs text-muted-foreground" htmlFor="loop-cuts">
        Loop cuts (Ctrl+R, edge select)
        <Input
          id="loop-cuts"
          type="number"
          step="1"
          min="1"
          max="64"
          value={loopCuts}
          onChange={(event) => setLoopCuts(Number(event.target.value) || 1)}
        />
      </label>
      <label className="block text-xs text-muted-foreground" htmlFor="loop-factor">
        Loop cut position (single cut, 0–1)
        <Input
          id="loop-factor"
          type="number"
          step="0.1"
          min="0"
          max="1"
          value={loopFactor}
          onChange={(event) => setLoopFactor(Number(event.target.value) || 0.5)}
        />
      </label>
      <label className="block text-xs text-muted-foreground" htmlFor="loop-smoothness">
        Loop cut smoothness (0–1)
        <Input
          id="loop-smoothness"
          type="number"
          step="0.1"
          min="0"
          max="1"
          value={loopSmoothness}
          onChange={(event) => setLoopSmoothness(Number(event.target.value) || 0)}
        />
      </label>
      <div className="flex gap-3 text-xs text-muted-foreground">
        <label className="flex items-center gap-1">
          <input
            type="checkbox"
            checked={loopEven}
            onChange={(event) => setLoopEven(event.target.checked)}
          />
          Even loop
        </label>
        <label className="flex items-center gap-1">
          <input
            type="checkbox"
            checked={loopFlipped}
            disabled={!loopEven}
            onChange={(event) => setLoopFlipped(event.target.checked)}
          />
          Flipped
        </label>
      </div>
      <div className="grid grid-cols-3 gap-1">
        {(['X', 'Y', 'Z'] as const).map((axis, axisIndex) => (
          <Button
            key={axis}
            variant={bisectAxis === axisIndex ? 'default' : 'outline'}
            size="sm"
            onClick={() => setBisectAxis(axisIndex as 0 | 1 | 2)}
          >
            Bisect {axis}
          </Button>
        ))}
      </div>
      <label className="block text-xs text-muted-foreground" htmlFor="bisect-offset">
        Bisect plane offset
        <Input
          id="bisect-offset"
          type="number"
          step="0.1"
          value={bisectOffset}
          onChange={(event) => setBisectOffset(Number(event.target.value) || 0)}
        />
      </label>
      <label className="block text-xs text-muted-foreground" htmlFor="bisect-clear">
        Bisect clears
        <select
          id="bisect-clear"
          className="mt-1 w-full rounded-md border border-border bg-background px-2 py-1 text-xs"
          value={bisectClear}
          onChange={(event) => setBisectClear(event.target.value as 'none' | 'inner' | 'outer')}
        >
          <option value="none">Nothing (cut only)</option>
          <option value="inner">Inner (negative side)</option>
          <option value="outer">Outer (positive side)</option>
        </select>
      </label>
      <div className="grid grid-cols-3 gap-1">
        {(['X', 'Y', 'Z'] as const).map((axis, axisIndex) => (
          <Button
            key={axis}
            variant="outline"
            size="sm"
            disabled={editSelection.vertices.length === 0}
            onClick={() => {
              const translation: [number, number, number] = [0, 0, 0];
              translation[axisIndex] = 0.25;
              runMeshOperator({
                type: 'transformVertices',
                vertexIndices: editSelection.vertices,
                translation,
                proportionalRadius,
              });
            }}
          >
            Move {axis}+
          </Button>
        ))}
      </div>
      <div className="space-y-2 border-t border-border pt-2">
        <Button
          variant={knife.active ? 'default' : 'outline'}
          size="sm"
          className="w-full"
          onClick={knife.toggle}
        >
          Knife (K){knife.active ? ` · ${knife.points} points` : ''}
        </Button>
        {knife.active && (
          <>
            <p className="text-xs text-muted-foreground">
              Click the surface to place cut points. Enter cuts, Esc cancels, Backspace removes the
              last point.
            </p>
            <p className="text-xs text-muted-foreground">{knife.measure}</p>
            <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
              <label className="flex items-center gap-1">
                <input
                  type="checkbox"
                  checked={knife.cutThrough}
                  onChange={(event) => knife.setCutThrough(event.target.checked)}
                />
                Cut through
              </label>
              <label className="flex items-center gap-1">
                <input
                  type="checkbox"
                  checked={knife.angleSnap}
                  onChange={(event) => knife.setAngleSnap(event.target.checked)}
                />
                Angle constrain 15°
              </label>
            </div>
            <label className="block text-xs text-muted-foreground" htmlFor="knife-snap">
              Snap points
              <select
                id="knife-snap"
                className="mt-1 w-full rounded-md border border-border bg-background px-2 py-1 text-xs"
                value={knife.snap}
                onChange={(event) =>
                  knife.setSnap(event.target.value as 'none' | 'vertex' | 'midpoint')
                }
              >
                <option value="none">No snap</option>
                <option value="midpoint">Edge midpoints</option>
                <option value="vertex">Vertices</option>
              </select>
            </label>
            <div className="grid grid-cols-4 gap-1">
              {([null, 0, 1, 2] as const).map((axis) => (
                <Button
                  key={axis ?? 'free'}
                  variant={knife.axis === axis ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => knife.setAxis(axis)}
                >
                  {axis === null ? 'Free' : `Axis ${'XYZ'[axis]}`}
                </Button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-1">
              <Button size="sm" disabled={knife.points < 2} onClick={knife.commit}>
                Cut (Enter)
              </Button>
              <Button variant="outline" size="sm" onClick={knife.cancel}>
                Cancel (Esc)
              </Button>
            </div>
          </>
        )}
      </div>
      <p className="text-xs text-muted-foreground">
        Tab object/edit · 1/2/3 select mode · E extrude · I inset · Ctrl+B bevel · Ctrl+Shift+B
        vertex bevel · Ctrl+R loop cut · K knife · X delete · A all · Shift-click adds
      </p>
    </div>
  );
}
