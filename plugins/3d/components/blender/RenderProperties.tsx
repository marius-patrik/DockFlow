import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { NumericInput } from '@dockflow/lib/components/NumericInput';
import { Button } from '@dockflow/lib/components/ui/button';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import { useId, useMemo, useState } from 'react';
import {
  COMPOSITOR_CATALOGUE,
  evaluateCompositor,
  normalizeRender,
  RENDER_CATALOGUE,
  type RenderOperator,
  type RenderOperatorOptions,
  renderPlan,
} from '../../functions/rendering';
import type { BlenderSceneDocument } from '../../functions/scene-types';

/** Rendering & Compositor section (slice 33, §15): engine/output/
 * colour settings, view-layer passes, compositor nodes, render
 * plan readout and job queue. Edits run server-side through
 * blender.renderOperator; the readout is the client echo of the
 * same engine. */
interface Props {
  document: BlenderSceneDocument;
  onOperator: (operator: RenderOperator, options?: RenderOperatorOptions) => void;
}

const selectClass = 'h-9 w-full rounded-md border border-input bg-background px-2 text-sm';
const inputClass = 'h-9 w-full rounded-md border border-input bg-background px-2 text-sm';

export function RenderProperties({ document, onOperator }: Props) {
  const settings = useMemo(() => normalizeRender(structuredClone(document)), [document]);
  const plan = useMemo(() => renderPlan(structuredClone(document)), [document]);
  const evaluation = useMemo(() => {
    const result = evaluateCompositor(structuredClone(document));
    const { buffer: _buffer, ...summary } = result;
    return summary;
  }, [document]);
  const [nodeType, setNodeType] = useState('invert');
  const widthId = useId();
  const heightId = useId();
  const percentageId = useId();
  const samplesId = useId();
  const layer =
    settings.viewLayers.find((candidate) => candidate.id === settings.activeViewLayerId) ??
    settings.viewLayers[0];
  const patch = (settingsPatch: Record<string, unknown>) =>
    onOperator('updateSettings', { settings: settingsPatch });

  return (
    <div className="space-y-3 border-t border-border p-3">
      <p className="text-xs font-medium text-muted-foreground">Rendering &amp; Compositor</p>
      <div className="grid grid-cols-2 gap-1">
        <label className="text-xs text-muted-foreground">
          Engine
          <ChoiceSelect
            className={selectClass}
            value={settings.engine}
            onValueChange={(event) => patch({ engine: event })}
          >
            {RENDER_CATALOGUE.engines.map((engine) => (
              <option key={engine} value={engine}>
                {engine}
              </option>
            ))}
          </ChoiceSelect>
        </label>
        <label className="text-xs text-muted-foreground">
          View transform
          <ChoiceSelect
            className={selectClass}
            value={settings.colourManagement.viewTransform}
            onValueChange={(event) => patch({ colourManagement: { viewTransform: event } })}
          >
            {RENDER_CATALOGUE.viewTransforms.map((transform) => (
              <option key={transform} value={transform}>
                {transform}
              </option>
            ))}
          </ChoiceSelect>
        </label>
        <label htmlFor={widthId} className="text-xs text-muted-foreground">
          Width
          <NumericInput
            id={widthId}
            className={inputClass}
            min={4}
            max={65536}
            step={1}
            unit="px"
            value={settings.output.width}
            onChange={(width) => patch({ output: { width } })}
          />
        </label>
        <label htmlFor={heightId} className="text-xs text-muted-foreground">
          Height
          <NumericInput
            id={heightId}
            className={inputClass}
            min={4}
            max={65536}
            step={1}
            unit="px"
            value={settings.output.height}
            onChange={(height) => patch({ output: { height } })}
          />
        </label>
        <label htmlFor={percentageId} className="text-xs text-muted-foreground">
          Resolution %
          <NumericInput
            id={percentageId}
            className={inputClass}
            min={1}
            max={1000}
            step={1}
            unit="%"
            value={settings.output.percentage}
            onChange={(percentage) => patch({ output: { percentage } })}
          />
        </label>
        <label className="text-xs text-muted-foreground">
          Format
          <ChoiceSelect
            className={selectClass}
            value={settings.output.format}
            onValueChange={(event) => patch({ output: { format: event } })}
          >
            {RENDER_CATALOGUE.formats.map((format) => (
              <option key={format} value={format}>
                {format}
              </option>
            ))}
          </ChoiceSelect>
        </label>
        {settings.engine === 'cycles' && (
          <label htmlFor={samplesId} className="text-xs text-muted-foreground">
            Samples
            <NumericInput
              id={samplesId}
              className={inputClass}
              min={1}
              max={1048576}
              step={1}
              value={settings.cycles.samples}
              onChange={(samples) => patch({ cycles: { samples } })}
            />
          </label>
        )}
        <label className="flex items-center gap-2 text-xs text-muted-foreground">
          <Checkbox
            checked={settings.film.transparent}
            onCheckedChange={(event) => patch({ film: { transparent: event } })}
          />
          Transparent film
        </label>
      </div>
      <p className="text-xs text-muted-foreground">
        Plan: {plan.width}×{plan.height}, {plan.tilesPerFrame} tiles/frame ({plan.tileColumns}×
        {plan.tileRows}), {plan.frameCount} frames, {plan.passCount} passes, ~
        {plan.estimatedSamples} samples, ~{plan.estimatedMemoryMb} MB
        {plan.outputPaths[0] ? `, ${plan.outputPaths[0]}` : ''}
      </p>
      {plan.warnings.map((warning) => (
        <p key={warning} className="text-xs text-muted-foreground">
          ⚠ {warning}
        </p>
      ))}
      {layer && (
        <div className="space-y-1">
          <p className="text-xs text-muted-foreground">
            View layer {layer.name}: {layer.passes.join(', ')}
            {layer.aovs.length > 0 ? ` + AOV ${layer.aovs.map((aov) => aov.name).join(', ')}` : ''}
          </p>
          <div className="flex flex-wrap gap-1">
            {(['combined', 'z', 'normal', 'ao', 'shadow', 'cryptomatteObject'] as const).map(
              (pass) => (
                <Button
                  key={pass}
                  size="sm"
                  variant={layer.passes.includes(pass) ? 'default' : 'outline'}
                  onClick={() => onOperator('togglePass', { viewLayerId: layer.id, pass })}
                >
                  {pass}
                </Button>
              ),
            )}
            <Button size="sm" variant="outline" onClick={() => onOperator('addViewLayer')}>
              Add view layer
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => onOperator('addAov', { viewLayerId: layer.id })}
            >
              Add AOV
            </Button>
          </div>
        </div>
      )}
      <div className="space-y-1">
        <p className="text-xs text-muted-foreground">
          Compositor: {settings.compositor.nodes.length} nodes, {settings.compositor.links.length}{' '}
          links, mean colour {evaluation.meanColor.map((value) => value.toFixed(3)).join(', ')}
          {evaluation.warnings.length > 0 ? ` — ${evaluation.warnings[0]}` : ''}
        </p>
        <div className="flex gap-1">
          <ChoiceSelect
            className={selectClass}
            value={nodeType}
            onValueChange={(event) => setNodeType(event)}
            aria-label="Compositor node type"
          >
            {COMPOSITOR_CATALOGUE.map((entry) => (
              <option key={entry.type} value={entry.type}>
                {entry.category}: {entry.type}
                {entry.implemented ? '' : ' (catalogue)'}
              </option>
            ))}
          </ChoiceSelect>
          <Button
            size="sm"
            variant="outline"
            onClick={() => onOperator('addCompositorNode', { nodeType })}
          >
            Add node
          </Button>
        </div>
        <div className="flex flex-wrap gap-1">
          {settings.compositor.nodes.map((node) => (
            <Button
              key={node.id}
              size="sm"
              variant="outline"
              onClick={() => onOperator('removeCompositorNode', { nodeId: node.id })}
            >
              {node.name} ✕
            </Button>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap gap-1">
        <Button size="sm" variant="outline" onClick={() => onOperator('queueJob')}>
          Queue render job
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={
            !settings.jobs.some((job) => job.status === 'queued' || job.status === 'running')
          }
          onClick={() => onOperator('advanceJob')}
        >
          Advance job
        </Button>
        <Button size="sm" variant="outline" onClick={() => onOperator('addSlot')}>
          Store render slot
        </Button>
        <Button size="sm" variant="outline" onClick={() => onOperator('addLineSet')}>
          Freestyle line set
        </Button>
      </div>
      {settings.jobs.length > 0 && (
        <p className="text-xs text-muted-foreground">
          Jobs:{' '}
          {settings.jobs
            .map(
              (job) =>
                `${job.name} ${job.status} frames ${job.framesDone} tiles ${job.tilesDone}/${job.tilesTotal}`,
            )
            .join(' · ')}
        </p>
      )}
      {settings.slots.length > 0 && (
        <p className="text-xs text-muted-foreground">
          Slots: {settings.slots.map((slot) => `${slot.name} f${slot.frame}`).join(' · ')}
        </p>
      )}
    </div>
  );
}
