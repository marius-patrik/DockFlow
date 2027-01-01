import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { NumericInput } from '@dockflow/lib/components/NumericInput';
import { Button } from '@dockflow/lib/components/ui/button';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import { Input } from '@dockflow/lib/components/ui/input';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { getImageHost } from '../image-host/get-image-host';
import type { ImageOutputs } from '../image-host/image-host-types';

type Doc = ImageOutputs['get'];
const labelCls = 'text-caption opacity-70';
const inputCls = 'w-full rounded-(--input-radius) border bg-transparent px-1 py-0.5 text-xs';
const STACK_MODES = [
  'mean',
  'median',
  'maximum',
  'minimum',
  'range',
  'stddev',
  'variance',
  'skewness',
  'kurtosis',
  'entropy',
  'sum',
] as const;

/** Slice 9 panel section: history states + snapshots + history brush,
 * colour samplers, count groups, measurement scale/log, stack modes and
 * window/level. All pixel work is server-side (image.* auto-MCP). */
export function AnalysisSection({
  doc,
  activeLayer,
  onDone,
}: {
  doc: Doc;
  activeLayer: string | null;
  onDone: () => void;
}) {
  const trpc = getImageHost().useTrpc();
  const onSuccess = { onSuccess: onDone };
  const history = useQuery(trpc.image.historyState.queryOptions({ id: doc.id }));
  const samplers = useQuery(trpc.image.samplerReadouts.queryOptions({ id: doc.id }));
  const log = useQuery(trpc.image.measurementLog.queryOptions({ id: doc.id }));
  const selection = useQuery(trpc.image.measureSelection.queryOptions({ id: doc.id }));
  const jump = useMutation(trpc.image.historyJump.mutationOptions(onSuccess));
  const purge = useMutation(trpc.image.purgeHistory.mutationOptions(onSuccess));
  const snapshot = useMutation(trpc.image.createSnapshot.mutationOptions(onSuccess));
  const restore = useMutation(trpc.image.restoreSnapshot.mutationOptions(onSuccess));
  const deleteSnapshot = useMutation(trpc.image.deleteSnapshot.mutationOptions(onSuccess));
  const setOptions = useMutation(trpc.image.setHistoryOptions.mutationOptions(onSuccess));
  const historyBrush = useMutation(trpc.image.historyBrush.mutationOptions(onSuccess));
  const setScale = useMutation(trpc.image.setMeasurementScale.mutationOptions(onSuccess));
  const addSampler = useMutation(trpc.image.addColorSampler.mutationOptions(onSuccess));
  const deleteSampler = useMutation(trpc.image.deleteColorSampler.mutationOptions(onSuccess));
  const createGroup = useMutation(trpc.image.createCountGroup.mutationOptions(onSuccess));
  const addMark = useMutation(trpc.image.addCountMark.mutationOptions(onSuccess));
  const measureDistance = useMutation(trpc.image.measureDistance.mutationOptions(onSuccess));
  const recordSelection = useMutation(
    trpc.image.recordSelectionMeasurement.mutationOptions(onSuccess),
  );
  const clearLog = useMutation(trpc.image.clearMeasurements.mutationOptions(onSuccess));
  const stackStats = useMutation(trpc.image.stackStatistics.mutationOptions(onSuccess));
  const windowLevel = useMutation(trpc.image.windowLevel.mutationOptions(onSuccess));
  const uid = useId();
  const [x, setX] = useState(Math.floor(doc.width / 2));
  const [y, setY] = useState(Math.floor(doc.height / 2));
  const [scalePx, setScalePx] = useState(100);
  const [scaleLogical, setScaleLogical] = useState(1);
  const [scaleUnit, setScaleUnit] = useState('cm');
  const [stackMode, setStackMode] = useState<(typeof STACK_MODES)[number]>('entropy');
  const [windowCenter, setWindowCenter] = useState(128);
  const [windowWidth, setWindowWidth] = useState(255);
  const visibleIds = doc.layers.filter((l) => l.visible).map((l) => l.id);
  const options = history.data?.options;
  const undoEntries = (history.data?.undoStates ?? []).map((state, i, all) => ({
    ...state,
    entryId: `undo-${state.at}-${all.length - i}`,
    steps: -(all.length - i),
  }));
  const redoEntries = (history.data?.redoStates ?? []).map((state, i, all) => ({
    ...state,
    entryId: `redo-${state.at}-${all.length - i}`,
    steps: all.length - i,
  }));
  return (
    <div className="space-y-2 border-t pt-2">
      <div className="text-xs font-semibold">History &amp; analysis</div>
      <div>
        <div className={labelCls}>
          History states (click to revert) · {history.data?.undoDepth ?? 0} undo /{' '}
          {history.data?.redoDepth ?? 0} redo
        </div>
        <div className="max-h-32 space-y-0.5 overflow-auto">
          {undoEntries.map((state) => (
            <Button
              variant="row"
              size="sm"
              key={state.entryId}
              type="button"
              className="block w-full rounded-(--radius-md) px-1 text-start text-xs hover:bg-accent"
              onClick={() => jump.mutate({ id: doc.id, steps: state.steps })}
            >
              {state.label}
            </Button>
          ))}
          <div className="px-1 text-xs font-semibold">Current</div>
          {redoEntries.map((state) => (
            <Button
              variant="row"
              size="sm"
              key={state.entryId}
              type="button"
              className="block w-full rounded-(--radius-md) px-1 text-start text-xs opacity-60 hover:bg-accent"
              onClick={() => jump.mutate({ id: doc.id, steps: state.steps })}
            >
              {state.label}
            </Button>
          ))}
        </div>
        <div className="flex flex-wrap gap-1">
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              snapshot.mutate({ id: doc.id, name: `Snapshot ${(doc.snapshots?.length ?? 0) + 1}` })
            }
          >
            Snapshot
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => snapshot.mutate({ id: doc.id, name: 'Merged', kind: 'merged' })}
          >
            Merged snapshot
          </Button>
          <Button size="sm" variant="outline" onClick={() => purge.mutate({ id: doc.id })}>
            Purge history
          </Button>
        </div>
        {(history.data?.snapshots ?? []).map((s) => (
          <div key={s.id} className="flex items-center gap-1 text-xs">
            <span className="min-w-0 flex-1 truncate">
              {s.name} ({s.kind})
            </span>
            <Button
              size="sm"
              variant="outline"
              onClick={() => restore.mutate({ id: doc.id, snapshotId: s.id })}
            >
              Restore
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={!activeLayer}
              onClick={() =>
                activeLayer &&
                historyBrush.mutate({
                  id: doc.id,
                  layerId: activeLayer,
                  snapshotId: s.id,
                  points: [{ x, y }],
                  size: 80,
                })
              }
            >
              History brush here
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => deleteSnapshot.mutate({ id: doc.id, snapshotId: s.id })}
            >
              Delete
            </Button>
          </div>
        ))}
        {options ? (
          <label className={`${labelCls} flex items-center gap-1`}>
            <Checkbox
              checked={options.nonLinear}
              onCheckedChange={(e) => setOptions.mutate({ id: doc.id, nonLinear: e })}
            />
            Allow non-linear history
          </label>
        ) : null}
      </div>
      <div className="grid grid-cols-2 gap-1">
        <label htmlFor={`${uid}-sampler-x`} className={labelCls}>
          X
          <NumericInput
            id={`${uid}-sampler-x`}
            className={inputCls}
            step={1}
            value={x}
            onChange={setX}
          />
        </label>
        <label htmlFor={`${uid}-sampler-y`} className={labelCls}>
          Y
          <NumericInput
            id={`${uid}-sampler-y`}
            className={inputCls}
            step={1}
            value={y}
            onChange={setY}
          />
        </label>
      </div>
      <div>
        <div className={labelCls}>Colour samplers ({samplers.data?.length ?? 0}/10)</div>
        {(samplers.data ?? []).map((s) => (
          <div key={s.id} className="flex items-center gap-1 text-xs">
            <span className="inline-block h-3 w-3 rounded border" style={{ background: s.hex }} />
            <span className="min-w-0 flex-1 truncate">
              ({s.x},{s.y}) {s.hex} RGB {s.rgb.r}/{s.rgb.g}/{s.rgb.b} CMYK {Math.round(s.cmyk.c)}/
              {Math.round(s.cmyk.m)}/{Math.round(s.cmyk.y)}/{Math.round(s.cmyk.k)} Lab{' '}
              {Math.round(s.lab.l)}/{Math.round(s.lab.a)}/{Math.round(s.lab.b)}
            </span>
            <Button
              size="sm"
              variant="outline"
              onClick={() => deleteSampler.mutate({ id: doc.id, samplerId: s.id })}
            >
              ×
            </Button>
          </div>
        ))}
        <Button
          size="sm"
          variant="outline"
          onClick={() => addSampler.mutate({ id: doc.id, x, y, size: 3 })}
        >
          Add sampler at X/Y
        </Button>
      </div>
      <div>
        <div className={labelCls}>Count groups</div>
        {(doc.countGroups ?? []).map((group) => (
          <div key={group.id} className="flex items-center gap-1 text-xs">
            <span className="min-w-0 flex-1 truncate">
              {group.name}: {group.marks.length}
            </span>
            <Button
              size="sm"
              variant="outline"
              onClick={() => addMark.mutate({ id: doc.id, groupId: group.id, x, y })}
            >
              Mark X/Y
            </Button>
          </div>
        ))}
        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            createGroup.mutate({
              id: doc.id,
              name: `Count ${(doc.countGroups?.length ?? 0) + 1}`,
              color: { r: 255, g: 0, b: 0 },
            })
          }
        >
          New count group
        </Button>
      </div>
      <div>
        <div className={labelCls}>
          Measurement scale{' '}
          {doc.measurementScale
            ? `${doc.measurementScale.pixels}px = ${doc.measurementScale.logicalLength}${doc.measurementScale.unit}`
            : `(default ${doc.resolution ?? 72}px = 1in)`}
        </div>
        <div className="grid grid-cols-3 gap-1">
          <NumericInput
            id={`${uid}-scale-px`}
            aria-label="Scale pixels"
            className={inputCls}
            min={0}
            step={1}
            value={scalePx}
            onChange={setScalePx}
          />
          <NumericInput
            id={`${uid}-scale-logical`}
            aria-label="Scale logical length"
            className={inputCls}
            min={0}
            step={0.01}
            value={scaleLogical}
            onChange={setScaleLogical}
          />
          <Input
            aria-label="Scale unit"
            className={inputCls}
            value={scaleUnit}
            onChange={(e) => setScaleUnit(e.target.value)}
          />
        </div>
        <div className="flex flex-wrap gap-1">
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              setScale.mutate({
                id: doc.id,
                scale: { pixels: scalePx, logicalLength: scaleLogical, unit: scaleUnit },
              })
            }
          >
            Set scale
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => measureDistance.mutate({ id: doc.id, a: { x: 0, y: 0 }, b: { x, y } })}
          >
            Measure origin→X/Y
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={!selection.data}
            onClick={() => recordSelection.mutate({ id: doc.id })}
          >
            Record selection
          </Button>
        </div>
        {selection.data ? (
          <div className={labelCls}>
            Selection area {selection.data.area.logical.toFixed(3)}
            {selection.data.area.unit}, perimeter {selection.data.perimeter.logical.toFixed(3)}
            {selection.data.perimeter.unit}
          </div>
        ) : null}
        {(log.data?.entries ?? []).slice(-8).map((entry) => (
          <div key={entry.id} className="text-xs">
            {entry.label}: {entry.logical.toFixed(3)} {entry.unit} ({entry.pixels.toFixed(1)}px)
          </div>
        ))}
        <div className="flex flex-wrap gap-1">
          <Button
            size="sm"
            variant="outline"
            disabled={!log.data?.entries.length}
            onClick={() => {
              const url = URL.createObjectURL(
                new Blob([log.data?.csv ?? ''], { type: 'text/csv' }),
              );
              const a = document.createElement('a');
              a.href = url;
              a.download = 'measurements.csv';
              a.click();
              URL.revokeObjectURL(url);
            }}
          >
            Export log CSV
          </Button>
          <Button size="sm" variant="outline" onClick={() => clearLog.mutate({ id: doc.id })}>
            Clear log
          </Button>
        </div>
      </div>
      <div>
        <div className={labelCls}>Stack mode (visible layers) + window/level</div>
        <div className="flex flex-wrap gap-1">
          <ChoiceSelect
            aria-label="Stack mode"
            className={inputCls}
            value={stackMode}
            onValueChange={(e) => setStackMode(e as (typeof STACK_MODES)[number])}
          >
            {STACK_MODES.map((mode) => (
              <option key={mode} value={mode}>
                {mode}
              </option>
            ))}
          </ChoiceSelect>
          <Button
            size="sm"
            variant="outline"
            disabled={visibleIds.length < 2}
            onClick={() => stackStats.mutate({ id: doc.id, layerIds: visibleIds, mode: stackMode })}
          >
            Apply stack mode
          </Button>
        </div>
        <div className="grid grid-cols-2 gap-1">
          <label htmlFor={`${uid}-window-centre`} className={labelCls}>
            Window centre
            <NumericInput
              id={`${uid}-window-centre`}
              className={inputCls}
              step={1}
              value={windowCenter}
              onChange={setWindowCenter}
            />
          </label>
          <label htmlFor={`${uid}-window-width`} className={labelCls}>
            Window width
            <NumericInput
              id={`${uid}-window-width`}
              className={inputCls}
              min={0}
              step={1}
              value={windowWidth}
              onChange={setWindowWidth}
            />
          </label>
        </div>
        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            windowLevel.mutate({ id: doc.id, center: windowCenter, width: windowWidth })
          }
        >
          Window/level layer
        </Button>
      </div>
    </div>
  );
}
