import type {
  BlenderObject,
  BlenderSceneDocument,
} from '@dockflow/plugin-3d/functions/scene-types';
import { useMutation } from '@tanstack/react-query';
import type { Dispatch, SetStateAction } from 'react';
import { AnimationProperties } from '@/components/blender/AnimationProperties';
import { ArmatureProperties } from '@/components/blender/ArmatureProperties';
import { GeometryNodesProperties } from '@/components/blender/GeometryNodesProperties';
import { GreasePencilProperties } from '@/components/blender/GreasePencilProperties';
import { InputProperties } from '@/components/blender/InputProperties';
import { ParticleProperties } from '@/components/blender/ParticleProperties';
import { PerformanceProperties } from '@/components/blender/PerformanceProperties';
import { PhysicsProperties } from '@/components/blender/PhysicsProperties';
import { RenderProperties } from '@/components/blender/RenderProperties';
import { ScriptingProperties } from '@/components/blender/ScriptingProperties';
import { SequencerProperties } from '@/components/blender/SequencerProperties';
import { TrackingProperties } from '@/components/blender/TrackingProperties';
import { WorkspacesProperties } from '@/components/blender/WorkspacesProperties';
import { WorldLightProperties } from '@/components/blender/WorldLightProperties';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { useTRPC } from '@/lib/trpc';
import type { BlenderRunOperator } from './BlenderPanelTypes';

interface Props {
  document: BlenderSceneDocument;
  sceneId: number;
  selected: BlenderObject | null;
  runOperator: BlenderRunOperator;
  particleFrame: number;
  setParticleFrame: Dispatch<SetStateAction<number>>;
  restoreWorkspaceOnOpen: boolean;
  onRestoreWorkspaceOnOpenChange: (value: boolean) => void;
}

/** Scene-level properties column (world, render, physics, …), split
 * out of BlenderPanel's sidebar; owns its operator mutations. */
