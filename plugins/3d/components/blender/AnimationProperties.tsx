import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { NumericInput } from '@dockflow/lib/components/NumericInput';
import { Button } from '@dockflow/lib/components/ui/button';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import { useEffect, useId, useMemo, useState } from 'react';
import {
  type AnimationOperator,
  type AnimationOperatorOptions,
  BUILTIN_KEYING_SETS,
  evaluateAnimation,
  normalizeAnimation,
} from '../../functions/animation';
import type { BlenderObject, BlenderSceneDocument } from '../../functions/scene-types';

/** Animation section (slice 31, §13): timeline scrub/play, keyframe
 * insert, actions, NLA, drivers, markers, shape keys, bake. Edits
 * run server-side through blender.animationOperator; the readout is
 * the client echo of the same engine. */
interface Props {
  document: BlenderSceneDocument;
  selected: BlenderObject | null;
  onOperator: (operator: AnimationOperator, options?: AnimationOperatorOptions) => void;
}

const selectClass = 'h-9 w-full rounded-md border border-input bg-background px-2 text-sm';

function NumberField(props: { label: string; value: number; onChange: (value: number) => void }) {
  const id = useId();
  return (
    <label htmlFor={id} className="block text-xs text-muted-foreground">
      {props.label}
      <NumericInput
        id={id}
        step={0.1}
        value={Number(props.value.toFixed(4))}
        onChange={props.onChange}
      />
    </label>
  );
}

