import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { cn } from 'cn';
import {
  Box,
  Camera,
  Copy,
  Download,
  Eye,
  EyeOff,
  Lightbulb,
  Trash2,
  Upload,
  Volume2,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { AnimationProperties } from '@/components/blender/AnimationProperties';
import { ArmatureProperties } from '@/components/blender/ArmatureProperties';
import {
  BlenderViewport,
  displayMesh,
  type EditSelection,
  type EditSelectMode,
  type GizmoMode,
} from '@/components/blender/BlenderViewport';
import { CurveProperties } from '@/components/blender/CurveProperties';
import { EditModeSidebar } from '@/components/blender/EditModeSidebar';
import { GeometryNodesProperties } from '@/components/blender/GeometryNodesProperties';
import { GreasePencilProperties } from '@/components/blender/GreasePencilProperties';
import { InputProperties } from '@/components/blender/InputProperties';
import { LatticeProperties } from '@/components/blender/LatticeProperties';
import { MaterialProperties } from '@/components/blender/MaterialProperties';
import { MetaballProperties } from '@/components/blender/MetaballProperties';
import { ModifierConstraintStack } from '@/components/blender/ModifierConstraintStack';
import { PaintProperties } from '@/components/blender/PaintProperties';
import { ParticleProperties } from '@/components/blender/ParticleProperties';
import { PhysicsProperties } from '@/components/blender/PhysicsProperties';
import { PointCloudProperties } from '@/components/blender/PointCloudProperties';
import { RenderProperties } from '@/components/blender/RenderProperties';
import { SceneObjectProperties } from '@/components/blender/SceneObjectProperties';
import { ScriptingProperties } from '@/components/blender/ScriptingProperties';
import { SculptProperties } from '@/components/blender/SculptProperties';
import { SequencerProperties } from '@/components/blender/SequencerProperties';
import { SurfaceProperties } from '@/components/blender/SurfaceProperties';
import { TextProperties } from '@/components/blender/TextProperties';
import { TrackingProperties } from '@/components/blender/TrackingProperties';
import { UvProperties } from '@/components/blender/UvProperties';
import { VolumeProperties } from '@/components/blender/VolumeProperties';
import { WorkspacesProperties } from '@/components/blender/WorkspacesProperties';
import { WorldLightProperties } from '@/components/blender/WorldLightProperties';
import { ColorPicker } from '@/components/ColorPicker';
import { NumericInput } from '@/components/NumericInput';
import { PanelSidebar } from '@/components/PanelSidebar';
import { PanelError, PanelLoading, SignInRequired } from '@/components/PanelStates';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useSession } from '@/lib/auth-client';
import {
  type BrushAsset,
  builtinBrushAssets,
  normalizeBrushAssets,
} from '@/lib/blender/brush-assets';
import { metaballFamily } from '@/lib/blender/evaluate-metaball';
import type { PointCloudPreset } from '@/lib/blender/evaluate-point-cloud';
import type { SurfacePreset } from '@/lib/blender/evaluate-surface';
import type { VolumePreset } from '@/lib/blender/evaluate-volume';
import { type MeshOperator, meshEdges, meshStatistics } from '@/lib/blender/mesh-operators';
import { defaultPaintBrush, type PaintBrush, type PaintMode } from '@/lib/blender/paint';
import type {
  BlenderObject,
  BlenderSceneDocument,
  EmptyDisplayType,
  LightType,
  MetaballElementType,
  PrimitiveKind,
  Vec3,
} from '@/lib/blender/scene-types';
import { defaultSculptBrush, type SculptBrush } from '@/lib/blender/sculpt';
import { useToolbarContributions } from '@/lib/toolbar';
import { useTRPC } from '@/lib/trpc';

const PRIMITIVES: PrimitiveKind[] = ['cube', 'sphere', 'cylinder', 'cone', 'plane', 'torus'];

/** Blender editor panel (slice 1): WebGPU viewport, outliner, properties,
 * object operators, glTF import/export. Tools live in the global
 * toolbar; outliner/properties are the panel's own sidebar. */
