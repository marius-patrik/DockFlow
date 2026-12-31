import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { NumericInput } from '@dockflow/lib/components/NumericInput';
import { Button } from '@dockflow/lib/components/ui/button';
import { useId, useMemo, useState } from 'react';
import {
  ARMATURE_DISPLAYS,
  type ArmatureOperator,
  type ArmatureOperatorOptions,
  BONE_CONSTRAINT_TYPES,
  evaluateArmature,
  normalizeArmatures,
  SKIN_MODES,
} from '../../functions/armature';
import type {
  BlenderBoneConstraintType,
  BlenderObject,
  BlenderSceneDocument,
  BlenderSkinMode,
} from '../../functions/scene-types';

/** Rigging & Armature section (slice 30, §12): bones, collections,
 * pose, pose library, constraints, skinning + weight tools.
 * Edits run server-side through blender.armatureOperator; the
 * readout is the client echo of the same engine. */
interface Props {
  document: BlenderSceneDocument;
  selected: BlenderObject | null;
  onOperator: (operator: ArmatureOperator, options?: ArmatureOperatorOptions) => void;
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

export function ArmatureProperties({ document, selected, onOperator }: Props) {
  const [armatureId, setArmatureId] = useState('');
  const [boneId, setBoneId] = useState('');
  const [constraintType, setConstraintType] = useState<BlenderBoneConstraintType>('ik');
  const [skinMode, setSkinMode] = useState<BlenderSkinMode>('automatic');
  const armatures = useMemo(() => normalizeArmatures(structuredClone(document)), [document]);
  const armature = armatures.find((entry) => entry.id === armatureId) ?? armatures[0];
  const bone = armature?.bones.find((entry) => entry.id === boneId) ?? armature?.bones[0];
  const evaluation = useMemo(
    () => (armature ? evaluateArmature(structuredClone(armature)) : null),
    [armature],
  );
  const op = (operator: ArmatureOperator, options: ArmatureOperatorOptions = {}) =>
    onOperator(operator, {
      ...(armature ? { armatureId: armature.id } : {}),
      ...(bone ? { boneId: bone.id } : {}),
      ...options,
    });

  return (
    <div className="space-y-3 border-t border-border p-3">
      <p className="text-xs font-medium text-muted-foreground">Rigging &amp; Armature</p>
      <div className="flex gap-1">
        <Button
          size="sm"
          variant="outline"
          onClick={() => onOperator('addArmature', selected ? { objectId: selected.id } : {})}
        >
          Add armature
        </Button>
        {armature && (
          <Button size="sm" variant="outline" onClick={() => op('removeArmature')}>
            Remove
          </Button>
        )}
      </div>
      {armature && bone && (
        <>
          <ChoiceSelect
            className={selectClass}
            value={armature.id}
            onValueChange={(event) => setArmatureId(event)}
            aria-label="Armature"
          >
            {armatures.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.name} ({entry.bones.length} bones)
              </option>
            ))}
          </ChoiceSelect>
          <div className="grid grid-cols-3 gap-1">
            <ChoiceSelect
              className={selectClass}
              value={armature.displayType}
              onValueChange={(event) =>
                op('updateArmature', {
                  armature: { displayType: event as typeof armature.displayType },
                })
              }
              aria-label="Armature display"
            >
              {ARMATURE_DISPLAYS.map((display) => (
                <option key={display} value={display}>
                  {display}
                </option>
              ))}
            </ChoiceSelect>
            <Button
              size="sm"
              variant={armature.posePosition === 'rest' ? 'default' : 'outline'}
              onClick={() =>
                op('updateArmature', {
                  armature: { posePosition: armature.posePosition === 'rest' ? 'pose' : 'rest' },
                })
              }
            >
              {armature.posePosition === 'rest' ? 'Rest pose' : 'Pose position'}
            </Button>
            <Button size="sm" variant="outline" onClick={() => op('applyPoseAsRest')}>
              Apply as rest
            </Button>
          </div>
          <div className="max-h-40 space-y-0.5 overflow-y-auto">
            {armature.bones.map((entry) => {
              const depth = (() => {
                let count = 0;
                let cursor = entry;
                while (cursor.parentId && count < 32) {
                  const parent = armature.bones.find((b) => b.id === cursor.parentId);
                  if (!parent) break;
                  cursor = parent;
                  count++;
                }
                return count;
              })();
              return (
                <Button
                  variant="secondary"
                  size="sm"
                  key={entry.id}
                  type="button"
                  aria-pressed={entry.id === bone.id}
                  data-highlight-active={entry.id === bone.id || undefined}
                  className="block w-full truncate rounded px-1 py-0.5 text-start text-xs"
                  style={{ paddingInlineStart: `${4 + depth * 12}px` }}
                  onClick={() => setBoneId(entry.id)}
                >
                  {entry.name}
                  {entry.deform ? '' : ' (no deform)'}
                </Button>
              );
            })}
          </div>
          <div className="flex flex-wrap gap-1">
            <Button size="sm" variant="outline" onClick={() => op('addBone')}>
              Add
            </Button>
            <Button size="sm" variant="outline" onClick={() => op('extrudeBone')}>
              Extrude
            </Button>
            <Button size="sm" variant="outline" onClick={() => op('subdivideBone', { amount: 1 })}>
              Subdivide
            </Button>
            <Button size="sm" variant="outline" onClick={() => op('duplicateBone')}>
              Duplicate
            </Button>
            <Button size="sm" variant="outline" onClick={() => op('dissolveBone')}>
              Dissolve
            </Button>
            <Button size="sm" variant="outline" onClick={() => op('deleteBone')}>
              Delete
            </Button>
            <Button size="sm" variant="outline" onClick={() => op('symmetrize')}>
              Symmetrize
            </Button>
            <Button size="sm" variant="outline" onClick={() => op('autoNameLR')}>
              Auto-name L/R
            </Button>
          </div>
          <div className="grid grid-cols-3 gap-1">
            <NumberField
              label="Envelope"
              value={bone.envelopeDistance}
              step="0.05"
              onChange={(value) => op('updateBone', { bone: { envelopeDistance: value } })}
            />
            <NumberField
              label="B-bone segs"
              value={bone.bboneSegments}
              step="1"
              onChange={(value) => op('updateBone', { bone: { bboneSegments: value } })}
            />
            <NumberField
              label="Roll"
              value={bone.roll}
              step="0.1"
              onChange={(value) => op('updateBone', { bone: { roll: value } })}
            />
          </div>
          <div className="flex flex-wrap gap-1">
            <Button
              size="sm"
              variant={bone.deform ? 'default' : 'outline'}
              onClick={() => op('updateBone', { bone: { deform: !bone.deform } })}
            >
              Deform
            </Button>
            <Button
              size="sm"
              variant={bone.connected ? 'default' : 'outline'}
              onClick={() => op('updateBone', { bone: { connected: !bone.connected } })}
            >
              Connected
            </Button>
            <Button
              size="sm"
              variant={armature.showNames ? 'default' : 'outline'}
              onClick={() => op('updateArmature', { armature: { showNames: !armature.showNames } })}
            >
              Names
            </Button>
            <Button
              size="sm"
              variant={armature.inFront ? 'default' : 'outline'}
              onClick={() => op('updateArmature', { armature: { inFront: !armature.inFront } })}
            >
              In front
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">Pose rotation (rad)</p>
          <div className="grid grid-cols-3 gap-1">
            {(['X', 'Y', 'Z'] as const).map((axis, index) => (
              <NumberField
                key={axis}
                label={axis}
                value={bone.pose.rotation[index] ?? 0}
                step="0.1"
                onChange={(value) => {
                  const rotation: [number, number, number] = [...bone.pose.rotation];
                  rotation[index] = value;
                  op('setPose', { pose: { rotation } });
                }}
              />
            ))}
          </div>
          <div className="flex flex-wrap gap-1">
            <Button size="sm" variant="outline" onClick={() => op('clearPose', { tool: 'all' })}>
              Clear pose
            </Button>
            <Button size="sm" variant="outline" onClick={() => op('pastePoseFlipped')}>
              Paste flipped
            </Button>
            <Button size="sm" variant="outline" onClick={() => op('savePoseAsset')}>
              Save pose asset
            </Button>
            {armature.poseLibrary.map((asset) => (
              <Button
                key={asset.id}
                size="sm"
                variant="outline"
                onClick={() => op('applyPoseAsset', { poseAssetId: asset.id, blend: 1 })}
              >
                {asset.name}
              </Button>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">Collections</p>
          <div className="flex flex-wrap gap-1">
            <Button size="sm" variant="outline" onClick={() => op('addCollection')}>
              Add collection
            </Button>
            {armature.collections.map((collection) => (
              <span key={collection.id} className="flex gap-0.5">
                <Button
                  size="sm"
                  variant={bone.collections.includes(collection.id) ? 'default' : 'outline'}
                  onClick={() => op('assignCollection', { collectionId: collection.id })}
                >
                  {collection.name}
                </Button>
                <Button
                  size="sm"
                  variant={collection.solo ? 'default' : 'outline'}
                  onClick={() =>
                    op('updateCollection', {
                      collectionId: collection.id,
                      collection: { solo: !collection.solo },
                    })
                  }
                >
                  Solo
                </Button>
                <Button
                  size="sm"
                  variant={collection.hidden ? 'default' : 'outline'}
                  onClick={() =>
                    op('updateCollection', {
                      collectionId: collection.id,
                      collection: { hidden: !collection.hidden },
                    })
                  }
                >
                  Hide
                </Button>
              </span>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">Bone constraints</p>
          <div className="flex gap-1">
            <ChoiceSelect
              className={selectClass}
              value={constraintType}
              onValueChange={(event) => setConstraintType(event as BlenderBoneConstraintType)}
              aria-label="Bone constraint type"
            >
              {BONE_CONSTRAINT_TYPES.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </ChoiceSelect>
            <Button
              size="sm"
              variant="outline"
              onClick={() => op('addConstraint', { constraintType })}
            >
              Add
            </Button>
          </div>
          {bone.constraints.map((constraint) => (
            <div key={constraint.id} className="flex items-center gap-1 text-xs">
              <span className="min-w-0 flex-1 truncate">
                {constraint.type}
                {constraint.targetBone ? ` → ${constraint.targetBone}` : ''}
              </span>
              <Button
                size="sm"
                variant="outline"
                onClick={() => op('removeConstraint', { constraintId: constraint.id })}
              >
                Remove
              </Button>
            </div>
          ))}
          <p className="text-xs text-muted-foreground">
            Skinning{selected ? ` — ${selected.name}` : ''}
          </p>
          <div className="flex gap-1">
            <ChoiceSelect
              className={selectClass}
              value={skinMode}
              onValueChange={(event) => setSkinMode(event as BlenderSkinMode)}
              aria-label="Skin mode"
            >
              {SKIN_MODES.map((mode) => (
                <option key={mode} value={mode}>
                  {mode} weights
                </option>
              ))}
            </ChoiceSelect>
            <Button
              size="sm"
              variant="outline"
              disabled={!selected?.mesh}
              onClick={() => selected && op('skin', { objectId: selected.id, mode: skinMode })}
            >
              Skin selected
            </Button>
          </div>
          <div className="flex flex-wrap gap-1">
            {(
              [
                ['normalizeAll', 'Normalize all'],
                ['clean', 'Clean'],
                ['limitTotal', 'Limit total'],
                ['mirrorWeights', 'Mirror weights'],
                ['fixDeformBones', 'Fix deform'],
                ['removeUnused', 'Remove unused'],
              ] as const
            ).map(([tool, label]) => (
              <Button
                key={tool}
                size="sm"
                variant="outline"
                disabled={!selected?.mesh}
                onClick={() =>
                  selected &&
                  op('weightTool', {
                    objectId: selected.id,
                    tool,
                    amount: tool === 'limitTotal' ? 4 : 0.01,
                  })
                }
              >
                {label}
              </Button>
            ))}
          </div>
          {evaluation && (
            <div className="space-y-0.5 text-xs text-muted-foreground">
              {evaluation.bones.slice(0, 8).map((entry) => (
                <p key={entry.id} className="truncate">
                  {entry.name}: head [{entry.head.map((v) => v.toFixed(2)).join(', ')}] tail [
                  {entry.tail.map((v) => v.toFixed(2)).join(', ')}]
                </p>
              ))}
              {evaluation.warnings.slice(0, 4).map((warning) => (
                <p key={warning}>{warning}</p>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
