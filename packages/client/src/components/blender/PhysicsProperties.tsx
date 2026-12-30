import { useId, useMemo, useState } from 'react';
import { NumericInput } from '@/components/numeric-input';
import { Button } from '@/components/ui/button';
import { evaluatePhysics } from '@/lib/blender/evaluate-physics';
import { normalizePhysics } from '@/lib/blender/normalize-physics';
import {
  COLLISION_SHAPES,
  FORCE_FIELD_TYPES,
  PHYSICS_PRESETS,
  type PhysicsOperator,
  type PhysicsOperatorOptions,
  RIGID_CONSTRAINT_TYPES,
} from '@/lib/blender/physics';
import type {
  BlenderForceFieldType,
  BlenderObject,
  BlenderRigidConstraintType,
  BlenderSceneDocument,
} from '@/lib/blender/scene-types';

/** Physics & Simulation section (slice 29, §11): world settings,
 * rigid body for the selected object, force fields, constraints,
 * frame readout, bake. Edits run server-side through
 * blender.physicsOperator; the readout is the client echo of the
 * same engine. */
interface Props {
  document: BlenderSceneDocument;
  selected: BlenderObject | null;
  onOperator: (operator: PhysicsOperator, options?: PhysicsOperatorOptions) => void;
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
      <NumericInput
        id={id}
        step={Number(props.step ?? '0.1')}
        value={Number(props.value.toFixed(4))}
        onChange={props.onChange}
      />
    </label>
  );
}