export function BlenderPanel() {
  const { data: session, isPending } = useSession();
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [sceneId, setSceneId] = useState<number | null>(null);
  const [document, setDocument] = useState<BlenderSceneDocument | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [gizmoMode, setGizmoMode] = useState<GizmoMode>('translate');
  const [editMode, setEditMode] = useState(false);
  const [sculptMode, setSculptMode] = useState(false);
  const [sculptBrush, setSculptBrush] = useState<SculptBrush>(() => defaultSculptBrush());
  const [paintMode, setPaintMode] = useState<PaintMode | null>(null);
  const [paintBrush, setPaintBrush] = useState<PaintBrush>(() => defaultPaintBrush());
  // F / Shift+F modal brush sizing (slice 19): mouse X adjusts,
  // click/Enter confirms, Esc restores the start value.
  const [brushModal, setBrushModal] = useState<{
    kind: 'radius' | 'strength';
    startX: number;
    startValue: number;
  } | null>(null);
  const [editSelectMode, setEditSelectMode] = useState<EditSelectMode>('face');
  const [editSelection, setEditSelection] = useState<EditSelection>({
    vertices: [],
    edges: [],
    faces: [],
  });
  const [extrudeDistance, setExtrudeDistance] = useState(0.5);
  const [insetThickness, setInsetThickness] = useState(0.1);
  const [proportionalRadius, setProportionalRadius] = useState(0);
  const [bevelWidth, setBevelWidth] = useState(0.1);
  const [bevelSegments, setBevelSegments] = useState(2);
  const [loopCuts, setLoopCuts] = useState(1);
  const [loopFactor, setLoopFactor] = useState(0.5);
  const [loopSmoothness, setLoopSmoothness] = useState(0);
  const [loopEven, setLoopEven] = useState(false);
  const [loopFlipped, setLoopFlipped] = useState(false);
  const [bisectAxis, setBisectAxis] = useState<0 | 1 | 2>(0);
  const [bisectOffset, setBisectOffset] = useState(0);
  const [bisectClear, setBisectClear] = useState<'none' | 'inner' | 'outer'>('outer');
  const [knifeActive, setKnifeActive] = useState(false);
  const [knifePoints, setKnifePoints] = useState<Vec3[]>([]);
  const [knifeViewDirection, setKnifeViewDirection] = useState<Vec3 | null>(null);
  const [knifeCutThrough, setKnifeCutThrough] = useState(false);
  const [knifeSnap, setKnifeSnap] = useState<'none' | 'vertex' | 'midpoint'>('none');
  const [knifeAngleSnap, setKnifeAngleSnap] = useState(false);
  const [knifeAxis, setKnifeAxis] = useState<0 | 1 | 2 | null>(null);
  const [rendererKind, setRendererKind] = useState<'webgpu' | 'webgl'>('webgpu');
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const saveTimer = useRef<number | null>(null);
  const baseUpdatedAt = useRef<string | undefined>(undefined);

  const list = useQuery({ ...trpc.blender.list.queryOptions(), enabled: !!session });
  const create = useMutation(trpc.blender.create.mutationOptions());
  const save = useMutation(trpc.blender.save.mutationOptions());
  const addObject = useMutation(trpc.blender.addObject.mutationOptions());
  const duplicateObject = useMutation(trpc.blender.duplicateObject.mutationOptions());
  const deleteObject = useMutation(trpc.blender.deleteObject.mutationOptions());
  const importGltf = useMutation(trpc.blender.importGltf.mutationOptions());
  const meshOperator = useMutation(trpc.blender.meshOperator.mutationOptions());
  const updateCurve = useMutation(trpc.blender.updateCurve.mutationOptions());
  const curveOperator = useMutation(trpc.blender.curveOperator.mutationOptions());
  const updateSurface = useMutation(trpc.blender.updateSurface.mutationOptions());
  const surfaceOperator = useMutation(trpc.blender.surfaceOperator.mutationOptions());
  const updateLattice = useMutation(trpc.blender.updateLattice.mutationOptions());
  const latticeOperator = useMutation(trpc.blender.latticeOperator.mutationOptions());
  const updateMetaball = useMutation(trpc.blender.updateMetaball.mutationOptions());
  const metaballOperator = useMutation(trpc.blender.metaballOperator.mutationOptions());
  const convertToMesh = useMutation(trpc.blender.convertToMesh.mutationOptions());
  const updateText = useMutation(trpc.blender.updateText.mutationOptions());
  const updateEmpty = useMutation(trpc.blender.updateEmpty.mutationOptions());
  const updateLight = useMutation(trpc.blender.updateLight.mutationOptions());
  const updateCamera = useMutation(trpc.blender.updateCamera.mutationOptions());
  const updateSpeaker = useMutation(trpc.blender.updateSpeaker.mutationOptions());
  const updateVolume = useMutation(trpc.blender.updateVolume.mutationOptions());
  const volumeOperator = useMutation(trpc.blender.volumeOperator.mutationOptions());
  const updatePointCloud = useMutation(trpc.blender.updatePointCloud.mutationOptions());
  const pointCloudOperator = useMutation(trpc.blender.pointCloudOperator.mutationOptions());
  const convertTextToCurve = useMutation(trpc.blender.convertTextToCurve.mutationOptions());
  const textFonts = useQuery({
    ...trpc.blender.textFonts.queryOptions(),
    enabled: !!session,
  });
  const addModifier = useMutation(trpc.blender.addModifier.mutationOptions());
  const updateModifier = useMutation(trpc.blender.updateModifier.mutationOptions());
  const removeModifier = useMutation(trpc.blender.removeModifier.mutationOptions());
  const moveModifier = useMutation(trpc.blender.moveModifier.mutationOptions());
  const duplicateModifier = useMutation(trpc.blender.duplicateModifier.mutationOptions());
  const applyModifier = useMutation(trpc.blender.applyModifier.mutationOptions());
  const addConstraint = useMutation(trpc.blender.addConstraint.mutationOptions());
  const updateConstraint = useMutation(trpc.blender.updateConstraint.mutationOptions());
  const removeConstraint = useMutation(trpc.blender.removeConstraint.mutationOptions());
  const moveConstraint = useMutation(trpc.blender.moveConstraint.mutationOptions());
  const sculptStroke = useMutation(trpc.blender.sculptStroke.mutationOptions());
  const sculptFilter = useMutation(trpc.blender.sculptFilter.mutationOptions());
  const sculptMaskOperator = useMutation(trpc.blender.sculptMaskOperator.mutationOptions());
  const sculptFaceSetOperator = useMutation(trpc.blender.sculptFaceSetOperator.mutationOptions());
  const sculptRemesh = useMutation(trpc.blender.sculptRemesh.mutationOptions());
  const sculptMultires = useMutation(trpc.blender.sculptMultires.mutationOptions());
  const sculptMaskBy = useMutation(trpc.blender.sculptMaskBy.mutationOptions());
  const sculptHide = useMutation(trpc.blender.sculptHide.mutationOptions());
  const sculptTrim = useMutation(trpc.blender.sculptTrim.mutationOptions());
  const paintStroke = useMutation(trpc.blender.paintStroke.mutationOptions());
  const paintOperator = useMutation(trpc.blender.paintOperator.mutationOptions());
  const vertexGroup = useMutation(trpc.blender.vertexGroup.mutationOptions());
  const brushAssetSave = useMutation(trpc.blender.brushAssetSave.mutationOptions());
  const brushAssetDelete = useMutation(trpc.blender.brushAssetDelete.mutationOptions());
  const uvUnwrap = useMutation(trpc.blender.uvUnwrap.mutationOptions());
  const uvMap = useMutation(trpc.blender.uvMap.mutationOptions());
  const uvSeams = useMutation(trpc.blender.uvSeams.mutationOptions());
  const uvOperator = useMutation(trpc.blender.uvOperator.mutationOptions());
  const materialCreate = useMutation(trpc.blender.materialCreate.mutationOptions());
  const materialUpdate = useMutation(trpc.blender.materialUpdate.mutationOptions());
  const materialOperator = useMutation(trpc.blender.materialOperator.mutationOptions());
  const materialSlot = useMutation(trpc.blender.materialSlot.mutationOptions());
  const materialAssignFaces = useMutation(trpc.blender.materialAssignFaces.mutationOptions());
  const materialNodeOperator = useMutation(trpc.blender.materialNodeOperator.mutationOptions());
  const nodeGroupOperator = useMutation(trpc.blender.nodeGroupOperator.mutationOptions());
  const imageCreate = useMutation(trpc.blender.imageCreate.mutationOptions());
  const imageUpload = useMutation(trpc.blender.imageUpload.mutationOptions());
  const imageUpdate = useMutation(trpc.blender.imageUpdate.mutationOptions());
  const imageOperator = useMutation(trpc.blender.imageOperator.mutationOptions());
  const paintSlotOperator = useMutation(trpc.blender.paintSlotOperator.mutationOptions());
  const texturePaintStroke = useMutation(trpc.blender.texturePaintStroke.mutationOptions());
  const bake = useMutation(trpc.blender.bake.mutationOptions());
  const bakeAll = useMutation(trpc.blender.bakeAll.mutationOptions());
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
  const greasePencilAdd = useMutation(trpc.blender.greasePencilAdd.mutationOptions());
  const greasePencilDraw = useMutation(trpc.blender.greasePencilDraw.mutationOptions());
  const greasePencilFill = useMutation(trpc.blender.greasePencilFill.mutationOptions());
  const greasePencilEdit = useMutation(trpc.blender.greasePencilEdit.mutationOptions());
  const greasePencilLayer = useMutation(trpc.blender.greasePencilLayer.mutationOptions());
  const greasePencilMaterial = useMutation(trpc.blender.greasePencilMaterial.mutationOptions());
  const greasePencilKeyframe = useMutation(trpc.blender.greasePencilKeyframe.mutationOptions());
  const greasePencilConvert = useMutation(trpc.blender.greasePencilConvert.mutationOptions());
  const [greasePencilFrame, setGreasePencilFrame] = useState(1);
  const [particleFrame, setParticleFrame] = useState(30);
  const materialUpdateTimer = useRef<number | null>(null);

  // Open the most recent scene, or create the default scene on first run.
  // biome-ignore lint/correctness/useExhaustiveDependencies: open once when session+list settle
  useEffect(() => {
    if (!session || sceneId !== null || list.isPending) return;
    (async () => {
      try {
        const first = list.data?.[0];
        const scene = first
          ? await queryClient.fetchQuery(trpc.blender.get.queryOptions({ id: first.id }))
          : await create.mutateAsync({});
        setSceneId(scene.id);
        setDocument(scene.document);
        baseUpdatedAt.current = scene.updatedAt;
        setSelectedId(scene.document.objects[0]?.id ?? null);
        localStorage.setItem('dockflow:blender:scene', JSON.stringify(scene));
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Could not open scene');
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, list.isPending, list.data]);

  const applyScene = (scene: { document: BlenderSceneDocument; updatedAt: string }) => {
    setDocument(scene.document);
    baseUpdatedAt.current = scene.updatedAt;
    localStorage.setItem('dockflow:blender:scene', JSON.stringify(scene));
  };

  const scheduleSave = (next: BlenderSceneDocument) => {
    setDocument(next);
    if (sceneId === null) return;
    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(async () => {
      try {
        const saved = await save.mutateAsync({
          id: sceneId,
          document: next,
          baseUpdatedAt: baseUpdatedAt.current,
        });
        baseUpdatedAt.current = saved.updatedAt;
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Save failed');
      }
    }, 600);
  };

  const selected = document?.objects.find((o) => o.id === selectedId) ?? null;

  const updateSelected = (patch: Partial<BlenderObject>) => {
    if (!document || !selected) return;
    scheduleSave({
      ...document,
      objects: document.objects.map((o) => (o.id === selected.id ? { ...o, ...patch } : o)),
    });
  };

  const runOperator = async (
    fn: () => Promise<{ scene: { document: BlenderSceneDocument; updatedAt: string } }>,
  ) => {
    try {
      const result = await fn();
      applyScene(result.scene);
      await queryClient.invalidateQueries({ queryKey: trpc.blender.list.queryKey() });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Operator failed');
    }
  };

  const brushAssets = [...builtinBrushAssets(), ...normalizeBrushAssets(document?.brushAssets)];
  const applyBrushAsset = (asset: BrushAsset) => {
    if (asset.mode === 'sculpt' && asset.sculptBrush) {
      setSculptBrush(asset.sculptBrush);
      setSculptMode(true);
      setPaintMode(null);
      setEditMode(false);
    } else if (asset.paintBrush) {
      setPaintBrush(asset.paintBrush);
      setPaintMode(asset.mode === 'sculpt' ? null : asset.mode);
      setSculptMode(false);
      setEditMode(false);
    }
  };
  const saveBrushAsset = (name: string) => {
    if (sceneId === null) return;
    const asset: BrushAsset = paintMode
      ? { id: `asset:${crypto.randomUUID()}`, name, mode: paintMode, paintBrush }
      : { id: `asset:${crypto.randomUUID()}`, name, mode: 'sculpt', sculptBrush };
    void runOperator(() => brushAssetSave.mutateAsync({ sceneId, asset }));
  };
  const deleteBrushAsset = (assetId: string) => {
    if (sceneId === null) return;
    void runOperator(() => brushAssetDelete.mutateAsync({ sceneId, assetId }));
  };

  const selectedMesh = selected ? displayMesh(selected) : null;
  const statistics = selectedMesh ? meshStatistics(selectedMesh) : null;

  const runMeshOperator = (operator: MeshOperator) => {
    if (sceneId === null || !selected) return;
    void runOperator(async () => {
      const result = await meshOperator.mutateAsync({
        sceneId,
        objectId: selected.id,
        operator,
      });
      setEditSelection({ vertices: [], edges: [], faces: [] });
      return result;
    });
  };

  const selectedEdges = (): Array<[number, number]> =>
    editSelection.edges
      .map((key) => key.split('-').map(Number) as [number, number])
      .filter(([a, b]) => Number.isInteger(a) && Number.isInteger(b));
  const runBevel = () =>
    runMeshOperator({
      type: 'bevelEdges',
      edges: selectedEdges(),
      width: bevelWidth,
      segments: bevelSegments,
    });
  const runLoopCut = () => {
    const [edge] = selectedEdges();
    if (edge)
      runMeshOperator({
        type: 'loopCut',
        edge,
        cuts: loopCuts,
        factor: loopFactor,
        smoothness: loopSmoothness,
        even: loopEven,
        flipped: loopFlipped,
      });
  };
  const runBevelVertices = () =>
    runMeshOperator({
      type: 'bevelVertices',
      vertexIndices: editSelection.vertices,
      width: bevelWidth,
      segments: bevelSegments,
    });
  const runBisect = () => {
    const point: [number, number, number] = [0, 0, 0];
    const normal: [number, number, number] = [0, 0, 0];
    point[bisectAxis] = bisectOffset;
    normal[bisectAxis] = 1;
    runMeshOperator({
      type: 'bisect',
      point,
      normal,
      fill: true,
      clearInner: bisectClear === 'inner',
      clearOuter: bisectClear === 'outer',
    });
  };

  const cancelKnife = () => {
    setKnifeActive(false);
    setKnifePoints([]);
    setKnifeViewDirection(null);
  };
  const commitKnife = () => {
    if (knifePoints.length < 2) return;
    runMeshOperator({
      type: 'knifeCut',
      points: knifePoints,
      ...(knifeViewDirection ? { viewDirection: knifeViewDirection } : {}),
      cutThrough: knifeCutThrough,
      snap: knifeSnap,
      ...(knifeAngleSnap ? { angleSnapDegrees: 15 } : {}),
      axis: knifeAxis,
    });
    cancelKnife();
  };
  const knifeMeasure = (() => {
    if (knifePoints.length < 2) return 'Measure: place at least two points';
    const segments = knifePoints.slice(1).map((point, i) => {
      const previous = knifePoints[i] as Vec3;
      return Math.hypot(point[0] - previous[0], point[1] - previous[1], point[2] - previous[2]);
    });
    const total = segments.reduce((sum, value) => sum + value, 0);
    return `Measure: ${total.toFixed(3)} total · last segment ${(segments[segments.length - 1] as number).toFixed(3)}`;
  })();

  const selectAllEdit = () => {
    if (!selectedMesh) return;
    setEditSelection({
      vertices: selectedMesh.vertices.map((_, i) => i),
      edges: meshEdges(selectedMesh).map(([a, b]) => `${a}-${b}`),
      faces: selectedMesh.faces.map((_, i) => i),
    });
  };

  const add = (
    kind:
      | 'primitive'
      | 'curve'
      | 'surface'
      | 'metaball'
      | 'text'
      | 'lattice'
      | 'camera'
      | 'light'
      | 'empty'
      | 'speaker'
      | 'volume'
      | 'pointCloud',
    primitive?: PrimitiveKind,
    curvePreset?: 'bezier' | 'circle' | 'nurbs' | 'poly',
    metaballPreset?: MetaballElementType,
    surfacePreset?: SurfacePreset,
    lightPreset?: LightType,
    emptyPreset?: EmptyDisplayType,
    volumePreset?: VolumePreset,
    pointCloudPreset?: PointCloudPreset,
  ) => {
    if (sceneId === null) return;
    void runOperator(async () => {
      const result = await addObject.mutateAsync({
        sceneId,
        kind,
        primitive,
        curvePreset,
        metaballPreset,
        surfacePreset,
        lightPreset,
        emptyPreset,
        volumePreset,
        pointCloudPreset,
      });
      setSelectedId(result.object.id);
      return result;
    });
  };

  const exportScene = async () => {
    if (sceneId === null) return;
    try {
      const result = await queryClient.fetchQuery(
        trpc.blender.exportGltf.queryOptions({ sceneId }),
      );
      const bytes = Uint8Array.from(atob(result.dataBase64), (c) => c.charCodeAt(0));
      const url = URL.createObjectURL(new Blob([bytes], { type: result.mime }));
      const anchor = window.document.createElement('a');
      anchor.href = url;
      anchor.download = result.fileName;
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Export failed');
    }
  };

  const importFile = async (file: File) => {
    if (sceneId === null) return;
    const buffer = new Uint8Array(await file.arrayBuffer());
    let binary = '';
    for (const byte of buffer) binary += String.fromCharCode(byte);
    void runOperator(() =>
      importGltf.mutateAsync({ sceneId, fileName: file.name, dataBase64: btoa(binary) }),
    );
  };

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
          void (async () => {
            try {
              applyScene(await deleteObject.mutateAsync({ sceneId, objectId: selected.id }));
              setSelectedId(null);
            } catch (e) {
              setError(e instanceof Error ? e.message : 'Delete failed');
            }
          })();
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

  if (isPending) return <PanelLoading label="Loading 3D Model…" />;
  if (!session) return <SignInRequired description="Sign in to open the 3D Model editor." />;
  if (error && !document)
    return <PanelError title="3D Model" error={new Error(error)} onRetry={() => setError(null)} />;
  if (!document) return <PanelLoading label="Opening scene…" />;

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: panel-scoped Blender keymap
    <div
      className="relative flex h-full min-h-0 outline-none"
      // biome-ignore lint/a11y/noNoninteractiveTabindex: keyboard target for edit-mode keys
      tabIndex={0}
      onMouseMove={(event) => {
        if (!brushModal) return;
        const dx = event.clientX - brushModal.startX;
        if (brushModal.kind === 'radius') {
          const radius = Math.min(100, Math.max(0.001, brushModal.startValue * Math.exp(dx / 200)));
          if (paintMode) setPaintBrush((brush) => ({ ...brush, radius }));
          else setSculptBrush((brush) => ({ ...brush, radius }));
        } else {
          const max = paintMode ? 1 : 2;
          const strength = Math.min(max, Math.max(0, brushModal.startValue + dx / 300));
          if (paintMode) setPaintBrush((brush) => ({ ...brush, strength }));
          else setSculptBrush((brush) => ({ ...brush, strength }));
        }
      }}
      onClick={() => {
        if (brushModal) setBrushModal(null);
      }}
      onKeyDown={(event) => {
        if ((event.target as HTMLElement).closest('input, textarea, select')) return;
        if (brushModal) {
          if (event.key === 'Enter') setBrushModal(null);
          else if (event.key === 'Escape') {
            if (brushModal.kind === 'radius') {
              if (paintMode) setPaintBrush((b) => ({ ...b, radius: brushModal.startValue }));
              else setSculptBrush((b) => ({ ...b, radius: brushModal.startValue }));
            } else if (paintMode) {
              setPaintBrush((b) => ({ ...b, strength: brushModal.startValue }));
            } else {
              setSculptBrush((b) => ({ ...b, strength: brushModal.startValue }));
            }
            setBrushModal(null);
          }
          event.preventDefault();
          return;
        }
        if (
          (sculptMode || paintMode) &&
          event.key.toLowerCase() === 'f' &&
          !event.ctrlKey &&
          !event.metaKey &&
          !event.altKey
        ) {
          event.preventDefault();
          const kind = event.shiftKey ? 'strength' : 'radius';
          setBrushModal({
            kind,
            startX: 0,
            startValue: paintMode
              ? kind === 'radius'
                ? paintBrush.radius
                : paintBrush.strength
              : kind === 'radius'
                ? sculptBrush.radius
                : sculptBrush.strength,
          });
          // Anchor at the next mousemove position.
          const anchor = (moveEvent: MouseEvent) => {
            setBrushModal((modal) => (modal ? { ...modal, startX: moveEvent.clientX } : modal));
            window.removeEventListener('mousemove', anchor);
          };
          window.addEventListener('mousemove', anchor);
          return;
        }
        if (event.key === 'Tab') {
          event.preventDefault();
          if (selectedMesh) setEditMode((value) => !value);
        } else if (!editMode) {
          return;
        } else if (event.key === '1') setEditSelectMode('vertex');
        else if (event.key === '2') setEditSelectMode('edge');
        else if (event.key === '3') setEditSelectMode('face');
        else if (event.key.toLowerCase() === 'a' && event.altKey) {
          setEditSelection({ vertices: [], edges: [], faces: [] });
        } else if (event.key.toLowerCase() === 'a') selectAllEdit();
        else if (event.key.toLowerCase() === 'e' && editSelection.faces.length > 0) {
          runMeshOperator({
            type: 'extrudeFaces',
            faceIndices: editSelection.faces,
            distance: extrudeDistance,
          });
        } else if (event.key.toLowerCase() === 'i' && editSelection.faces.length > 0) {
          runMeshOperator({
            type: 'insetFaces',
            faceIndices: editSelection.faces,
            thickness: insetThickness,
          });
        } else if (
          event.key.toLowerCase() === 'b' &&
          (event.ctrlKey || event.metaKey) &&
          event.shiftKey &&
          editSelection.vertices.length > 0
        ) {
          event.preventDefault();
          runBevelVertices();
        } else if (
          event.key.toLowerCase() === 'b' &&
          (event.ctrlKey || event.metaKey) &&
          editSelection.edges.length > 0
        ) {
          event.preventDefault();
          runBevel();
        } else if (
          event.key.toLowerCase() === 'r' &&
          (event.ctrlKey || event.metaKey) &&
          editSelection.edges.length > 0
        ) {
          event.preventDefault();
          runLoopCut();
        } else if (knifeActive && event.key === 'Enter') {
          event.preventDefault();
          commitKnife();
        } else if (knifeActive && event.key === 'Escape') {
          cancelKnife();
        } else if (knifeActive && event.key === 'Backspace') {
          event.preventDefault();
          setKnifePoints((points) => points.slice(0, -1));
        } else if (event.key.toLowerCase() === 'k' && !event.ctrlKey && !event.metaKey) {
          if (knifeActive) cancelKnife();
          else setKnifeActive(true);
        } else if (event.key.toLowerCase() === 'x' && editSelection.faces.length > 0) {
          runMeshOperator({ type: 'deleteFaces', faceIndices: editSelection.faces });
        }
      }}
    >
      <input
        ref={fileRef}
        type="file"
        accept=".gltf,.glb,model/gltf+json,model/gltf-binary"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void importFile(file);
          event.target.value = '';
        }}
      />
      {brushModal && (
        <div className="pointer-events-none absolute left-1/2 top-3 z-10 -translate-x-1/2 rounded-md border border-border bg-background px-3 py-1 text-xs text-foreground shadow">
          {brushModal.kind === 'radius' ? 'Brush radius' : 'Brush strength'}:{' '}
          {(paintMode
            ? brushModal.kind === 'radius'
              ? paintBrush.radius
              : paintBrush.strength
            : brushModal.kind === 'radius'
              ? sculptBrush.radius
              : sculptBrush.strength
          ).toFixed(3)}{' '}
          — move mouse, click to confirm, Esc to cancel
        </div>
      )}
      <BlenderViewport
        document={document}
        selectedId={selectedId}
        gizmoMode={gizmoMode}
        editMode={editMode}
        editSelectMode={editSelectMode}
        editSelection={editSelection}
        onEditSelect={setEditSelection}
        sculptActive={sculptMode || paintMode !== null}
        sculptRadius={paintMode ? paintBrush.radius : sculptBrush.radius}
        paintWeightGroup={paintMode === 'weight' ? paintBrush.group : null}
        particleFrame={particleFrame}
        onSculptStroke={(points) => {
          if (sceneId === null || !selected) return;
          void runOperator(() =>
            paintMode
              ? paintStroke.mutateAsync({
                  sceneId,
                  objectId: selected.id,
                  brush: paintBrush,
                  points,
                })
              : sculptStroke.mutateAsync({
                  sceneId,
                  objectId: selected.id,
                  brush: sculptBrush,
                  points,
                }),
          );
        }}
        onSculptLasso={(polygon, normal) => {
          if (sceneId === null || !selected) return;
          void runOperator(() =>
            sculptBrush.type === 'mask'
              ? sculptMaskBy.mutateAsync({
                  sceneId,
                  objectId: selected.id,
                  operator: 'lasso',
                  polygon,
                  normal,
                })
              : sculptHide.mutateAsync({
                  sceneId,
                  objectId: selected.id,
                  operator: 'hideLasso',
                  polygon,
                  normal,
                }),
          );
        }}
        knifeActive={editMode && knifeActive}
        knifePoints={knifePoints}
        onKnifePoint={(point, viewDirection) => {
          setKnifePoints((points) => [...points, point]);
          setKnifeViewDirection(viewDirection);
        }}
        onSelect={(id) => {
          setSelectedId(id);
          setEditSelection({ vertices: [], edges: [], faces: [] });
        }}
        onRendererKind={setRendererKind}
        onTransform={(id, transform) => {
          if (!document) return;
          scheduleSave({
            ...document,
            objects: document.objects.map((o) => (o.id === id ? { ...o, transform } : o)),
          });
        }}
      />
      <PanelSidebar
        id="blender"
        side="right"
        defaultWidth={256}
        className="flex flex-col border-l border-border bg-sidebar text-sidebar-foreground"
      >
        <div className="min-h-0 flex-1 overflow-y-auto p-2">
          <p className="px-1 pb-1 text-xs font-medium text-muted-foreground">Outliner</p>
          {document.objects.map((object) => (
            <div
              key={object.id}
              className={cn(
                'flex w-full items-center gap-2 rounded-md px-2 py-1 text-left text-sm',
                object.id === selectedId
                  ? 'bg-accent text-accent-foreground'
                  : 'hover:bg-accent/50',
              )}
            >
              <button
                type="button"
                onClick={() => setSelectedId(object.id)}
                className="flex min-w-0 flex-1 items-center gap-2 text-left"
              >
                <span className="min-w-0 flex-1 truncate">{object.name}</span>
                <span className="text-xs text-muted-foreground">{object.kind}</span>
              </button>
              <button
                type="button"
                aria-label={object.visible ? 'Hide' : 'Show'}
                onClick={() => {
                  scheduleSave({
                    ...document,
                    objects: document.objects.map((o) =>
                      o.id === object.id ? { ...o, visible: !o.visible } : o,
                    ),
                  });
                }}
              >
                {object.visible ? <Eye className="size-3.5" /> : <EyeOff className="size-3.5" />}
              </button>
            </div>
          ))}
          {document.objects.length === 0 && (
            <p className="px-1 py-2 text-sm text-muted-foreground">
              Empty scene. Add an object from the toolbar.
            </p>
          )}
        </div>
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
                void runOperator(() =>
                  lightTreeOperator.mutateAsync({
                    sceneId,
                    objectId: selected.id,
                    operator,
                    ...(options?.useNodes !== undefined ? { useNodes: options.useNodes } : {}),
                    ...(options && operator !== 'setUseNodes' && operator !== 'resetTree'
                      ? { treeOptions: options }
                      : {}),
                  }),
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
                    ...(options?.targetObjectIds
                      ? { targetObjectIds: options.targetObjectIds }
                      : {}),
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
                    ...(options?.targetObjectIds
                      ? { targetObjectIds: options.targetObjectIds }
                      : {}),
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
            <GreasePencilProperties
              document={document}
              selected={selected}
              frame={greasePencilFrame}
              onFrameChange={setGreasePencilFrame}
              onOperator={(operator, options) =>
                void runOperator(() => {
                  const input = { sceneId, operator, ...(options ?? {}) } as never;
                  if (operator === 'add') return greasePencilAdd.mutateAsync(input);
                  if (operator === 'draw' || operator === 'erase')
                    return greasePencilDraw.mutateAsync(input);
                  if (operator === 'fill') return greasePencilFill.mutateAsync(input);
                  if (operator.startsWith('layer')) return greasePencilLayer.mutateAsync(input);
                  if (operator.startsWith('material'))
                    return greasePencilMaterial.mutateAsync(input);
                  if (operator.startsWith('keyframe') || operator === 'multiframeTransform')
                    return greasePencilKeyframe.mutateAsync(input);
                  if (operator.startsWith('convert')) return greasePencilConvert.mutateAsync(input);
                  return greasePencilEdit.mutateAsync(input);
                })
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
                    ...(options?.arrayIndex !== undefined
                      ? { arrayIndex: options.arrayIndex }
                      : {}),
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
        {selected && (
          <div className="max-h-[60%] shrink-0 space-y-2 overflow-y-auto border-t border-border p-3">
            <p className="text-xs font-medium text-muted-foreground">Properties</p>
            <Input
              value={selected.name}
              onChange={(event) => updateSelected({ name: event.target.value })}
              aria-label="Object name"
            />
            {(['position', 'rotation', 'scale'] as const).map((field) => (
              <div key={field} className="grid grid-cols-3 gap-1">
                {selected.transform[field].map((value, axis) => (
                  <label
                    key={'XYZ'[axis]}
                    htmlFor={`blender-transform-${field}-${axis}`}
                    className="text-xs text-muted-foreground"
                  >
                    {field[0]?.toUpperCase()}
                    {'XYZ'[axis]}
                    <NumericInput
                      id={`blender-transform-${field}-${axis}`}
                      aria-label={`${field} ${'XYZ'[axis]}`}
                      step={0.1}
                      value={Number(value.toFixed(3))}
                      onChange={(nextValue) => {
                        const next = [...selected.transform[field]] as [number, number, number];
                        next[axis] = nextValue;
                        updateSelected({
                          transform: { ...selected.transform, [field]: next },
                        });
                      }}
                    />
                  </label>
                ))}
              </div>
            ))}
            <ColorPicker
              label="Object"
              value={selected.color}
              onChange={(color) => {
                if (/^#[0-9a-fA-F]{6}$/.test(color)) updateSelected({ color });
              }}
            />
            {sceneId !== null && sculptMode && selectedMesh && (
              <SculptProperties
                mesh={selectedMesh}
                brush={sculptBrush}
                onBrush={setSculptBrush}
                onMaskOperator={(operator) =>
                  void runOperator(() =>
                    sculptMaskOperator.mutateAsync({
                      sceneId,
                      objectId: selected.id,
                      operator,
                    }),
                  )
                }
                onFaceSetOperator={(operator) =>
                  void runOperator(() =>
                    sculptFaceSetOperator.mutateAsync({
                      sceneId,
                      objectId: selected.id,
                      operator,
                      activeId: sculptBrush.faceSetId,
                    }),
                  )
                }
                onFilter={(filter, strength, iterations) =>
                  void runOperator(() =>
                    sculptFilter.mutateAsync({
                      sceneId,
                      objectId: selected.id,
                      filter,
                      strength,
                      iterations,
                      clothMass: sculptBrush.clothMass,
                      clothDamping: sculptBrush.clothDamping,
                      clothGravity: sculptBrush.clothGravity,
                    }),
                  )
                }
                onRemesh={(mode, size) =>
                  void runOperator(() =>
                    sculptRemesh.mutateAsync({
                      sceneId,
                      objectId: selected.id,
                      mode,
                      voxelSize: size,
                      detailSize: size,
                    }),
                  )
                }
                onMultires={(operator, level) =>
                  void runOperator(() =>
                    sculptMultires.mutateAsync({
                      sceneId,
                      objectId: selected.id,
                      operator,
                      level,
                    }),
                  )
                }
                onMaskBy={(operator) =>
                  void runOperator(() =>
                    sculptMaskBy.mutateAsync({
                      sceneId,
                      objectId: selected.id,
                      operator,
                      faceSetId: sculptBrush.faceSetId,
                      color: sculptBrush.color,
                    }),
                  )
                }
                onHide={(operator) =>
                  void runOperator(() =>
                    sculptHide.mutateAsync({
                      sceneId,
                      objectId: selected.id,
                      operator,
                      faceSetId: sculptBrush.faceSetId,
                    }),
                  )
                }
                onTrim={(mode) =>
                  void runOperator(() =>
                    sculptTrim.mutateAsync({ sceneId, objectId: selected.id, mode }),
                  )
                }
                assets={brushAssets}
                onApplyAsset={applyBrushAsset}
                onSaveAsset={saveBrushAsset}
                onDeleteAsset={deleteBrushAsset}
              />
            )}
            {sceneId !== null && paintMode && selectedMesh && (
              <PaintProperties
                mesh={selectedMesh}
                brush={paintBrush}
                onBrush={setPaintBrush}
                onOperator={(operator) =>
                  void runOperator(() =>
                    paintOperator.mutateAsync({
                      sceneId,
                      objectId: selected.id,
                      operator,
                      group: paintBrush.group,
                      color: paintBrush.color,
                      weight: paintBrush.weight,
                    }),
                  )
                }
                onGroupOperator={(operator, name, newName) =>
                  void runOperator(() =>
                    vertexGroup.mutateAsync({
                      sceneId,
                      objectId: selected.id,
                      operator,
                      name,
                      newName,
                    }),
                  )
                }
                assets={brushAssets}
                onApplyAsset={applyBrushAsset}
                onSaveAsset={saveBrushAsset}
                onDeleteAsset={deleteBrushAsset}
              />
            )}
            {sceneId !== null && selectedMesh && (
              <UvProperties
                mesh={selectedMesh}
                onUnwrap={(method, options) =>
                  void runOperator(() =>
                    uvUnwrap.mutateAsync({ sceneId, objectId: selected.id, method, ...options }),
                  )
                }
                onMapOperator={(operator, name, index) =>
                  void runOperator(() =>
                    uvMap.mutateAsync({ sceneId, objectId: selected.id, operator, name, index }),
                  )
                }
                onSeamOperator={(operator, angleLimitDeg) =>
                  void runOperator(() =>
                    uvSeams.mutateAsync({
                      sceneId,
                      objectId: selected.id,
                      operator,
                      angleLimitDeg,
                    }),
                  )
                }
                onEditOperator={(operator, options) =>
                  void runOperator(() =>
                    uvOperator.mutateAsync({
                      sceneId,
                      objectId: selected.id,
                      operator,
                      ...options,
                    }),
                  )
                }
              />
            )}
            {sceneId !== null && document && selectedMesh && (
              <MaterialProperties
                document={document}
                object={selected}
                selectedFaces={editSelection.faces}
                onCreate={(libraryName) =>
                  void runOperator(() =>
                    materialCreate.mutateAsync({
                      sceneId,
                      objectId: selected.id,
                      slotIndex: selected.activeMaterialSlot,
                      ...(libraryName ? { libraryName } : {}),
                    }),
                  )
                }
                onUpdate={(materialId, patch, principled) => {
                  // Sliders/name fire continuously; debounce the
                  // server mutation so dragging stays smooth.
                  if (materialUpdateTimer.current) {
                    window.clearTimeout(materialUpdateTimer.current);
                  }
                  materialUpdateTimer.current = window.setTimeout(() => {
                    void runOperator(() =>
                      materialUpdate.mutateAsync({
                        sceneId,
                        materialId,
                        material: patch,
                        principled,
                      }),
                    );
                  }, 250);
                }}
                onOperator={(operator, materialId) =>
                  void runOperator(() =>
                    materialOperator.mutateAsync({
                      sceneId,
                      operator,
                      materialId,
                      objectId: selected.id,
                      slotIndex: selected.activeMaterialSlot,
                    }),
                  )
                }
                onSlot={(operator, slotIndex, materialId) =>
                  void runOperator(() =>
                    materialSlot.mutateAsync({
                      sceneId,
                      objectId: selected.id,
                      operator,
                      slotIndex,
                      materialId,
                    }),
                  )
                }
                onAssignFaces={(slotIndex, faces) =>
                  void runOperator(() =>
                    materialAssignFaces.mutateAsync({
                      sceneId,
                      objectId: selected.id,
                      slotIndex,
                      faces,
                    }),
                  )
                }
                onSelectFaces={(faces) => setEditSelection({ vertices: [], edges: [], faces })}
                onNodeOperator={(materialId, operator, options) =>
                  void runOperator(() =>
                    materialNodeOperator.mutateAsync({
                      sceneId,
                      materialId,
                      operator,
                      ...options,
                    }),
                  )
                }
                onGroupOperator={(operator, options) =>
                  void runOperator(() =>
                    nodeGroupOperator.mutateAsync({ sceneId, operator, ...options }),
                  )
                }
                onImageCreate={(generatedType) =>
                  void runOperator(() => imageCreate.mutateAsync({ sceneId, generatedType }))
                }
                onImageUpload={(name, dataBase64) =>
                  void runOperator(() => imageUpload.mutateAsync({ sceneId, name, dataBase64 }))
                }
                onImageUpdate={(imageId, patch) =>
                  void runOperator(() =>
                    imageUpdate.mutateAsync({ sceneId, imageId, image: patch }),
                  )
                }
                onImageOperator={(operator, imageId) =>
                  void runOperator(() => imageOperator.mutateAsync({ sceneId, operator, imageId }))
                }
                onPaintSlot={(materialId, operator, index, slot) =>
                  void runOperator(() =>
                    paintSlotOperator.mutateAsync({ sceneId, materialId, operator, index, slot }),
                  )
                }
                onPaintStroke={(materialId, stroke) =>
                  void runOperator(() =>
                    texturePaintStroke.mutateAsync({ sceneId, materialId, ...stroke }),
                  )
                }
                onBake={(settings, imageId) =>
                  void runOperator(() =>
                    bake.mutateAsync({
                      sceneId,
                      objectId: selected.id,
                      imageId,
                      settings,
                      sourceObjectIds: document.objects
                        .filter((o) => o.id !== selected.id && o.visible && (o.mesh || o.primitive))
                        .map((o) => o.id),
                    }),
                  )
                }
                onBakeAll={(types, settings) =>
                  void runOperator(() =>
                    bakeAll.mutateAsync({
                      sceneId,
                      objectId: selected.id,
                      types,
                      settings,
                      sourceObjectIds: document.objects
                        .filter((o) => o.id !== selected.id && o.visible && (o.mesh || o.primitive))
                        .map((o) => o.id),
                    }),
                  )
                }
              />
            )}
            {sceneId !== null && selected.kind === 'curve' && selected.curve && (
              <CurveProperties
                curve={selected.curve}
                onUpdateCurve={(curve) =>
                  void runOperator(() =>
                    updateCurve.mutateAsync({ sceneId, objectId: selected.id, curve }),
                  )
                }
                onCurveOperator={(operator) =>
                  void runOperator(() =>
                    curveOperator.mutateAsync({ sceneId, objectId: selected.id, operator }),
                  )
                }
                onConvertToMesh={() =>
                  void runOperator(() =>
                    convertToMesh.mutateAsync({ sceneId, objectId: selected.id }),
                  )
                }
              />
            )}
            {sceneId !== null && selected.kind === 'surface' && selected.surface && (
              <SurfaceProperties
                surface={selected.surface}
                onUpdateSurface={(surface) =>
                  void runOperator(() =>
                    updateSurface.mutateAsync({ sceneId, objectId: selected.id, surface }),
                  )
                }
                onSurfaceOperator={(operator) =>
                  void runOperator(() =>
                    surfaceOperator.mutateAsync({ sceneId, objectId: selected.id, operator }),
                  )
                }
                onConvertToMesh={() =>
                  void runOperator(() =>
                    convertToMesh.mutateAsync({ sceneId, objectId: selected.id }),
                  )
                }
              />
            )}
            {sceneId !== null && selected.kind === 'lattice' && selected.lattice && (
              <LatticeProperties
                lattice={selected.lattice}
                onUpdateLattice={(lattice) =>
                  void runOperator(() =>
                    updateLattice.mutateAsync({ sceneId, objectId: selected.id, lattice }),
                  )
                }
                onLatticeOperator={(operator) =>
                  void runOperator(() =>
                    latticeOperator.mutateAsync({ sceneId, objectId: selected.id, operator }),
                  )
                }
              />
            )}
            {sceneId !== null && selected.kind === 'metaball' && selected.metaball && (
              <MetaballProperties
                metaball={selected.metaball}
                familyNote={(() => {
                  const family = metaballFamily(document, selected);
                  if (!family || family.memberIds.length <= 1) return null;
                  return family.basis.id === selected.id
                    ? `family basis (${family.memberIds.length} objects)`
                    : `family member of ${family.basis.name}`;
                })()}
                onUpdateMetaball={(metaball) =>
                  void runOperator(() =>
                    updateMetaball.mutateAsync({ sceneId, objectId: selected.id, metaball }),
                  )
                }
                onMetaballOperator={(operator) =>
                  void runOperator(() =>
                    metaballOperator.mutateAsync({ sceneId, objectId: selected.id, operator }),
                  )
                }
                onConvertToMesh={() =>
                  void runOperator(() =>
                    convertToMesh.mutateAsync({ sceneId, objectId: selected.id }),
                  )
                }
              />
            )}
            {sceneId !== null && selected.kind === 'text' && selected.text && (
              <TextProperties
                text={selected.text}
                fonts={textFonts.data ?? []}
                curveObjects={document.objects.filter((object) => object.kind === 'curve')}
                onUpdateText={(text) =>
                  void runOperator(() =>
                    updateText.mutateAsync({ sceneId, objectId: selected.id, text }),
                  )
                }
                onConvertToMesh={() =>
                  void runOperator(() =>
                    convertToMesh.mutateAsync({ sceneId, objectId: selected.id }),
                  )
                }
                onConvertToCurve={() =>
                  void runOperator(async () => {
                    const result = await convertTextToCurve.mutateAsync({
                      sceneId,
                      objectId: selected.id,
                    });
                    setSelectedId(result.object.id);
                    return result;
                  })
                }
              />
            )}
            {sceneId !== null &&
              (selected.kind === 'empty' ||
                selected.kind === 'light' ||
                selected.kind === 'camera' ||
                selected.kind === 'speaker') && (
                <SceneObjectProperties
                  object={selected}
                  onUpdateEmpty={(empty) =>
                    void runOperator(() =>
                      updateEmpty.mutateAsync({ sceneId, objectId: selected.id, empty }),
                    )
                  }
                  onUpdateLight={(light) =>
                    void runOperator(() =>
                      updateLight.mutateAsync({ sceneId, objectId: selected.id, light }),
                    )
                  }
                  onUpdateCamera={(camera) =>
                    void runOperator(() =>
                      updateCamera.mutateAsync({ sceneId, objectId: selected.id, camera }),
                    )
                  }
                  onUpdateSpeaker={(speaker) =>
                    void runOperator(() =>
                      updateSpeaker.mutateAsync({ sceneId, objectId: selected.id, speaker }),
                    )
                  }
                />
              )}
            {sceneId !== null && selected.kind === 'volume' && selected.volume && (
              <VolumeProperties
                volume={selected.volume}
                onUpdateVolume={(volume) =>
                  void runOperator(() =>
                    updateVolume.mutateAsync({ sceneId, objectId: selected.id, volume }),
                  )
                }
                onVolumeOperator={(operator) =>
                  void runOperator(() =>
                    volumeOperator.mutateAsync({ sceneId, objectId: selected.id, operator }),
                  )
                }
                onConvertToMesh={() =>
                  void runOperator(() =>
                    convertToMesh.mutateAsync({ sceneId, objectId: selected.id }),
                  )
                }
              />
            )}
            {sceneId !== null && selected.kind === 'pointCloud' && selected.pointCloud && (
              <PointCloudProperties
                pointCloud={selected.pointCloud}
                onUpdatePointCloud={(pointCloud) =>
                  void runOperator(() =>
                    updatePointCloud.mutateAsync({ sceneId, objectId: selected.id, pointCloud }),
                  )
                }
                onPointCloudOperator={(operator) =>
                  void runOperator(() =>
                    pointCloudOperator.mutateAsync({ sceneId, objectId: selected.id, operator }),
                  )
                }
                onConvertToMesh={() =>
                  void runOperator(() =>
                    convertToMesh.mutateAsync({ sceneId, objectId: selected.id }),
                  )
                }
              />
            )}
            {sceneId !== null && (
              <ModifierConstraintStack
                object={selected}
                objects={document.objects}
                geometryNodeGroups={document.geometryNodeGroups ?? []}
                onAddModifier={(type) =>
                  void runOperator(() =>
                    addModifier.mutateAsync({ sceneId, objectId: selected.id, type }),
                  )
                }
                onUpdateModifier={(modifier) =>
                  void runOperator(() =>
                    updateModifier.mutateAsync({ sceneId, objectId: selected.id, modifier }),
                  )
                }
                onRemoveModifier={(modifierId) =>
                  void runOperator(() =>
                    removeModifier.mutateAsync({ sceneId, objectId: selected.id, modifierId }),
                  )
                }
                onMoveModifier={(modifierId, direction) =>
                  void runOperator(() =>
                    moveModifier.mutateAsync({
                      sceneId,
                      objectId: selected.id,
                      modifierId,
                      direction,
                    }),
                  )
                }
                onDuplicateModifier={(modifierId) =>
                  void runOperator(() =>
                    duplicateModifier.mutateAsync({ sceneId, objectId: selected.id, modifierId }),
                  )
                }
                onApplyModifier={(modifierId) =>
                  void runOperator(() =>
                    applyModifier.mutateAsync({ sceneId, objectId: selected.id, modifierId }),
                  )
                }
                onAddConstraint={(type) =>
                  void runOperator(() =>
                    addConstraint.mutateAsync({ sceneId, objectId: selected.id, type }),
                  )
                }
                onUpdateConstraint={(constraint) =>
                  void runOperator(() =>
                    updateConstraint.mutateAsync({ sceneId, objectId: selected.id, constraint }),
                  )
                }
                onRemoveConstraint={(constraintId) =>
                  void runOperator(() =>
                    removeConstraint.mutateAsync({ sceneId, objectId: selected.id, constraintId }),
                  )
                }
                onMoveConstraint={(constraintId, direction) =>
                  void runOperator(() =>
                    moveConstraint.mutateAsync({
                      sceneId,
                      objectId: selected.id,
                      constraintId,
                      direction,
                    }),
                  )
                }
              />
            )}
          </div>
        )}
        {editMode && selected && statistics && (
          <EditModeSidebar
            editSelectMode={editSelectMode}
            editSelection={editSelection}
            statistics={statistics}
            extrudeDistance={extrudeDistance}
            setExtrudeDistance={setExtrudeDistance}
            insetThickness={insetThickness}
            setInsetThickness={setInsetThickness}
            proportionalRadius={proportionalRadius}
            setProportionalRadius={setProportionalRadius}
            bevelWidth={bevelWidth}
            setBevelWidth={setBevelWidth}
            bevelSegments={bevelSegments}
            setBevelSegments={setBevelSegments}
            loopCuts={loopCuts}
            setLoopCuts={setLoopCuts}
            loopFactor={loopFactor}
            setLoopFactor={setLoopFactor}
            loopSmoothness={loopSmoothness}
            setLoopSmoothness={setLoopSmoothness}
            loopEven={loopEven}
            setLoopEven={setLoopEven}
            loopFlipped={loopFlipped}
            setLoopFlipped={setLoopFlipped}
            bisectAxis={bisectAxis}
            setBisectAxis={setBisectAxis}
            bisectOffset={bisectOffset}
            setBisectOffset={setBisectOffset}
            bisectClear={bisectClear}
            setBisectClear={setBisectClear}
            runMeshOperator={runMeshOperator}
            knife={{
              active: knifeActive,
              points: knifePoints.length,
              measure: knifeMeasure,
              cutThrough: knifeCutThrough,
              setCutThrough: setKnifeCutThrough,
              snap: knifeSnap,
              setSnap: setKnifeSnap,
              angleSnap: knifeAngleSnap,
              setAngleSnap: setKnifeAngleSnap,
              axis: knifeAxis,
              setAxis: setKnifeAxis,
              toggle: () => (knifeActive ? cancelKnife() : setKnifeActive(true)),
              commit: commitKnife,
              cancel: cancelKnife,
            }}
          />
        )}
        {error && <p className="shrink-0 px-3 pb-2 text-xs text-destructive">{error}</p>}
        <div className="shrink-0 border-t border-border p-2">
          <Button variant="ghost" size="sm" className="w-full" onClick={() => void exportScene()}>
            <Download className="size-4" /> Export glTF
          </Button>
        </div>
      </PanelSidebar>
    </div>
  );
}
