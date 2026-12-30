import { useId, useMemo, useState } from 'react';
import { NumericInput } from '@/components/numeric-input';
import { Button } from '@/components/ui/button';
import { evaluateSequencer } from '@/lib/blender/evaluate-sequencer';
import { normalizeSequencer } from '@/lib/blender/normalize-sequencer';
import type { BlenderSceneDocument } from '@/lib/blender/scene-types';
import type { SequencerOperator } from '@/lib/blender/sequencer';
import { SEQUENCER_CATALOGUE } from '@/lib/blender/sequencer';
import type { SequencerOperatorOptions } from '@/lib/blender/sequencer-operators';
import { sequencerPlan } from '@/lib/blender/sequencer-plan';
import { stripEnd } from '@/lib/blender/strip-end';

/** Video Sequencer section (slice 34, §16): timeline strips by
 * channel, frame scrub with evaluation readout (active strips,
 * mean colour, audio mix, scopes), strip editing. Edits run
 * server-side through blender.sequencerOperator; the readout is
 * the client echo of the same engine. */
interface Props {
  document: BlenderSceneDocument;
  onOperator: (operator: SequencerOperator, options?: SequencerOperatorOptions) => void;
}

const selectClass = 'h-9 w-full rounded-md border border-input bg-background px-2 text-sm';
const inputClass = 'h-9 w-full rounded-md border border-input bg-background px-2 text-sm';

export function SequencerProperties({ document, onOperator }: Props) {
  const sequencer = useMemo(() => normalizeSequencer(structuredClone(document)), [document]);
  const [frame, setFrame] = useState(sequencer.currentFrame);
  const [stripType, setStripType] = useState('movie');
  const frameId = useId();
  const fpsId = useId();
  const evaluation = useMemo(
    () => evaluateSequencer(structuredClone(document), frame),
    [document, frame],
  );
  const plan = useMemo(() => sequencerPlan(structuredClone(document)), [document]);
  const strips = [...sequencer.strips].sort(
    (a, b) => b.channel - a.channel || a.startFrame - b.startFrame,
  );

  return (
    <div className="space-y-3 border-t border-border p-3">
      <p className="text-xs font-medium text-muted-foreground">Video Sequencer</p>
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
        <label htmlFor={fpsId} className="text-xs text-muted-foreground">
          FPS
          <NumericInput
            id={fpsId}
            className={inputClass}
            min={1}
            max={240}
            step={1}
            unit="fps"
            value={sequencer.fps}
            onChange={(fps) => onOperator('updateSettings', { settings: { fps } })}
          />
        </label>
        <label className="text-xs text-muted-foreground">
          Add strip
          <select
            className={selectClass}
            value={stripType}
            onChange={(event) => setStripType(event.target.value)}
          >
            {SEQUENCER_CATALOGUE.stripTypes.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="flex flex-wrap gap-1">
        <Button
          size="sm"
          variant="outline"
          onClick={() => onOperator('addStrip', { stripType, frame })}
        >
          Add strip
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => onOperator('addTransition', { amount: 12 })}
        >
          Crossfade in
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => onOperator('addEffect', { effectType: 'glow' })}
        >
          Glow effect
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => onOperator('addMarker', { frame, name: `Marker ${frame}` })}
        >
          Add marker
        </Button>
        <Button size="sm" variant="outline" onClick={() => onOperator('groupMeta')}>
          Group meta
        </Button>
      </div>
      <div className="space-y-1">
        {strips.map((strip) => (
          <div key={strip.id} className="flex items-center gap-1 text-xs text-muted-foreground">
            <Button
              size="sm"
              variant={strip.id === sequencer.activeStripId ? 'default' : 'outline'}
              onClick={() => onOperator('selectStrip', { stripId: strip.id })}
            >
              Ch{strip.channel} {strip.name} ({strip.type}) {strip.startFrame}–{stripEnd(strip)}
              {strip.muted ? ' muted' : ''}
              {strip.locked ? ' locked' : ''}
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={strip.locked}
              onClick={() =>
                onOperator('splitStrip', {
                  stripId: strip.id,
                  // Split at the scrub frame, clamped inside the strip:
                  // the operator rejects frames outside it, and the
                  // scrub frame routinely sits at a strip edge.
                  frame: Math.min(Math.max(frame, strip.startFrame + 1), stripEnd(strip)),
                })
              }
            >
              Split
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => onOperator('toggleMute', { stripId: strip.id })}
            >
              Mute
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => onOperator('duplicateStrip', { stripId: strip.id })}
            >
              Duplicate
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={strip.locked}
              aria-label={`Remove strip ${strip.name}`}
              onClick={() => onOperator('removeStrip', { stripId: strip.id })}
            >
              ✕
            </Button>
          </div>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">
        Frame {evaluation.frame}: {evaluation.activeStrips.length} active (
        {evaluation.activeStrips
          .map((strip) => `${strip.name} src ${strip.sourceFrame}`)
          .join(', ') || 'none'}
        ), mean colour {evaluation.meanColor.map((value) => value.toFixed(3)).join(', ')}, audio mix{' '}
        {evaluation.mixVolume.toFixed(2)}
        {evaluation.texts.length > 0
          ? `, text “${evaluation.texts.map((text) => text.body).join(' / ')}”`
          : ''}
      </p>
      <p className="text-xs text-muted-foreground">
        Scopes: luma {evaluation.scopes.luma.toFixed(3)}, waveform{' '}
        {evaluation.scopes.waveformMin.toFixed(3)}–{evaluation.scopes.waveformMax.toFixed(3)},
        histogram {evaluation.scopes.histogram.join(' ')}
      </p>
      <p className="text-xs text-muted-foreground">
        Plan: {plan.frameCount} frames ({plan.durationSeconds.toFixed(2)}s), {plan.stripCount}{' '}
        strips, {plan.markerCount} markers, output {plan.output}
        {plan.conflicts.length > 0 ? ` — ${plan.conflicts[0]}` : ''}
      </p>
      {evaluation.warnings.map((warning) => (
        <p key={warning} className="text-xs text-muted-foreground">
          ⚠ {warning}
        </p>
      ))}
    </div>
  );
}