export function AnimationProperties({ document, selected, onOperator }: Props) {
  const data = useMemo(() => normalizeAnimation(structuredClone(document)), [document]);
  const [frame, setFrame] = useState(data.frameStart);
  const [playing, setPlaying] = useState(false);
  const [keyingSet, setKeyingSet] = useState(data.activeKeyingSetId);
  const evaluation = useMemo(
    () => evaluateAnimation(structuredClone(document), frame),
    [document, frame],
  );
  const action = data.actions.find((entry) => entry.id === data.activeActionId);

  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => {
      setFrame((current) => {
        const end = data.usePreviewRange ? data.previewEnd : data.frameEnd;
        const start = data.usePreviewRange ? data.previewStart : data.frameStart;
        return current >= end ? start : current + data.frameStep;
      });
    }, 1000 / data.fps);
    return () => window.clearInterval(timer);
  }, [
    playing,
    data.fps,
    data.frameEnd,
    data.frameStart,
    data.frameStep,
    data.previewEnd,
    data.previewStart,
    data.usePreviewRange,
  ]);

  const values = Object.entries(evaluation.values).slice(0, 12);

  return (
    <div className="space-y-3 border-t border-border p-3">
      <p className="text-xs font-medium text-muted-foreground">Animation</p>
      <div className="flex items-center gap-1">
        <Button size="sm" variant="outline" onClick={() => setFrame(data.frameStart)}>
          |◀
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={evaluation.previousKeyframe === null}
          onClick={() =>
            evaluation.previousKeyframe !== null && setFrame(evaluation.previousKeyframe)
          }
        >
          ◀◆
        </Button>
        <Button size="sm" onClick={() => setPlaying((value) => !value)}>
          {playing ? 'Pause' : 'Play'}
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={evaluation.nextKeyframe === null}
          onClick={() => evaluation.nextKeyframe !== null && setFrame(evaluation.nextKeyframe)}
        >
          ◆▶
        </Button>
        <Button size="sm" variant="outline" onClick={() => setFrame(data.frameEnd)}>
          ▶|
        </Button>
        <span className="text-xs text-muted-foreground">Frame {frame}</span>
      </div>
      <input
        type="range"
        className="w-full"
        aria-label="Timeline frame"
        min={data.frameStart}
        max={data.frameEnd}
        step={data.frameStep}
        value={frame}
        onChange={(event) => setFrame(Number(event.target.value))}
      />
      <div className="grid grid-cols-3 gap-1">
        <NumberField
          label="Start"
          value={data.frameStart}
          onChange={(value) => onOperator('updateSettings', { settings: { frameStart: value } })}
        />
        <NumberField
          label="End"
          value={data.frameEnd}
          onChange={(value) => onOperator('updateSettings', { settings: { frameEnd: value } })}
        />
        <NumberField
          label="FPS"
          value={data.fps}
          onChange={(value) => onOperator('updateSettings', { settings: { fps: value } })}
        />
      </div>
      <div className="grid grid-cols-2 gap-1">
        <label className="block text-xs text-muted-foreground">
          Keying set
          <ChoiceSelect
            className={selectClass}
            value={keyingSet}
            onValueChange={(event) => setKeyingSet(event)}
          >
            {Object.keys(BUILTIN_KEYING_SETS).map((set) => (
              <option key={set} value={set}>
                {set}
              </option>
            ))}
            {data.keyingSets.map((set) => (
              <option key={set.id} value={set.id}>
                {set.name}
              </option>
            ))}
          </ChoiceSelect>
        </label>
        <label className="flex items-end gap-2 pb-2 text-xs text-muted-foreground">
          <Checkbox
            checked={data.autoKey}
            onCheckedChange={(event) =>
              onOperator('updateSettings', { settings: { autoKey: event } })
            }
          />
          Auto-keying
        </label>
      </div>
      <div className="flex flex-wrap gap-1">
        <Button
          size="sm"
          disabled={!selected}
          onClick={() =>
            selected &&
            onOperator('insertKeyframe', { objectId: selected.id, frame, keyingSetId: keyingSet })
          }
        >
          Insert keyframe (I)
        </Button>
        <Button size="sm" variant="outline" onClick={() => onOperator('deleteKeys', { frame })}>
          Delete keys
        </Button>
        <Button size="sm" variant="outline" onClick={() => onOperator('addMarker', { frame })}>
          Add marker
        </Button>
        <Button size="sm" variant="outline" onClick={() => onOperator('bakeAction', { amount: 1 })}>
          Bake action
        </Button>
      </div>
      <div className="space-y-1">
        <p className="text-xs text-muted-foreground">
          Action: {action ? `${action.name} (${action.curves.length} curves)` : 'none'}
          {evaluation.markers.length ? ` · marker: ${evaluation.markers.join(', ')}` : ''}
        </p>
        <div className="flex flex-wrap gap-1">
          <Button size="sm" variant="outline" onClick={() => onOperator('addAction')}>
            New action
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={!action}
            onClick={() => onOperator('duplicateAction')}
          >
            Duplicate
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={!action}
            onClick={() => onOperator('stashAction')}
          >
            Stash
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={!action}
            onClick={() => onOperator('pushDownAction')}
          >
            Push down to NLA
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={!action?.curves.length}
            onClick={() => onOperator('addModifier', { frame, modifierType: 'noise' })}
          >
            Add noise modifier
          </Button>
        </div>
        {data.actions.length > 1 && (
          <ChoiceSelect
            className={selectClass}
            aria-label="Active action"
            value={data.activeActionId ?? ''}
            onValueChange={(event) => onOperator('setActiveAction', { actionId: event, frame })}
          >
            {data.actions.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.name}
              </option>
            ))}
          </ChoiceSelect>
        )}
      </div>
      {values.length > 0 && (
        <div className="space-y-0.5 text-xs text-muted-foreground">
          {values.map(([path, value]) => (
            <p key={path} className="truncate">
              {path} = {value.toFixed(3)}
            </p>
          ))}
        </div>
      )}
      {evaluation.warnings.map((warning) => (
        <p key={warning} className="text-xs text-destructive">
          {warning}
        </p>
      ))}
      <div className="space-y-1">
        <p className="text-xs text-muted-foreground">
          NLA: {data.nlaTracks.length} tracks · Drivers: {data.drivers.length} · Markers:{' '}
          {data.markers.length}
        </p>
        <div className="flex flex-wrap gap-1">
          <Button size="sm" variant="outline" onClick={() => onOperator('addNlaTrack')}>
            Add NLA track
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={!data.nlaTracks.length || !action}
            onClick={() => onOperator('addNlaStrip', { frame })}
          >
            Add strip
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={!selected}
            onClick={() =>
              selected &&
              onOperator('addDriver', {
                dataPath: `objects.${selected.id}.transform.position`,
                arrayIndex: 1,
                driver: { type: 'scripted', expression: 'sin(frame / 12)', variables: [] },
              })
            }
          >
            Add driver (sin)
          </Button>
        </div>
        {data.nlaTracks.map((track) => (
          <div key={track.id} className="flex items-center gap-1 text-xs text-muted-foreground">
            <span className="min-w-0 flex-1 truncate">
              {track.name} ({track.strips.length} strips)
            </span>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => onOperator('updateNlaTrack', { trackId: track.id, name: 'mute' })}
            >
              {track.mute ? 'Unmute' : 'Mute'}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => onOperator('updateNlaTrack', { trackId: track.id, name: 'solo' })}
            >
              {track.solo ? 'Unsolo' : 'Solo'}
            </Button>
          </div>
        ))}
      </div>
      <div className="space-y-1">
        <div className="flex items-center gap-1">
          <p className="flex-1 text-xs text-muted-foreground">
            Shape keys ({data.shapeKeys.length})
          </p>
          <Button
            size="sm"
            variant="outline"
            disabled={!selected}
            onClick={() => selected && onOperator('addShapeKey', { objectId: selected.id })}
          >
            Add shape key
          </Button>
        </div>
        {data.shapeKeys.map((key) => (
          <label key={key.id} className="flex items-center gap-2 text-xs text-muted-foreground">
            <span className="w-24 truncate">{key.name}</span>
            <input
              type="range"
              className="flex-1"
              min={0}
              max={1}
              step={0.01}
              value={key.value}
              aria-label={`Shape key ${key.name}`}
              onChange={(event) =>
                onOperator('updateShapeKey', {
                  shapeKeyId: key.id,
                  shapeKey: { value: Number(event.target.value) },
                })
              }
            />
            <span>{key.value.toFixed(2)}</span>
          </label>
        ))}
      </div>
    </div>
  );
}