export function BlenderSceneProperties({
  document,
  sceneId,
  selected,
  runOperator,
  particleFrame,
  setParticleFrame,
  restoreWorkspaceOnOpen,
  onRestoreWorkspaceOnOpenChange,
}: Props) {
  const trpc = useTRPC();
  const worldOperator = useMutation(trpc.blender.worldOperator.mutationOptions());
  const lightTreeOperator = useMutation(trpc.blender.lightTreeOperator.mutationOptions());
  const geometryNodeOperator = useMutation(trpc.blender.geometryNodeOperator.mutationOptions());
  const particleOperator = useMutation(trpc.blender.particleOperator.mutationOptions());
  const physicsOperator = useMutation(trpc.blender.physicsOperator.mutationOptions());
  const armatureOperator = useMutation(trpc.blender.armatureOperator.mutationOptions());
  const animationOperator = useMutation(trpc.blender.animationOperator.mutationOptions());
  const greasePencilOperator = useMutation(trpc.blender.greasePencilOperator.mutationOptions());
  const renderOperator = useMutation(trpc.blender.renderOperator.mutationOptions());
  const sequencerOperator = useMutation(trpc.blender.sequencerOperator.mutationOptions());
  const trackingOperator = useMutation(trpc.blender.trackingOperator.mutationOptions());
  const scriptingOperator = useMutation(trpc.blender.scriptingOperator.mutationOptions());
  const workspacesOperator = useMutation(trpc.blender.workspacesOperator.mutationOptions());
  const inputOperator = useMutation(trpc.blender.inputOperator.mutationOptions());
  const performanceOperator = useMutation(trpc.blender.performanceOperator.mutationOptions());
  return (
    <>
      {sceneId !== null && document && (
        <div className="max-h-[45%] shrink-0 overflow-y-auto">
          <WorldLightProperties
            document={document}
            selected={selected}
            onWorldOperator={(operator, options) =>
              void runOperator(() =>
                worldOperator.mutateAsync({
                  sceneId,
                  operator,
                  ...(options?.worldId ? { worldId: options.worldId } : {}),
                  ...(options?.name ? { name: options.name } : {}),
                  ...(options?.color ? { color: options.color } : {}),
                  ...(options?.strength !== undefined ? { strength: options.strength } : {}),
                  ...(options?.useNodes !== undefined ? { useNodes: options.useNodes } : {}),
                  ...(options?.mist ? { mist: options.mist } : {}),
                  ...(options?.treeOperator && options.treeOperator !== 'reset'
                    ? { treeOperator: options.treeOperator }
                    : {}),
                  ...(options?.treeOptions ? { treeOptions: options.treeOptions } : {}),
                }),
              )
            }
            onLightTreeOperator={(operator, options) => {
              if (!selected) return;
              fireAndForget(
                'run blender operator: light tree operator',
                runOperator(() =>
                  lightTreeOperator.mutateAsync({
                    sceneId,
                    objectId: selected.id,
                    operator,
                    ...(options?.useNodes !== undefined ? { useNodes: options.useNodes } : {}),
                    ...(options && operator !== 'setUseNodes' && operator !== 'resetTree'
                      ? { treeOptions: options }
                      : {}),
                  }),
                ),
              );
            }}
          />
        </div>
      )}
      {sceneId !== null && document && (
        <div className="max-h-[45%] shrink-0 overflow-y-auto">
          <GeometryNodesProperties
            document={document}
            selected={selected}
            onOperator={(operator, options) =>
              void runOperator(() =>
                geometryNodeOperator.mutateAsync({
                  sceneId,
                  operator,
                  ...(options?.groupId ? { groupId: options.groupId } : {}),
                  ...(options?.name ? { name: options.name } : {}),
                  ...(options?.nodeId ? { nodeId: options.nodeId } : {}),
                  ...(options?.nodeType ? { nodeType: options.nodeType } : {}),
                  ...(options?.x !== undefined ? { x: options.x } : {}),
                  ...(options?.y !== undefined ? { y: options.y } : {}),
                  ...(options?.socket ? { socket: options.socket } : {}),
                  ...(options?.value !== undefined ? { value: options.value } : {}),
                  ...(options?.prop ? { prop: options.prop } : {}),
                  ...(options?.propValue !== undefined ? { propValue: options.propValue } : {}),
                  ...(options?.link ? { link: options.link } : {}),
                  ...(options?.linkId ? { linkId: options.linkId } : {}),
                  ...(options?.socketType ? { socketType: options.socketType } : {}),
                  ...(options?.direction ? { direction: options.direction } : {}),
                }),
              )
            }
          />
        </div>
      )}
      {sceneId !== null && document && selected && (
        <div className="max-h-[45%] shrink-0 overflow-y-auto">
          <ParticleProperties
            document={document}
            selected={selected}
            frame={particleFrame}
            onFrameChange={setParticleFrame}
            onOperator={(operator, options) =>
              void runOperator(() =>
                particleOperator.mutateAsync({
                  sceneId,
                  operator,
                  ...(options?.systemId ? { systemId: options.systemId } : {}),
                  ...(options?.objectId ? { objectId: options.objectId } : {}),
                  ...(options?.targetObjectIds ? { targetObjectIds: options.targetObjectIds } : {}),
                  ...(options?.name ? { name: options.name } : {}),
                  ...(options?.type ? { type: options.type } : {}),
                  ...(options?.seed !== undefined ? { seed: options.seed } : {}),
                  ...(options?.settings ? { settings: options.settings } : {}),
                  ...(options?.frame !== undefined ? { frame: options.frame } : {}),
                  ...(options?.brush ? { brush: options.brush } : {}),
                  ...(options?.amount !== undefined ? { amount: options.amount } : {}),
                  ...(options?.direction ? { direction: options.direction } : {}),
                  ...(options?.centre ? { centre: options.centre } : {}),
                  ...(options?.radius !== undefined ? { radius: options.radius } : {}),
                }),
              )
            }
          />
        </div>
      )}
      {sceneId !== null && document && selected && (
        <div className="max-h-[45%] shrink-0 overflow-y-auto">
          <PhysicsProperties
            document={document}
            selected={selected}
            onOperator={(operator, options) =>
              void runOperator(() =>
                physicsOperator.mutateAsync({
                  sceneId,
                  operator,
                  ...(options?.objectId ? { objectId: options.objectId } : {}),
                  ...(options?.objectB ? { objectB: options.objectB } : {}),
                  ...(options?.targetObjectIds ? { targetObjectIds: options.targetObjectIds } : {}),
                  ...(options?.bodyType ? { bodyType: options.bodyType } : {}),
                  ...(options?.fieldType ? { fieldType: options.fieldType } : {}),
                  ...(options?.constraintType ? { constraintType: options.constraintType } : {}),
                  ...(options?.fieldId ? { fieldId: options.fieldId } : {}),
                  ...(options?.constraintId ? { constraintId: options.constraintId } : {}),
                  ...(options?.preset ? { preset: options.preset } : {}),
                  ...(options?.body ? { body: options.body } : {}),
                  ...(options?.field ? { field: options.field } : {}),
                  ...(options?.constraint ? { constraint: options.constraint } : {}),
                  ...(options?.world ? { world: options.world } : {}),
                }),
              )
            }
          />
        </div>
      )}
      {sceneId !== null && document && (
        <div className="max-h-[45%] shrink-0 overflow-y-auto">
          <ArmatureProperties
            document={document}
            selected={selected}
            onOperator={(operator, options) =>
              void runOperator(() =>
                armatureOperator.mutateAsync({
                  sceneId,
                  operator,
                  ...(options?.armatureId ? { armatureId: options.armatureId } : {}),
                  ...(options?.boneId ? { boneId: options.boneId } : {}),
                  ...(options?.boneIds ? { boneIds: options.boneIds } : {}),
                  ...(options?.objectId ? { objectId: options.objectId } : {}),
                  ...(options?.name ? { name: options.name } : {}),
                  ...(options?.collectionId ? { collectionId: options.collectionId } : {}),
                  ...(options?.constraintId ? { constraintId: options.constraintId } : {}),
                  ...(options?.constraintType ? { constraintType: options.constraintType } : {}),
                  ...(options?.poseAssetId ? { poseAssetId: options.poseAssetId } : {}),
                  ...(options?.blend !== undefined ? { blend: options.blend } : {}),
                  ...(options?.mode ? { mode: options.mode } : {}),
                  ...(options?.tool ? { tool: options.tool } : {}),
                  ...(options?.amount !== undefined ? { amount: options.amount } : {}),
                  ...(options?.bone ? { bone: options.bone } : {}),
                  ...(options?.pose ? { pose: options.pose } : {}),
                  ...(options?.armature ? { armature: options.armature } : {}),
                  ...(options?.collection ? { collection: options.collection } : {}),
                  ...(options?.constraint ? { constraint: options.constraint } : {}),
                }),
              )
            }
          />
        </div>
      )}
      {sceneId !== null && document && (
        <div className="max-h-[45%] shrink-0 overflow-y-auto">
          <AnimationProperties
            document={document}
            selected={selected}
            onOperator={(operator, options) =>
              void runOperator(() =>
                animationOperator.mutateAsync({
                  sceneId,
                  operator,
                  ...(options?.objectId ? { objectId: options.objectId } : {}),
                  ...(options?.actionId ? { actionId: options.actionId } : {}),
                  ...(options?.curveId ? { curveId: options.curveId } : {}),
                  ...(options?.driverId ? { driverId: options.driverId } : {}),
                  ...(options?.trackId ? { trackId: options.trackId } : {}),
                  ...(options?.markerId ? { markerId: options.markerId } : {}),
                  ...(options?.shapeKeyId ? { shapeKeyId: options.shapeKeyId } : {}),
                  ...(options?.name ? { name: options.name } : {}),
                  ...(options?.frame !== undefined ? { frame: options.frame } : {}),
                  ...(options?.amount !== undefined ? { amount: options.amount } : {}),
                  ...(options?.keyingSetId ? { keyingSetId: options.keyingSetId } : {}),
                  ...(options?.dataPath ? { dataPath: options.dataPath } : {}),
                  ...(options?.arrayIndex !== undefined ? { arrayIndex: options.arrayIndex } : {}),
                  ...(options?.value !== undefined ? { value: options.value } : {}),
                  ...(options?.modifierType ? { modifierType: options.modifierType } : {}),
                  ...(options?.settings ? { settings: options.settings as never } : {}),
                  ...(options?.driver ? { driver: options.driver as never } : {}),
                  ...(options?.shapeKey ? { shapeKey: options.shapeKey } : {}),
                }),
              )
            }
          />
        </div>
      )}
      {sceneId !== null && document && (
        <div className="max-h-[45%] shrink-0 overflow-y-auto">
          <GreasePencilProperties
            document={document}
            onOperator={(operator, options) =>
              void runOperator(() =>
                greasePencilOperator.mutateAsync({
                  sceneId,
                  operator,
                  ...(options?.greasePencilId ? { greasePencilId: options.greasePencilId } : {}),
                  ...(options?.layerId ? { layerId: options.layerId } : {}),
                  ...(options?.materialId ? { materialId: options.materialId } : {}),
                  ...(options?.modifierId ? { modifierId: options.modifierId } : {}),
                  ...(options?.effectId ? { effectId: options.effectId } : {}),
                  ...(options?.name ? { name: options.name } : {}),
                  ...(options?.preset ? { preset: options.preset } : {}),
                  ...(options?.frame !== undefined ? { frame: options.frame } : {}),
                  ...(options?.amount !== undefined ? { amount: options.amount } : {}),
                  ...(options?.brush ? { brush: options.brush } : {}),
                  ...(options?.sculptBrush ? { sculptBrush: options.sculptBrush } : {}),
                  ...(options?.positions ? { positions: options.positions } : {}),
                  ...(options?.pressures ? { pressures: options.pressures } : {}),
                  ...(options?.position ? { position: options.position } : {}),
                  ...(options?.radius !== undefined ? { radius: options.radius } : {}),
                  ...(options?.strength !== undefined ? { strength: options.strength } : {}),
                  ...(options?.color ? { color: options.color } : {}),
                  ...(options?.blank !== undefined ? { blank: options.blank } : {}),
                  ...(options?.keyframeType ? { keyframeType: options.keyframeType } : {}),
                  ...(options?.modifierType ? { modifierType: options.modifierType } : {}),
                  ...(options?.effectType ? { effectType: options.effectType } : {}),
                  ...(options?.params ? { params: options.params } : {}),
                  ...(options?.svg ? { svg: options.svg } : {}),
                  ...(options?.layer ? { layer: options.layer as never } : {}),
                  ...(options?.material ? { material: options.material as never } : {}),
                  ...(options?.settings ? { settings: options.settings } : {}),
                  ...(options?.onionSkinning
                    ? { onionSkinning: options.onionSkinning as never }
                    : {}),
                  ...(options?.brushSettings ? { brushSettings: options.brushSettings } : {}),
                }),
              )
            }
          />
        </div>
      )}
      {sceneId !== null && document && (
        <div className="max-h-[45%] shrink-0 overflow-y-auto">
          <RenderProperties
            document={document}
            onOperator={(operator, options) =>
              void runOperator(() =>
                renderOperator.mutateAsync({
                  sceneId,
                  operator,
                  ...(options?.name ? { name: options.name } : {}),
                  ...(options?.frame !== undefined ? { frame: options.frame } : {}),
                  ...(options?.viewLayerId ? { viewLayerId: options.viewLayerId } : {}),
                  ...(options?.pass ? { pass: options.pass } : {}),
                  ...(options?.nodeId ? { nodeId: options.nodeId } : {}),
                  ...(options?.nodeType ? { nodeType: options.nodeType } : {}),
                  ...(options?.amount !== undefined ? { amount: options.amount } : {}),
                  ...(options?.settings ? { settings: options.settings } : {}),
                }),
              )
            }
          />
        </div>
      )}
      {sceneId !== null && document && (
        <div className="max-h-[45%] shrink-0 overflow-y-auto">
          <SequencerProperties
            document={document}
            onOperator={(operator, options) =>
              void runOperator(() =>
                sequencerOperator.mutateAsync({
                  sceneId,
                  operator,
                  ...(options?.stripId ? { stripId: options.stripId } : {}),
                  ...(options?.stripType ? { stripType: options.stripType } : {}),
                  ...(options?.effectType ? { effectType: options.effectType } : {}),
                  ...(options?.modifierType ? { modifierType: options.modifierType } : {}),
                  ...(options?.name ? { name: options.name } : {}),
                  ...(options?.frame !== undefined ? { frame: options.frame } : {}),
                  ...(options?.amount !== undefined ? { amount: options.amount } : {}),
                  ...(options?.channel !== undefined ? { channel: options.channel } : {}),
                  ...(options?.settings ? { settings: options.settings } : {}),
                  ...(options?.strip ? { strip: options.strip } : {}),
                }),
              )
            }
          />
        </div>
      )}
      {sceneId !== null && document && (
        <div className="max-h-[45%] shrink-0 overflow-y-auto">
          <TrackingProperties
            document={document}
            onOperator={(input) =>
              void runOperator(() =>
                trackingOperator.mutateAsync({
                  sceneId,
                  operator: input.operator as
                    | 'addTrack'
                    | 'deleteTrack'
                    | 'addMarker'
                    | 'clearTrackPath'
                    | 'copyTrack'
                    | 'joinTracks'
                    | 'averageTracks'
                    | 'filterTracks'
                    | 'refineTrack'
                    | 'solveCamera'
                    | 'setupScene'
                    | 'addMask'
                    | 'addMaskLayer'
                    | 'addMaskPoint'
                    | 'exportTracking',
                  ...(input.trackId ? { trackId: input.trackId } : {}),
                  ...(input.otherTrackId ? { otherTrackId: input.otherTrackId } : {}),
                  ...(input.maskId ? { maskId: input.maskId } : {}),
                  ...(input.layerId ? { layerId: input.layerId } : {}),
                  ...(input.name ? { name: input.name } : {}),
                  ...(input.frame !== undefined ? { frame: input.frame } : {}),
                  ...(input.x !== undefined ? { x: input.x } : {}),
                  ...(input.y !== undefined ? { y: input.y } : {}),
                  ...(input.maxError !== undefined ? { maxError: input.maxError } : {}),
                }),
              )
            }
          />
        </div>
      )}
      {sceneId !== null && document && (
        <div className="max-h-[45%] shrink-0 overflow-y-auto">
          <ScriptingProperties
            document={document}
            onOperator={(input) =>
              void runOperator(() =>
                scriptingOperator.mutateAsync({
                  sceneId,
                  operator: input.operator,
                  ...(input.textId ? { textId: input.textId } : {}),
                  ...(input.name ? { name: input.name } : {}),
                  ...(input.source !== undefined ? { source: input.source } : {}),
                  ...(input.template ? { template: input.template } : {}),
                  ...(input.find !== undefined ? { find: input.find } : {}),
                  ...(input.replace !== undefined ? { replace: input.replace } : {}),
                  ...(input.addonId ? { addonId: input.addonId } : {}),
                  ...(input.manifest ? { manifest: input.manifest } : {}),
                  ...(input.event ? { event: input.event } : {}),
                  ...(input.nodeOp ? { nodeOp: input.nodeOp } : {}),
                  ...(input.nodeId ? { nodeId: input.nodeId } : {}),
                  ...(input.expression ? { expression: input.expression } : {}),
                  ...(input.value !== undefined ? { value: input.value } : {}),
                }),
              )
            }
          />
        </div>
      )}
      {sceneId !== null && document && (
        <div className="max-h-[45%] shrink-0 overflow-y-auto">
          <WorkspacesProperties
            document={document}
            restoreWorkspaceOnOpen={restoreWorkspaceOnOpen}
            onRestoreWorkspaceOnOpenChange={onRestoreWorkspaceOnOpenChange}
            onOperator={(input) =>
              void runOperator(() =>
                workspacesOperator.mutateAsync({
                  sceneId,
                  operator: input.operator,
                  ...(input.workspaceId ? { workspaceId: input.workspaceId } : {}),
                  ...(input.areaId ? { areaId: input.areaId } : {}),
                  ...(input.otherAreaId ? { otherAreaId: input.otherAreaId } : {}),
                  ...(input.name ? { name: input.name } : {}),
                  ...(input.editorType ? { editorType: input.editorType } : {}),
                  ...(input.region ? { region: input.region } : {}),
                  ...(input.direction ? { direction: input.direction } : {}),
                  ...(input.tab ? { tab: input.tab } : {}),
                  ...(input.key ? { key: input.key } : {}),
                  ...(input.value !== undefined ? { value: input.value } : {}),
                  ...(input.source !== undefined ? { source: input.source } : {}),
                  ...(input.format ? { format: input.format } : {}),
                  ...(input.mode ? { mode: input.mode } : {}),
                  ...(input.pie ? { pie: input.pie } : {}),
                  ...(input.item ? { item: input.item } : {}),
                  ...(input.panelId ? { panelId: input.panelId } : {}),
                  ...(input.query ? { query: input.query } : {}),
                  ...(input.index !== undefined ? { index: input.index } : {}),
                }),
              )
            }
          />
        </div>
      )}
      {sceneId !== null && document && (
        <div className="max-h-[45%] shrink-0 overflow-y-auto">
          <InputProperties
            document={document}
            onOperator={(input) =>
              void runOperator(() =>
                inputOperator.mutateAsync({
                  sceneId,
                  operator: input.operator,
                  ...(input.bindingId ? { bindingId: input.bindingId } : {}),
                  ...(input.operatorId ? { operatorId: input.operatorId } : {}),
                  ...(input.label ? { label: input.label } : {}),
                  ...(input.context ? { context: input.context } : {}),
                  ...(input.chord ? { chord: input.chord } : {}),
                  ...(input.preset ? { preset: input.preset } : {}),
                  ...(input.key ? { key: input.key } : {}),
                  ...(input.value !== undefined ? { value: input.value } : {}),
                  ...(input.source !== undefined ? { source: input.source } : {}),
                  ...(input.color ? { color: input.color } : {}),
                }),
              )
            }
          />
        </div>
      )}
      {sceneId !== null && document && (
        <div className="max-h-[45%] shrink-0 overflow-y-auto">
          <PerformanceProperties
            document={document}
            onOperator={(input) =>
              void runOperator(() =>
                performanceOperator.mutateAsync({
                  sceneId,
                  operator: input.operator,
                  ...(input.key ? { key: input.key } : {}),
                  ...(input.value !== undefined ? { value: input.value } : {}),
                  ...(input.jobId ? { jobId: input.jobId } : {}),
                  ...(input.kind ? { kind: input.kind } : {}),
                  ...(input.label ? { label: input.label } : {}),
                  ...(input.priority !== undefined ? { priority: input.priority } : {}),
                  ...(input.progress !== undefined ? { progress: input.progress } : {}),
                }),
              )
            }
          />
        </div>
      )}
    </>
  );
}
