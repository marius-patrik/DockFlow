import { useId, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  evaluateParticleSystem,
  type ParticleOperator,
  type ParticleOperatorOptions,
} from '@/lib/blender/particles';
import type {
  BlenderObject,
  BlenderParticleSettings,
  BlenderSceneDocument,
} from '@/lib/blender/scene-types';

/** Particles & Hair section (slice 28, §10): per-object system list,
 * emission/velocity/physics/render/children/hair/dynamics controls,
 * frame readout, groom brushes, bake + convert. Edits run server-side
 * through blender.particleOperator; the readout is the client echo of
 * the same engine the viewport draws. */
interface Props {
  document: BlenderSceneDocument;
  selected: BlenderObject | null;
  frame: number;
  onFrameChange: (frame: number) => void;
  onOperator: (operator: ParticleOperator, options?: ParticleOperatorOptions) => void;
}

const selectClass = 'h-9 w-full rounded-md border border-input bg-background px-2 text-sm';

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
        step={props.step ?? '0.1'}
        value={Number(props.value.toFixed(4))}
        onChange={(event) => props.onChange(Number(event.target.value) || 0)}
      />
    </label>
  );
}

function SelectField<T extends string>(props: {
  label: string;
  value: T;
  options: readonly T[];
  onChange: (value: T) => void;
}) {
  const id = useId();
  return (
    <label htmlFor={id} className="block text-xs text-muted-foreground">
      {props.label}
      <select
        id={id}
        className={selectClass}
        value={props.value}
        onChange={(event) => props.onChange(event.target.value as T)}
      >
        {props.options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    </label>
  );
}

const EMISSION_FIELDS: Array<[keyof BlenderParticleSettings, string, string]> = [
  ['count', 'Number', '10'],
  ['frameStart', 'Frame start', '1'],
  ['frameEnd', 'Frame end', '1'],
  ['lifetime', 'Lifetime', '1'],
  ['lifetimeRandom', 'Lifetime random', '0.05'],
];
const VELOCITY_FIELDS: Array<[keyof BlenderParticleSettings, string]> = [
  ['velocityNormal', 'Normal'],
  ['velocityTangent', 'Tangent'],
  ['velocityObject', 'Object'],
  ['velocityRandom', 'Random'],
];
const PHYSICS_FIELDS: Array<[keyof BlenderParticleSettings, string]> = [
  ['mass', 'Mass'],
  ['drag', 'Drag'],
  ['damping', 'Damping'],
  ['brownian', 'Brownian'],
  ['gravityWeight', 'Gravity weight'],
  ['subframes', 'Subframes'],
];
const RENDER_FIELDS: Array<[keyof BlenderParticleSettings, string]> = [
  ['size', 'Size'],
  ['scaleRandom', 'Scale random'],
  ['rotation', 'Rotation'],
  ['materialSlot', 'Material slot'],
];
const CHILDREN_FIELDS: Array<[keyof BlenderParticleSettings, string]> = [
  ['childrenDisplay', 'Display count'],
  ['childrenRender', 'Render count'],
  ['clump', 'Clumping'],
  ['roughness', 'Roughness'],
  ['kinkAmount', 'Kink amount'],
  ['kinkFrequency', 'Kink frequency'],
];
const HAIR_FIELDS: Array<[keyof BlenderParticleSettings, string]> = [
  ['hairLength', 'Hair length'],
  ['hairSegments', 'Segments'],
  ['hairSteps', 'Steps'],
  ['rootRadius', 'Root radius'],
  ['tipRadius', 'Tip radius'],
  ['dynamicsMass', 'Dynamics mass'],
  ['dynamicsStiffness', 'Stiffness'],
  ['dynamicsDamping', 'Dynamics damping'],
  ['pinGoal', 'Pin goal'],
];

export function ParticleProperties({
  document,
  selected,
  frame,
  onFrameChange,
  onOperator,
}: Props) {
  const [activeId, setActiveId] = useState<string | null>(null);
  const systems = useMemo(
    () =>
      (document.particleSystems ?? []).filter(
        (system) => selected && system.objectId === selected.id,
      ),
    [document.particleSystems, selected],
  );
  const system = systems.find((candidate) => candidate.id === activeId) ?? systems[0] ?? null;
  const evaluation = useMemo(
    () => (system ? evaluateParticleSystem(document, system, frame) : null),
    [document, system, frame],
  );
  const frameId = useId();

  if (!selected) return null;
  const canEmit = Boolean(selected.mesh || selected.primitive);
  const update = (settings: Partial<BlenderParticleSettings>) => {
    if (system) onOperator('updateSettings', { systemId: system.id, settings });
  };
  const numberGrid = (fields: Array<[keyof BlenderParticleSettings, string, string?]>) =>
    system ? (
      <div className="grid grid-cols-3 gap-2">
        {fields.map(([key, label, step]) => (
          <NumberField
            key={key}
            label={label}
            step={step}
            value={system.settings[key] as number}
            onChange={(value) => update({ [key]: value })}
          />
        ))}
      </div>
    ) : null;

  return (
    <div className="space-y-2 border-t border-border p-3">
      <p className="text-xs font-medium text-muted-foreground">
        Particles &amp; Hair · {selected.name}
      </p>
      <div className="flex flex-wrap gap-1">
        <Button
          size="sm"
          variant="outline"
          disabled={!canEmit}
          onClick={() => onOperator('add', { objectId: selected.id, type: 'emitter' })}
        >
          Add emitter
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={!canEmit}
          onClick={() => onOperator('add', { objectId: selected.id, type: 'hair' })}
        >
          Add hair
        </Button>
        {system && (
          <>
            <Button
              size="sm"
              variant="outline"
              onClick={() => onOperator('duplicate', { systemId: system.id })}
            >
              Duplicate
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => onOperator('remove', { systemId: system.id })}
            >
              Remove
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => onOperator('toggleViewport', { systemId: system.id })}
            >
              {system.showViewport ? 'Hide viewport' : 'Show viewport'}
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => onOperator('toggleRender', { systemId: system.id })}
            >
              {system.showRender ? 'Hide render' : 'Show render'}
            </Button>
          </>
        )}
      </div>
      {!canEmit && (
        <p className="text-xs text-muted-foreground">
          Select a mesh or primitive object to add particle systems.
        </p>
      )}
      {systems.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {systems.map((candidate) => (
            <Button
              key={candidate.id}
              size="sm"
              variant={system?.id === candidate.id ? 'default' : 'outline'}
              onClick={() => setActiveId(candidate.id)}
            >
              {candidate.name} ({candidate.type})
            </Button>
          ))}
        </div>
      )}
      {system && evaluation && (
        <>
          <div className="grid grid-cols-3 gap-2">
            <SelectField
              label="Type"
              value={system.type}
              options={['emitter', 'hair'] as const}
              onChange={(type) => onOperator('setType', { systemId: system.id, type })}
            />
            <NumberField
              label="Seed"
              step="1"
              value={system.seed}
              onChange={(seed) => onOperator('setSeed', { systemId: system.id, seed })}
            />
            <label htmlFor={frameId} className="block text-xs text-muted-foreground">
              Frame
              <Input
                id={frameId}
                type="number"
                step="1"
                value={frame}
                onChange={(event) => onFrameChange(Number(event.target.value) || 0)}
              />
            </label>
          </div>
          <p className="text-xs text-muted-foreground">
            Frame {frame}: {evaluation.aliveCount} alive · {evaluation.bornCount} born ·{' '}
            {evaluation.deadCount} dead · {evaluation.childCount} children
            {system.type === 'hair' ? ` · ${evaluation.strandCount} strands` : ''}
            {evaluation.bounds
              ? ` · bounds ${evaluation.bounds.min.map((v) => v.toFixed(2)).join(',')} → ${evaluation.bounds.max.map((v) => v.toFixed(2)).join(',')}`
              : ''}
            {system.cache?.baked
              ? ` · baked ${system.cache.frameStart}–${system.cache.frameEnd}`
              : ''}
          </p>
          {evaluation.warnings.map((warning) => (
            <p key={warning} className="text-xs text-muted-foreground">
              {warning}
            </p>
          ))}
          <p className="text-xs font-medium text-muted-foreground">Emission</p>
          {numberGrid(EMISSION_FIELDS)}
          <div className="grid grid-cols-2 gap-2">
            <SelectField
              label="Emit from"
              value={system.settings.emitFrom}
              options={['faces', 'verts', 'volume'] as const}
              onChange={(emitFrom) => update({ emitFrom })}
            />
            <SelectField
              label="Distribution"
              value={system.settings.distribution}
              options={['jittered', 'random', 'grid'] as const}
              onChange={(distribution) => update({ distribution })}
            />
          </div>
          <p className="text-xs font-medium text-muted-foreground">Velocity</p>
          {numberGrid(VELOCITY_FIELDS)}
          <p className="text-xs font-medium text-muted-foreground">Physics</p>
          <SelectField
            label="Physics type"
            value={system.settings.physicsType}
            options={['newtonian', 'keyed', 'boids', 'fluid', 'none'] as const}
            onChange={(physicsType) => update({ physicsType })}
          />
          {numberGrid(PHYSICS_FIELDS)}
          <p className="text-xs font-medium text-muted-foreground">Render</p>
          <SelectField
            label="Render as"
            value={system.settings.renderType}
            options={['halo', 'line', 'path', 'object', 'collection', 'none'] as const}
            onChange={(renderType) => update({ renderType })}
          />
          {numberGrid(RENDER_FIELDS)}
          <p className="text-xs font-medium text-muted-foreground">Children</p>
          <div className="grid grid-cols-2 gap-2">
            <SelectField
              label="Children type"
              value={system.settings.childrenType}
              options={['none', 'simple', 'interpolated'] as const}
              onChange={(childrenType) => update({ childrenType })}
            />
            <SelectField
              label="Kink"
              value={system.settings.kink}
              options={['none', 'curl', 'radial', 'wave', 'braid', 'spiral'] as const}
              onChange={(kink) => update({ kink })}
            />
          </div>
          {numberGrid(CHILDREN_FIELDS)}
          {system.type === 'hair' && (
            <>
              <p className="text-xs font-medium text-muted-foreground">Hair &amp; dynamics</p>
              {numberGrid(HAIR_FIELDS)}
              <div className="flex flex-wrap gap-1">
                {(
                  [
                    ['comb', 0.2],
                    ['length', 0.25],
                    ['puff', 0.2],
                    ['cut', 0.5],
                    ['smooth', 0.5],
                  ] as const
                ).map(([brush, amount]) => (
                  <Button
                    key={brush}
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      onOperator('groom', {
                        systemId: system.id,
                        brush,
                        amount,
                        direction: [1, 0, 0],
                      })
                    }
                  >
                    {brush}
                  </Button>
                ))}
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => onOperator('clearGroom', { systemId: system.id })}
                >
                  Clear groom
                </Button>
              </div>
            </>
          )}
          <div className="flex flex-wrap gap-1">
            <Button
              size="sm"
              variant="outline"
              onClick={() => onOperator('bake', { systemId: system.id })}
            >
              Bake
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => onOperator('freeBake', { systemId: system.id })}
            >
              Free bake
            </Button>
            {system.type === 'hair' ? (
              <Button
                size="sm"
                variant="outline"
                onClick={() => onOperator('convertToCurves', { systemId: system.id, frame })}
              >
                Convert to curves
              </Button>
            ) : (
              <Button
                size="sm"
                variant="outline"
                onClick={() => onOperator('convertToPointCloud', { systemId: system.id, frame })}
              >
                Convert to point cloud
              </Button>
            )}
          </div>
        </>
      )}
    </div>
  );
}
