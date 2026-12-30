import type {
  ThreeDApi,
  ThreeDMutationProcedure,
  ThreeDQueryProcedure,
} from '@dockflow/plugin-3d/components/3d-host/3d-host-types';
import { registerThreeDHost } from '@dockflow/plugin-3d/components/3d-host/register-3d-host';
import { useMemo } from 'react';
import { useSession } from '@/lib/auth-client';
import { type RouterOutputs, useTRPC } from '@/lib/trpc';
import './register-shell-host';

/**
 * Register the client shell as the 3D plugin's host (session, tRPC
 * blender API): the Blender panel lives in @dockflow/plugin-3d and
 * imports @dockflow/lib directly, never the client. Imported by the
 * panel registry before the plugin module, so registration happens
 * before it renders.
 *
 * The adapters below hand the plugin the real tRPC procedures, so
 * queryOptions/mutationOptions keep the shell's cache keys. The
 * compile-time check asserts every declared procedure name against
 * the real router's blender namespace, so router drift fails
 * typecheck here instead of at runtime. Answers are the engines'
 * own shapes; the plugin declares the fields it reads, so the
 * adapters cast each procedure once.
 */
type Blender = RouterOutputs['blender'];
type Declared = ThreeDApi['blender'];

// Every declared procedure exists on the router.
type NamesCheck<DeclaredNs, RouterNs> = keyof DeclaredNs extends keyof RouterNs ? true : never;
const procedureChecks: [NamesCheck<Declared, Blender>] = [true];

// Referenced so the checks above are never tree-shaken out of typecheck.
void procedureChecks;

function query<I, O>(procedure: unknown): ThreeDQueryProcedure<I, O> {
  return procedure as ThreeDQueryProcedure<I, O>;
}

function mutation<I, O>(procedure: unknown): ThreeDMutationProcedure<I, O> {
  return procedure as ThreeDMutationProcedure<I, O>;
}

