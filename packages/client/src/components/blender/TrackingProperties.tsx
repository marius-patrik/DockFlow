import { useId, useMemo, useState } from 'react';
import { NumericInput } from '@/components/numeric-input';
import { Button } from '@/components/ui/button';
import { maskCoverage } from '@/lib/blender/mask-coverage';
import { normalizeTracking } from '@/lib/blender/normalize-tracking';
import type { BlenderSceneDocument } from '@/lib/blender/scene-types';
import { solveReadout } from '@/lib/blender/solve-readout';
import { stabilizationAt } from '@/lib/blender/stabilization-at';
import { TRACKING_CATALOGUE } from '@/lib/blender/tracking';
import type { TrackingOperatorInput } from '@/lib/blender/tracking-operators';

/** Motion Tracking section (slice 35, §17): clip, tracks, solve
 * error, stabilization and mask coverage readouts. Edits run
 * server-side through blender.trackingOperator. */
interface Props {
  document: BlenderSceneDocument;
  onOperator: (input: TrackingOperatorInput) => void;
}

const inputClass = 'h-9 w-full rounded-md border border-input bg-background px-2 text-sm';

export function TrackingProperties({ document, onOperator }: Props) {
  const tracking = useMemo(() => normalizeTracking(structuredClone(document)), [document]);
  const [frame, setFrame] = useState(tracking.clip.startFrame);
  const frameId = useId();
  const focalId = useId();
  const solve = useMemo(() => solveReadout(tracking), [tracking]);
  const stabilization = useMemo(() => stabilizationAt(tracking, frame), [tracking, frame]);
  const coverage = tracking.masks[0] ? maskCoverage(tracking, tracking.masks[0].id, frame, 16) : 0;
  const active = tracking.tracks.find((t) => t.id === tracking.activeTrackId);

  return (
    <div className="space-y-3 border-t border-border p-3">
      <p className="text-xs font-medium text-muted-foreground">Motion Tracking</p>
      <div className="grid grid-cols-3 gap-1">
        <label htmlFor={frameId} className="text-xs text-muted-foreground">
          Frame
          <NumericInput
            id={frameId}
            className={inputClass}
            step={1}
            value={frame}
            onChange={setFrame}
          />
        </label>
        <label htmlFor={focalId} className="text-xs text-muted-foreground">
          Focal (mm)
          <NumericInput
            id={focalId}
            className={inputClass}
            unit="mm"
            disabled
            value={tracking.solve.focalLength}
            onChange={() => {}}
          />
        </label>
        <label className="text-xs text-muted-foreground">
          Motion model
          <input className={inputClass} value={active?.motionModel ?? 'translation'} readOnly />
        </label>
      </div>
      <p className="text-xs text-muted-foreground">
        {solve.trackCount} tracks · {solve.markerCount} markers · solve error{' '}
        {solve.meanError.toFixed(4)} (max {solve.maxError.toFixed(4)}) · coverage{' '}
        {Math.round(solve.coverage * 100)}%
      </p>
      {solve.warnings.map((warning) => (
        <p key={warning} className="text-xs text-muted-foreground">
          {warning}
        </p>
      ))}
      <p className="text-xs text-muted-foreground">
        Stabilization dx {stabilization.dx.toFixed(3)} dy {stabilization.dy.toFixed(3)} rot{' '}
        {stabilization.rotation.toFixed(3)} scale {stabilization.scale.toFixed(3)} · mask coverage{' '}
        {Math.round(coverage * 100)}%
      </p>
      <div className="space-y-1">
        {tracking.tracks.slice(0, 12).map((track) => (
          <p key={track.id} className="text-xs text-muted-foreground">
            {track.name} · {track.markers.length} markers · {track.motionModel} ·{' '}
            {track.matching.toUpperCase()}
          </p>
        ))}
        {tracking.masks.map((mask) => (
          <p key={mask.id} className="text-xs text-muted-foreground">
            {mask.name} · {mask.layers.length} layers
          </p>
        ))}
      </div>
      <div className="flex flex-wrap gap-1">
        <Button
          size="sm"
          variant="outline"
          onClick={() => onOperator({ operator: 'addTrack', frame })}
        >
          Add track
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => onOperator({ operator: 'addMarker', frame })}
        >
          Add marker
        </Button>
        <Button size="sm" variant="outline" onClick={() => onOperator({ operator: 'solveCamera' })}>
          Solve camera
        </Button>
        <Button size="sm" variant="outline" onClick={() => onOperator({ operator: 'setupScene' })}>
          Setup scene
        </Button>
        <Button size="sm" variant="outline" onClick={() => onOperator({ operator: 'addMask' })}>
          Add mask
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => onOperator({ operator: 'exportTracking' })}
        >
          Export
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        Models: {TRACKING_CATALOGUE.motionModels.join(', ')}
      </p>
    </div>
  );
}