export function PhysicsProperties({ document, selected, onOperator }: Props) {
  const [frame, setFrame] = useState(49);
  const [fieldType, setFieldType] = useState<BlenderForceFieldType>('wind');
  const [constraintType, setConstraintType] = useState<BlenderRigidConstraintType>('fixed');
  const [constraintTarget, setConstraintTarget] = useState('');
  const world = useMemo(() => normalizePhysics(structuredClone(document)), [document]);
  const body = world.bodies.find((candidate) => candidate.objectId === selected?.id);
  const evaluation = useMemo(
    () => (world.bodies.length ? evaluatePhysics(structuredClone(document), frame) : null),
    [document, frame, world.bodies.length],
  );
  const others = document.objects.filter((object) => object.id !== selected?.id);

  return (
    <div className="space-y-3 border-t border-border p-3">
      <p className="text-xs font-medium text-muted-foreground">Physics &amp; Simulation</p>
      <div className="grid grid-cols-3 gap-1">
        <NumberField
          label="Gravity Y"
          value={world.gravity[1]}
          onChange={(value) =>
            onOperator('updateWorld', {
              world: { gravity: [world.gravity[0], value, world.gravity[2]] },
            })
          }
        />
        <NumberField
          label="Steps/sec"
          value={world.stepsPerSecond}
          step="1"
          onChange={(value) => onOperator('updateWorld', { world: { stepsPerSecond: value } })}
        />
        <NumberField
          label="Time scale"
          value={world.timeScale}
          step="0.05"
          onChange={(value) => onOperator('updateWorld', { world: { timeScale: value } })}
        />
        <NumberField
          label="Frame start"
          value={world.frameStart}
          step="1"
          onChange={(value) => onOperator('updateWorld', { world: { frameStart: value } })}
        />
        <NumberField
          label="Frame end"
          value={world.frameEnd}
          step="1"
          onChange={(value) => onOperator('updateWorld', { world: { frameEnd: value } })}
        />
        <NumberField
          label="Solver iter."
          value={world.solverIterations}
          step="1"
          onChange={(value) => onOperator('updateWorld', { world: { solverIterations: value } })}
        />
      </div>
      {selected && !body && (
        <div className="flex gap-1">
          <Button size="sm" onClick={() => onOperator('addActive', { objectId: selected.id })}>
            Add active body
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => onOperator('addPassive', { objectId: selected.id })}
          >
            Add passive body
          </Button>
        </div>
      )}
      {selected && body && (
        <div className="space-y-2">
          <div className="flex items-center gap-1">
            <span className="text-xs">
              {selected.name}: {body.type} body
            </span>
            <Button
              size="sm"
              variant="outline"
              onClick={() => onOperator('removeBody', { objectId: selected.id })}
            >
              Remove
            </Button>
          </div>
          <div className="grid grid-cols-3 gap-1">
            <label className="block text-xs text-muted-foreground">
              Shape
              <select
                className={selectClass}
                value={body.shape}
                onChange={(event) =>
                  onOperator('updateBody', {
                    objectId: selected.id,
                    body: { shape: event.target.value as typeof body.shape },
                  })
                }
              >
                {COLLISION_SHAPES.map((shape) => (
                  <option key={shape} value={shape}>
                    {shape}
                  </option>
                ))}
              </select>
            </label>
            <NumberField
              label="Mass"
              value={body.mass}
              onChange={(value) =>
                onOperator('updateBody', { objectId: selected.id, body: { mass: value } })
              }
            />
            <NumberField
              label="Friction"
              value={body.friction}
              step="0.05"
              onChange={(value) =>
                onOperator('updateBody', { objectId: selected.id, body: { friction: value } })
              }
            />
            <NumberField
              label="Restitution"
              value={body.restitution}
              step="0.05"
              onChange={(value) =>
                onOperator('updateBody', { objectId: selected.id, body: { restitution: value } })
              }
            />
            <NumberField
              label="Lin. damping"
              value={body.linearDamping}
              step="0.01"
              onChange={(value) =>
                onOperator('updateBody', {
                  objectId: selected.id,
                  body: { linearDamping: value },
                })
              }
            />
            <NumberField
              label="Margin"
              value={body.collisionMargin}
              step="0.01"
              onChange={(value) =>
                onOperator('updateBody', {
                  objectId: selected.id,
                  body: { collisionMargin: value },
                })
              }
            />
          </div>
          <div className="flex flex-wrap gap-1">
            {Object.keys(PHYSICS_PRESETS).map((preset) => (
              <Button
                key={preset}
                size="sm"
                variant="outline"
                onClick={() => onOperator('applyPreset', { objectId: selected.id, preset })}
              >
                {preset}
              </Button>
            ))}
          </div>
        </div>
      )}
      {selected && (
        <div className="space-y-1">
          <p className="text-xs text-muted-foreground">Force fields ({world.fields.length})</p>
          {world.fields.map((field) => (
            <div key={field.id} className="flex items-center gap-1 text-xs">
              <span className="flex-1">
                {field.type} on {field.objectId} · strength {field.strength}
              </span>
              <NumberField
                label="Strength"
                value={field.strength}
                onChange={(value) =>
                  onOperator('updateField', { fieldId: field.id, field: { strength: value } })
                }
              />
              <Button
                size="sm"
                variant="outline"
                onClick={() => onOperator('removeField', { fieldId: field.id })}
              >
                Remove
              </Button>
            </div>
          ))}
          <div className="flex gap-1">
            <select
              className={selectClass}
              value={fieldType}
              aria-label="Force field type"
              onChange={(event) => setFieldType(event.target.value as BlenderForceFieldType)}
            >
              {FORCE_FIELD_TYPES.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
            <Button
              size="sm"
              onClick={() => onOperator('addField', { objectId: selected.id, fieldType })}
            >
              Add field
            </Button>
          </div>
        </div>
      )}
      {selected && others.length > 0 && (
        <div className="space-y-1">
          <p className="text-xs text-muted-foreground">Constraints ({world.constraints.length})</p>
          {world.constraints.map((constraint) => (
            <div key={constraint.id} className="flex items-center gap-1 text-xs">
              <span className="flex-1">
                {constraint.type}: {constraint.objectA} ↔ {constraint.objectB}
              </span>
              <Button
                size="sm"
                variant="outline"
                onClick={() => onOperator('removeConstraint', { constraintId: constraint.id })}
              >
                Remove
              </Button>
            </div>
          ))}
          <div className="flex gap-1">
            <select
              className={selectClass}
              value={constraintType}
              aria-label="Constraint type"
              onChange={(event) =>
                setConstraintType(event.target.value as BlenderRigidConstraintType)
              }
            >
              {RIGID_CONSTRAINT_TYPES.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
            <select
              className={selectClass}
              value={constraintTarget}
              aria-label="Constraint target"
              onChange={(event) => setConstraintTarget(event.target.value)}
            >
              <option value="">target…</option>
              {others.map((object) => (
                <option key={object.id} value={object.id}>
                  {object.name}
                </option>
              ))}
            </select>
            <Button
              size="sm"
              disabled={!constraintTarget}
              onClick={() =>
                onOperator('addConstraint', {
                  objectId: selected.id,
                  objectB: constraintTarget,
                  constraintType,
                })
              }
            >
              Add
            </Button>
          </div>
        </div>
      )}
      <div className="space-y-1">
        <div className="flex items-end gap-1">
          <NumberField label="Frame" value={frame} step="1" onChange={setFrame} />
          <Button size="sm" onClick={() => onOperator('bake')}>
            Bake
          </Button>
          <Button size="sm" variant="outline" onClick={() => onOperator('freeBake')}>
            Free bake
          </Button>
        </div>
        {world.cache?.baked && (
          <p className="text-xs text-muted-foreground">
            Baked {world.cache.frames.length} frames ({world.cache.frameStart}–
            {world.cache.frameEnd})
          </p>
        )}
        {evaluation?.bodies.map((state) => (
          <p key={state.objectId} className="text-xs text-muted-foreground">
            {state.objectId} @ [{state.position.map((value) => value.toFixed(2)).join(', ')}]
            {state.sleeping ? ' · sleeping' : ''}
          </p>
        ))}
        {evaluation?.warnings.map((warning) => (
          <p key={warning} className="text-xs text-muted-foreground">
            {warning}
          </p>
        ))}
      </div>
    </div>
  );
}
