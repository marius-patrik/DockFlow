import type { PointCloudPreset } from '@dockflow/plugin-3d/functions/evaluate-point-cloud';
import type { VolumePreset } from '@dockflow/plugin-3d/functions/evaluate-volume';
import type { MeshOperator, meshStatistics } from '@dockflow/plugin-3d/functions/mesh-operators';
import type { PaintBrush, PaintMode } from '@dockflow/plugin-3d/functions/paint';
import type {
  BlenderMesh,
  BlenderObject,
  BlenderSceneDocument,
  EmptyDisplayType,
  LightType,
  MetaballElementType,
  PrimitiveKind,
} from '@dockflow/plugin-3d/functions/scene-types';
import { useMutation } from '@tanstack/react-query';
import { Box, Camera, Copy, Download, Lightbulb, Trash2, Upload, Volume2 } from 'lucide-react';
import type { Dispatch, RefObject, SetStateAction } from 'react';
import type {
  EditSelection,
  EditSelectMode,
  GizmoMode,
} from '@/components/blender/BlenderViewport';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { useToolbarContributions } from '@/lib/toolbar';
import { useTRPC } from '@/lib/trpc';
import type { BlenderAddObject, BlenderApplyScene, BlenderRunOperator } from './BlenderPanelTypes';

const PRIMITIVES: PrimitiveKind[] = ['cube', 'sphere', 'cylinder', 'cone', 'plane', 'torus'];

/** State + callbacks BlenderPanel hands to its toolbar hook. */
export interface BlenderToolbarContext {
  document: BlenderSceneDocument | null;
  selected: BlenderObject | null;
  selectedMesh: BlenderMesh | null;
  statistics: ReturnType<typeof meshStatistics> | null;
  sceneId: number | null;
  editMode: boolean;
  editSelectMode: EditSelectMode;
  editSelection: EditSelection;
  gizmoMode: GizmoMode;
  sculptMode: boolean;
  paintMode: PaintMode | null;
  rendererKind: 'webgpu' | 'webgl';
  extrudeDistance: number;
  insetThickness: number;
  knifeActive: boolean;
  fileRef: RefObject<HTMLInputElement | null>;
  setGizmoMode: Dispatch<SetStateAction<GizmoMode>>;
  setEditMode: Dispatch<SetStateAction<boolean>>;
  setEditSelectMode: Dispatch<SetStateAction<EditSelectMode>>;
  setEditSelection: Dispatch<SetStateAction<EditSelection>>;
  setSculptMode: Dispatch<SetStateAction<boolean>>;
  setPaintMode: Dispatch<SetStateAction<PaintMode | null>>;
  setPaintBrush: Dispatch<SetStateAction<PaintBrush>>;
  setKnifeActive: Dispatch<SetStateAction<boolean>>;
  setSelectedId: Dispatch<SetStateAction<string | null>>;
  setError: Dispatch<SetStateAction<string | null>>;
  add: BlenderAddObject;
  applyScene: BlenderApplyScene;
  cancelKnife: () => void;
  exportScene: () => Promise<void>;
  runBevel: () => void;
  runBevelVertices: () => void;
  runBisect: () => void;
  runLoopCut: () => void;
  runMeshOperator: (operator: MeshOperator) => void;
  runOperator: BlenderRunOperator;
  selectAllEdit: () => void;
}

/** Global-toolbar contributions for the Blender panel, split out of
 * BlenderPanel; behaviour identical, state arrives via context. */