registerThreeDHost({
  useSession: () => {
    const { data, isPending } = useSession();
    return { data: data ?? null, isPending };
  },
  useThreeDApi: () => {
    const trpc = useTRPC();
    return useMemo<ThreeDApi>(
      () => ({
        blender: {
          addConstraint: mutation(trpc.blender.addConstraint),
          addModifier: mutation(trpc.blender.addModifier),
          addObject: mutation(trpc.blender.addObject),
          animationOperator: mutation(trpc.blender.animationOperator),
          applyModifier: mutation(trpc.blender.applyModifier),
          armatureOperator: mutation(trpc.blender.armatureOperator),
          bake: mutation(trpc.blender.bake),
          bakeAll: mutation(trpc.blender.bakeAll),
          brushAssetDelete: mutation(trpc.blender.brushAssetDelete),
          brushAssetSave: mutation(trpc.blender.brushAssetSave),
          convertTextToCurve: mutation(trpc.blender.convertTextToCurve),
          convertToMesh: mutation(trpc.blender.convertToMesh),
          create: mutation(trpc.blender.create),
          curveOperator: mutation(trpc.blender.curveOperator),
          deleteObject: mutation(trpc.blender.deleteObject),
          duplicateModifier: mutation(trpc.blender.duplicateModifier),
          duplicateObject: mutation(trpc.blender.duplicateObject),
          exportGltf: query(trpc.blender.exportGltf),
          geometryNodeOperator: mutation(trpc.blender.geometryNodeOperator),
          get: query(trpc.blender.get),
          greasePencilOperator: mutation(trpc.blender.greasePencilOperator),
          imageCreate: mutation(trpc.blender.imageCreate),
          imageOperator: mutation(trpc.blender.imageOperator),
          imageUpdate: mutation(trpc.blender.imageUpdate),
          imageUpload: mutation(trpc.blender.imageUpload),
          importGltf: mutation(trpc.blender.importGltf),
          inputOperator: mutation(trpc.blender.inputOperator),
          latticeOperator: mutation(trpc.blender.latticeOperator),
          lightTreeOperator: mutation(trpc.blender.lightTreeOperator),
          list: query(trpc.blender.list),
          materialAssignFaces: mutation(trpc.blender.materialAssignFaces),
          materialCreate: mutation(trpc.blender.materialCreate),
          materialNodeOperator: mutation(trpc.blender.materialNodeOperator),
          materialOperator: mutation(trpc.blender.materialOperator),
          materialSlot: mutation(trpc.blender.materialSlot),
          materialUpdate: mutation(trpc.blender.materialUpdate),
          meshOperator: mutation(trpc.blender.meshOperator),
          metaballOperator: mutation(trpc.blender.metaballOperator),
          moveConstraint: mutation(trpc.blender.moveConstraint),
          moveModifier: mutation(trpc.blender.moveModifier),
          nodeGroupOperator: mutation(trpc.blender.nodeGroupOperator),
          paintOperator: mutation(trpc.blender.paintOperator),
          paintSlotOperator: mutation(trpc.blender.paintSlotOperator),
          paintStroke: mutation(trpc.blender.paintStroke),
          particleOperator: mutation(trpc.blender.particleOperator),
          performanceOperator: mutation(trpc.blender.performanceOperator),
          physicsOperator: mutation(trpc.blender.physicsOperator),
          pointCloudOperator: mutation(trpc.blender.pointCloudOperator),
          removeConstraint: mutation(trpc.blender.removeConstraint),
          removeModifier: mutation(trpc.blender.removeModifier),
          renderOperator: mutation(trpc.blender.renderOperator),
          save: mutation(trpc.blender.save),
          scriptingOperator: mutation(trpc.blender.scriptingOperator),
          sculptFaceSetOperator: mutation(trpc.blender.sculptFaceSetOperator),
          sculptFilter: mutation(trpc.blender.sculptFilter),
          sculptHide: mutation(trpc.blender.sculptHide),
          sculptMaskBy: mutation(trpc.blender.sculptMaskBy),
          sculptMaskOperator: mutation(trpc.blender.sculptMaskOperator),
          sculptMultires: mutation(trpc.blender.sculptMultires),
          sculptRemesh: mutation(trpc.blender.sculptRemesh),
          sculptStroke: mutation(trpc.blender.sculptStroke),
          sculptTrim: mutation(trpc.blender.sculptTrim),
          sequencerOperator: mutation(trpc.blender.sequencerOperator),
          surfaceOperator: mutation(trpc.blender.surfaceOperator),
          textFonts: query(trpc.blender.textFonts),
          texturePaintStroke: mutation(trpc.blender.texturePaintStroke),
          trackingOperator: mutation(trpc.blender.trackingOperator),
          updateCamera: mutation(trpc.blender.updateCamera),
          updateConstraint: mutation(trpc.blender.updateConstraint),
          updateCurve: mutation(trpc.blender.updateCurve),
          updateEmpty: mutation(trpc.blender.updateEmpty),
          updateLattice: mutation(trpc.blender.updateLattice),
          updateLight: mutation(trpc.blender.updateLight),
          updateMetaball: mutation(trpc.blender.updateMetaball),
          updateModifier: mutation(trpc.blender.updateModifier),
          updatePointCloud: mutation(trpc.blender.updatePointCloud),
          updateSpeaker: mutation(trpc.blender.updateSpeaker),
          updateSurface: mutation(trpc.blender.updateSurface),
          updateText: mutation(trpc.blender.updateText),
          updateVolume: mutation(trpc.blender.updateVolume),
          uvMap: mutation(trpc.blender.uvMap),
          uvOperator: mutation(trpc.blender.uvOperator),
          uvSeams: mutation(trpc.blender.uvSeams),
          uvUnwrap: mutation(trpc.blender.uvUnwrap),
          vertexGroup: mutation(trpc.blender.vertexGroup),
          volumeOperator: mutation(trpc.blender.volumeOperator),
          workspacesOperator: mutation(trpc.blender.workspacesOperator),
          worldOperator: mutation(trpc.blender.worldOperator),
        },
      }),
      [trpc],
    );
  },
});