export function useBlenderToolbar(ctx: BlenderToolbarContext) {
  const {
    document,
    selected,
    selectedMesh,
    statistics,
    sceneId,
    editMode,
    editSelectMode,
    editSelection,
    gizmoMode,
    sculptMode,
    paintMode,
    rendererKind,
    extrudeDistance,
    insetThickness,
    knifeActive,
    fileRef,
    setGizmoMode,
    setEditMode,
    setEditSelectMode,
    setEditSelection,
    setSculptMode,
    setPaintMode,
    setPaintBrush,
    setKnifeActive,
    setSelectedId,
    setError,
    add,
    applyScene,
    cancelKnife,
    exportScene,
    runBevel,
    runBevelVertices,
    runBisect,
    runLoopCut,
    runMeshOperator,
    runOperator,
    selectAllEdit,
  } = ctx;
  const trpc = useTRPC();
  const duplicateObject = useMutation(trpc.blender.duplicateObject.mutationOptions());
  const deleteObject = useMutation(trpc.blender.deleteObject.mutationOptions());
  useToolbarContributions('blender', {
    actions: [
      {
        id: 'blender.add',
        label: 'Add',
        icon: Box,
        submenu: [
          ...PRIMITIVES.map((primitive) => ({
            id: `blender.add.${primitive}`,
            label: primitive.replace(/^./, (c) => c.toUpperCase()),
            onSelect: () => add('primitive', primitive),
          })),
          ...(
            [
              ['bezier', 'Bézier Curve'],
              ['circle', 'Bézier Circle'],
              ['nurbs', 'NURBS Curve'],
              ['poly', 'Poly Curve'],
            ] as const
          ).map(([curvePreset, label]) => ({
            id: `blender.add.curve.${curvePreset}`,
            label,
            onSelect: () => add('curve', undefined, curvePreset),
          })),
          ...(['ball', 'capsule', 'plane', 'ellipsoid', 'cube'] as MetaballElementType[]).map(
            (metaballPreset) => ({
              id: `blender.add.metaball.${metaballPreset}`,
              label: `Metaball ${metaballPreset.replace(/^./, (c) => c.toUpperCase())}`,
              onSelect: () => add('metaball', undefined, undefined, metaballPreset),
            }),
          ),
          ...(
            [
              ['patch', 'NURBS Patch'],
              ['cylinder', 'NURBS Cylinder'],
              ['sphere', 'NURBS Sphere'],
              ['torus', 'NURBS Torus'],
            ] as const
          ).map(([surfacePreset, label]) => ({
            id: `blender.add.surface.${surfacePreset}`,
            label,
            onSelect: () => add('surface', undefined, undefined, undefined, surfacePreset),
          })),
          { id: 'blender.add.text', label: 'Text', onSelect: () => add('text') },
          { id: 'blender.add.lattice', label: 'Lattice', onSelect: () => add('lattice') },
          {
            id: 'blender.add.camera',
            label: 'Camera',
            icon: Camera,
            onSelect: () => add('camera'),
          },
          ...(['point', 'sun', 'spot', 'area'] as LightType[]).map((lightPreset) => ({
            id: `blender.add.light.${lightPreset}`,
            label: `${lightPreset.replace(/^./, (c) => c.toUpperCase())} Light`,
            icon: Lightbulb,
            onSelect: () => add('light', undefined, undefined, undefined, undefined, lightPreset),
          })),
          ...(
            [
              ['plainAxes', 'Empty Plain Axes'],
              ['arrows', 'Empty Arrows'],
              ['singleArrow', 'Empty Single Arrow'],
              ['circle', 'Empty Circle'],
              ['cube', 'Empty Cube'],
              ['sphere', 'Empty Sphere'],
              ['cone', 'Empty Cone'],
              ['image', 'Empty Image'],
            ] as Array<[EmptyDisplayType, string]>
          ).map(([emptyPreset, label]) => ({
            id: `blender.add.empty.${emptyPreset}`,
            label,
            onSelect: () =>
              add('empty', undefined, undefined, undefined, undefined, undefined, emptyPreset),
          })),
          {
            id: 'blender.add.speaker',
            label: 'Speaker',
            icon: Volume2,
            onSelect: () => add('speaker'),
          },
          ...(
            [
              ['smoke', 'Volume Smoke'],
              ['fog', 'Volume Fog'],
              ['cloud', 'Volume Cloud'],
              ['empty', 'Volume Empty'],
            ] as Array<[VolumePreset, string]>
          ).map(([volumePreset, label]) => ({
            id: `blender.add.volume.${volumePreset}`,
            label,
            onSelect: () =>
              add(
                'volume',
                undefined,
                undefined,
                undefined,
                undefined,
                undefined,
                undefined,
                volumePreset,
              ),
          })),
          ...(
            [
              ['sphere', 'Point Cloud Sphere'],
              ['grid', 'Point Cloud Grid'],
              ['box', 'Point Cloud Box'],
              ['helix', 'Point Cloud Helix'],
            ] as Array<[PointCloudPreset, string]>
          ).map(([pointCloudPreset, label]) => ({
            id: `blender.add.pointCloud.${pointCloudPreset}`,
            label,
            onSelect: () =>
              add(
                'pointCloud',
                undefined,
                undefined,
                undefined,
                undefined,
                undefined,
                undefined,
                undefined,
                pointCloudPreset,
              ),
          })),
        ],
      },
      {
        id: 'blender.gizmo',
        label: 'Transform',
        submenu: (['translate', 'rotate', 'scale'] as GizmoMode[]).map((mode) => ({
          id: `blender.gizmo.${mode}`,
          label: mode.replace(/^./, (c) => c.toUpperCase()),
          checked: gizmoMode === mode,
          onSelect: () => setGizmoMode(mode),
        })),
      },
      {
        id: 'blender.mode',
        label: paintMode
          ? paintMode === 'weight'
            ? 'Weight Paint'
            : 'Vertex Paint'
          : sculptMode
            ? 'Sculpt Mode'
            : editMode
              ? 'Edit Mode'
              : 'Object Mode',
        submenu: [
          {
            id: 'blender.mode.object',
            label: 'Object Mode',
            checked: !editMode && !sculptMode && !paintMode,
            onSelect: () => {
              setEditMode(false);
              setSculptMode(false);
              setPaintMode(null);
            },
          },
          {
            id: 'blender.mode.edit',
            label: 'Edit Mode',
            checked: editMode,
            disabled: !selectedMesh,
            onSelect: () => {
              setEditMode(true);
              setSculptMode(false);
              setPaintMode(null);
            },
          },
          {
            id: 'blender.mode.sculpt',
            label: 'Sculpt Mode',
            checked: sculptMode,
            disabled: !selectedMesh,
            onSelect: () => {
              setSculptMode(true);
              setEditMode(false);
              setPaintMode(null);
            },
          },
          ...(['vertex', 'weight'] as PaintMode[]).map((mode) => ({
            id: `blender.mode.${mode}Paint`,
            label: mode === 'weight' ? 'Weight Paint' : 'Vertex Paint',
            checked: paintMode === mode,
            disabled: !selectedMesh,
            onSelect: () => {
              setPaintMode(mode);
              setPaintBrush((brush) => ({ ...brush, mode }));
              setSculptMode(false);
              setEditMode(false);
            },
          })),
          ...(['vertex', 'edge', 'face'] as EditSelectMode[]).map((mode) => ({
            id: `blender.select.${mode}`,
            label: `Select ${mode}`,
            checked: editMode && editSelectMode === mode,
            onSelect: () => {
              setEditMode(true);
              setSculptMode(false);
              setPaintMode(null);
              setEditSelectMode(mode);
            },
          })),
        ],
      },
      {
        id: 'blender.mesh',
        label: 'Mesh',
        disabled: !editMode || !selectedMesh,
        submenu: [
          {
            id: 'blender.mesh.extrude',
            label: 'Extrude Faces',
            disabled: editSelection.faces.length === 0,
            onSelect: () =>
              runMeshOperator({
                type: 'extrudeFaces',
                faceIndices: editSelection.faces,
                distance: extrudeDistance,
              }),
          },
          {
            id: 'blender.mesh.extrudeIndividual',
            label: 'Extrude Individual Faces',
            disabled: editSelection.faces.length === 0,
            onSelect: () =>
              runMeshOperator({
                type: 'extrudeFaces',
                faceIndices: editSelection.faces,
                distance: extrudeDistance,
                individual: true,
              }),
          },
          {
            id: 'blender.mesh.inset',
            label: 'Inset Faces',
            disabled: editSelection.faces.length === 0,
            onSelect: () =>
              runMeshOperator({
                type: 'insetFaces',
                faceIndices: editSelection.faces,
                thickness: insetThickness,
              }),
          },
          {
            id: 'blender.mesh.subdivide',
            label: 'Subdivide',
            onSelect: () =>
              runMeshOperator({
                type: 'subdivide',
                ...(editSelection.faces.length > 0 ? { faceIndices: editSelection.faces } : {}),
              }),
          },
          {
            id: 'blender.mesh.poke',
            label: 'Poke Faces',
            disabled: editSelection.faces.length === 0,
            onSelect: () =>
              runMeshOperator({ type: 'pokeFaces', faceIndices: editSelection.faces }),
          },
          {
            id: 'blender.mesh.triangulate',
            label: 'Triangulate',
            onSelect: () =>
              runMeshOperator({
                type: 'triangulate',
                ...(editSelection.faces.length > 0 ? { faceIndices: editSelection.faces } : {}),
              }),
          },
          {
            id: 'blender.mesh.bridge',
            label: 'Bridge Faces',
            disabled: editSelection.faces.length !== 2,
            onSelect: () =>
              runMeshOperator({
                type: 'bridgeFaces',
                faceA: editSelection.faces[0] as number,
                faceB: editSelection.faces[1] as number,
              }),
          },
          {
            id: 'blender.mesh.bevel',
            label: 'Bevel Edges (Ctrl+B)',
            disabled: editSelection.edges.length === 0,
            onSelect: runBevel,
          },
          {
            id: 'blender.mesh.bevelVertices',
            label: 'Bevel Vertices (Ctrl+Shift+B)',
            disabled: editSelection.vertices.length === 0,
            onSelect: runBevelVertices,
          },
          {
            id: 'blender.mesh.bisect',
            label: 'Bisect (plane cut)',
            onSelect: runBisect,
          },
          {
            id: 'blender.mesh.knife',
            label: 'Knife (K)',
            checked: knifeActive,
            onSelect: () => (knifeActive ? cancelKnife() : setKnifeActive(true)),
          },
          {
            id: 'blender.mesh.loopCut',
            label: 'Loop Cut and Slide (Ctrl+R)',
            disabled: editSelection.edges.length === 0,
            onSelect: runLoopCut,
          },
          {
            id: 'blender.mesh.smooth',
            label: 'Smooth Vertices',
            onSelect: () =>
              runMeshOperator({
                type: 'smoothVertices',
                ...(editSelection.vertices.length > 0
                  ? { vertexIndices: editSelection.vertices }
                  : {}),
                factor: 0.5,
                repeat: 1,
              }),
          },
          {
            id: 'blender.mesh.mirrorX',
            label: 'Mirror X',
            onSelect: () => runMeshOperator({ type: 'mirror', axis: 0 }),
          },
          {
            id: 'blender.mesh.merge',
            label: 'Merge by Distance',
            onSelect: () => runMeshOperator({ type: 'mergeByDistance', threshold: 0.001 }),
          },
          {
            id: 'blender.mesh.recalculate',
            label: 'Recalculate Normals',
            onSelect: () => runMeshOperator({ type: 'recalculateNormals' }),
          },
          {
            id: 'blender.mesh.flip',
            label: 'Flip Normals',
            onSelect: () =>
              runMeshOperator({
                type: 'flipNormals',
                ...(editSelection.faces.length > 0 ? { faceIndices: editSelection.faces } : {}),
              }),
          },
          {
            id: 'blender.mesh.shadeSmooth',
            label: 'Shade Smooth',
            checked: !!selectedMesh?.shadeSmooth,
            onSelect: () =>
              runMeshOperator({ type: 'shadeSmooth', smooth: !selectedMesh?.shadeSmooth }),
          },
          {
            id: 'blender.mesh.deleteFaces',
            label: 'Delete Faces',
            destructive: true,
            disabled: editSelection.faces.length === 0,
            onSelect: () =>
              runMeshOperator({ type: 'deleteFaces', faceIndices: editSelection.faces }),
          },
          {
            id: 'blender.mesh.deleteVertices',
            label: 'Delete Vertices',
            destructive: true,
            disabled: editSelection.vertices.length === 0,
            onSelect: () =>
              runMeshOperator({
                type: 'deleteVertices',
                vertexIndices: editSelection.vertices,
              }),
          },
          {
            id: 'blender.mesh.selectAll',
            label: 'Select All',
            onSelect: selectAllEdit,
          },
          {
            id: 'blender.mesh.selectNone',
            label: 'Select None',
            onSelect: () => setEditSelection({ vertices: [], edges: [], faces: [] }),
          },
        ],
      },
      {
        id: 'blender.duplicate',
        label: 'Duplicate',
        icon: Copy,
        disabled: !selected || sceneId === null,
        onSelect: () =>
          sceneId !== null &&
          selected &&
          void runOperator(() => duplicateObject.mutateAsync({ sceneId, objectId: selected.id })),
      },
      {
        id: 'blender.delete',
        label: 'Delete',
        icon: Trash2,
        destructive: true,
        disabled: !selected || sceneId === null,
        onSelect: () => {
          if (sceneId === null || !selected) return;
          fireAndForget(
            'delete blender object',
            (async () => {
              try {
                applyScene(await deleteObject.mutateAsync({ sceneId, objectId: selected.id }));
                setSelectedId(null);
              } catch (e) {
                setError(e instanceof Error ? e.message : 'Delete failed');
              }
            })(),
          );
        },
      },
      {
        id: 'blender.import',
        label: 'Import glTF',
        icon: Upload,
        onSelect: () => fileRef.current?.click(),
      },
      {
        id: 'blender.export',
        label: 'Export glTF',
        icon: Download,
        onSelect: () => void exportScene(),
      },
    ],
    status: [
      {
        id: 'blender.status',
        label:
          editMode && statistics
            ? `${statistics.vertices} verts · ${statistics.edges} edges · ${statistics.faces} faces · ${rendererKind === 'webgpu' ? 'WebGPU' : 'WebGL fallback'}`
            : `${document?.objects.length ?? 0} objects · ${rendererKind === 'webgpu' ? 'WebGPU' : 'WebGL fallback'}`,
      },
    ],
  });
}
