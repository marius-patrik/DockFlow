import { writeScopedMirror } from '@dockflow/lib/account-mirror/write-scoped-mirror';
import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { PanelSidebar } from '@dockflow/lib/components/PanelSidebar';
import { PanelError, PanelLoading, SignInRequired } from '@dockflow/lib/components/PanelStates';
import { Button } from '@dockflow/lib/components/ui/button';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { cn } from 'cn';
import { Download, Eye, EyeOff } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  type BrushAsset,
  builtinBrushAssets,
  normalizeBrushAssets,
} from '../functions/brush-assets';
import type { PointCloudPreset } from '../functions/evaluate-point-cloud';
import type { SurfacePreset } from '../functions/evaluate-surface';
import type { VolumePreset } from '../functions/evaluate-volume';
import { type MeshOperator, meshEdges, meshStatistics } from '../functions/mesh-operators';
import { defaultPaintBrush, type PaintBrush, type PaintMode } from '../functions/paint';
import type {
  BlenderObject,
  BlenderSceneDocument,
  EmptyDisplayType,
  LightType,
  MetaballElementType,
  PrimitiveKind,
  Vec3,
} from '../functions/scene-types';
import { defaultSculptBrush, type SculptBrush } from '../functions/sculpt';
import { getThreeDHost } from './3d-host/get-3d-host';
import { BlenderObjectProperties } from './BlenderObjectProperties';
import { BlenderSceneProperties } from './BlenderSceneProperties';
import {
  BlenderViewport,
  displayMesh,
  type EditSelection,
  type EditSelectMode,
  type GizmoMode,
} from '@/components/blender/BlenderViewport';
import { EditModeSidebar } from '@/components/blender/EditModeSidebar';
import { PanelSidebar } from '@/components/PanelSidebar';
import { PanelError, PanelLoading, SignInRequired } from '@/components/PanelStates';
import { Button } from '@/components/ui/button';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { useSession } from '@/lib/auth-client';
import {
  type BrushAsset,
  builtinBrushAssets,
  normalizeBrushAssets,
} from '@/lib/blender/brush-assets';
import { decideWorkspaceLayoutSync } from '@/lib/blender/decide-workspace-layout-sync';
import type { PointCloudPreset } from '@/lib/blender/evaluate-point-cloud';
import type { SurfacePreset } from '@/lib/blender/evaluate-surface';
import type { VolumePreset } from '@/lib/blender/evaluate-volume';
import { extractWorkspaceLayout } from '@/lib/blender/extract-workspace-layout';
import {
  BLENDER_LAYOUT_MIRROR_KEY,
  defaultBlenderLayoutSettings,
  parseBlenderLayoutSettings,
} from '@/lib/blender/layout-settings';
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
import {
  BLENDER_WORKSPACE_LAYOUT_MIRROR_KEY,
  parseBlenderWorkspaceLayout,
} from '@/lib/blender/workspace-layout-settings';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { fetchAllBlenderPages } from '@/lib/fetch-all-blender-pages';
import { readSyncedSetting } from '@/lib/profile-sync/read-synced-setting';
import {
  BLENDER_LAYOUT_SETTINGS_KEY,
  BLENDER_WORKSPACE_LAYOUT_KEY,
} from '@/lib/profile-sync/synced-setting-keys';
import { writeSyncedSetting } from '@/lib/profile-sync/write-synced-setting';

import { useTRPC, useTRPCClient } from '@/lib/trpc';
import { BlenderObjectProperties } from './BlenderObjectProperties';
import { BlenderSceneProperties } from './BlenderSceneProperties';
import { EditModeSidebar } from './blender/EditModeSidebar';
import { useBlenderToolbar } from './useBlenderToolbar';

/** Blender editor panel (slice 1): WebGPU viewport, outliner, properties,
 * object operators, glTF import/export. Tools live in the global
 * toolbar; outliner/properties are the panel's own sidebar. */
export function BlenderPanel() {
  const { data: session, isPending } = useSession();
  const trpc = useTRPC();
  const client = useTRPCClient();
  const { data: session, isPending } = getThreeDHost().useSession();
  const trpc = getThreeDHost().useThreeDApi();
  const queryClient = useQueryClient();
  const [sceneId, setSceneId] = useState<number | null>(null);
  const [document, setDocument] = useState<BlenderSceneDocument | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [initialLayout] = useState(
    () =>
      readSyncedSetting(
        BLENDER_LAYOUT_SETTINGS_KEY,
        BLENDER_LAYOUT_MIRROR_KEY,
        parseBlenderLayoutSettings,
      ) ?? defaultBlenderLayoutSettings(),
  );
  const [gizmoMode, setGizmoMode] = useState<GizmoMode>(initialLayout.gizmoMode);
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
  const [editSelectMode, setEditSelectMode] = useState<EditSelectMode>(
    initialLayout.editSelectMode,
  );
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
  const [knifeCutThrough, setKnifeCutThrough] = useState(initialLayout.knifeCutThrough);
  const [knifeSnap, setKnifeSnap] = useState<'none' | 'vertex' | 'midpoint'>(
    initialLayout.knifeSnap,
  );
  const [knifeAngleSnap, setKnifeAngleSnap] = useState(initialLayout.knifeAngleSnap);
  const [knifeAxis, setKnifeAxis] = useState<0 | 1 | 2 | null>(null);
  const [rendererKind, setRendererKind] = useState<'webgpu' | 'webgl'>(initialLayout.rendererKind);
  const [restoreWorkspaceOnOpen, setRestoreWorkspaceOnOpen] = useState(
    initialLayout.restoreWorkspaceOnOpen,
  );
  const [initialWorkspaceLayout] = useState(() =>
    readSyncedSetting(
      BLENDER_WORKSPACE_LAYOUT_KEY,
      BLENDER_WORKSPACE_LAYOUT_MIRROR_KEY,
      parseBlenderWorkspaceLayout,
    ),
  );
  // Set by the open-scene decision; while false the account layout
  // is frozen and scene layout changes stay in the scene.
  const workspaceSyncBackRef = useRef(false);
  const lastSyncedWorkspaceLayoutRef = useRef<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const saveTimer = useRef<number | null>(null);
  const baseUpdatedAt = useRef<string | undefined>(undefined);
  const saveChain = useRef<Promise<void>>(Promise.resolve());
  const pendingDocument = useRef<BlenderSceneDocument | null>(null);

  const list = useQuery({
    queryKey: trpc.blender.list.queryKey(),
    queryFn: () =>
      fetchAllBlenderPages((cursor) =>
        client.blender.list.query({ limit: 50, ...(cursor ? { cursor } : {}) }),
      ),
    enabled: !!session,
  });
  const create = useMutation(trpc.blender.create.mutationOptions());
  const save = useMutation(trpc.blender.save.mutationOptions());
  const addObject = useMutation(trpc.blender.addObject.mutationOptions());
  const importGltf = useMutation(trpc.blender.importGltf.mutationOptions());
  const meshOperator = useMutation(trpc.blender.meshOperator.mutationOptions());
  const sculptStroke = useMutation(trpc.blender.sculptStroke.mutationOptions());
  const sculptMaskBy = useMutation(trpc.blender.sculptMaskBy.mutationOptions());
  const sculptHide = useMutation(trpc.blender.sculptHide.mutationOptions());
  const paintStroke = useMutation(trpc.blender.paintStroke.mutationOptions());
  const brushAssetSave = useMutation(trpc.blender.brushAssetSave.mutationOptions());
  const brushAssetDelete = useMutation(trpc.blender.brushAssetDelete.mutationOptions());
  const workspacesOperator = useMutation(trpc.blender.workspacesOperator.mutationOptions());
  const [particleFrame, setParticleFrame] = useState(30);

  // Layout subset syncs per account (Postgres settings record +
  // local mirror); scene/selection/brush state stays out of it.
  useEffect(() => {
    writeSyncedSetting(BLENDER_LAYOUT_SETTINGS_KEY, BLENDER_LAYOUT_MIRROR_KEY, {
      gizmoMode,
      editSelectMode,
      rendererKind,
      knifeCutThrough,
      knifeSnap,
      knifeAngleSnap,
      restoreWorkspaceOnOpen,
    });
  }, [
    gizmoMode,
    editSelectMode,
    rendererKind,
    knifeCutThrough,
    knifeSnap,
    knifeAngleSnap,
    restoreWorkspaceOnOpen,
  ]);

  // Full workspace layout syncs per account (Postgres settings
  // record + local mirror, epoch-guarded by writeSyncedSetting):
  // every scene layout change writes back, so the next scene or
  // device restores the workspace the user left. While restore is
  // off the account layout stays frozen.
  useEffect(() => {
    if (!document || !workspaceSyncBackRef.current || !restoreWorkspaceOnOpen) return;
    const layout = extractWorkspaceLayout(document);
    if (!layout) return;
    const json = JSON.stringify(layout);
    if (json === lastSyncedWorkspaceLayoutRef.current) return;
    lastSyncedWorkspaceLayoutRef.current = json;
    writeSyncedSetting(BLENDER_WORKSPACE_LAYOUT_KEY, BLENDER_WORKSPACE_LAYOUT_MIRROR_KEY, layout);
  }, [document, restoreWorkspaceOnOpen]);
  const materialUpdateTimer = useRef<number | null>(null);

  // Open the most recent scene, or create the default scene on first run.
  useEffect(() => {
    if (!session || sceneId !== null || list.isPending) return;
    fireAndForget(
      'open blender scene',
      (async () => {
        try {
          const first = list.data?.[0];
          const fetched = first
            ? await queryClient.fetchQuery(trpc.blender.get.queryOptions({ id: first.id }))
            : await create.mutateAsync({});
          // Workspace restore on reopen: the account layout goes
          // back into the scene through the server operator (so
          // later operators build on it), unless restore is off,
          // the scene is newer, or there is nothing to restore.
          const decision = decideWorkspaceLayoutSync({
            synced: initialWorkspaceLayout,
            scene: extractWorkspaceLayout(fetched.document),
            restoreOnOpen: initialLayout.restoreWorkspaceOnOpen,
          });
          workspaceSyncBackRef.current = decision.syncBack;
          const scene =
            decision.action === 'restore' && initialWorkspaceLayout
              ? (
                  await workspacesOperator.mutateAsync({
                    sceneId: fetched.id,
                    operator: 'restoreLayout',
                    source: JSON.stringify(initialWorkspaceLayout),
                  })
                ).scene
              : fetched;
          setSceneId(scene.id);
          setDocument(scene.document);
          baseUpdatedAt.current = scene.updatedAt;
          setSelectedId(scene.document.objects[0]?.id ?? null);
          writeScopedMirror('dockflow:blender:scene', JSON.stringify(scene));
        } catch (e) {
          setError(e instanceof Error ? e.message : 'Could not open scene');
        }
      })(),
    );
  }, [
    session,
    list.isPending,
    list.data,
    sceneId,
    create.mutateAsync,
    workspacesOperator.mutateAsync,
    initialLayout.restoreWorkspaceOnOpen,
    initialWorkspaceLayout,
    queryClient.fetchQuery,
    trpc.blender.get.queryOptions,
  ]);

  const applyScene = (scene: { document: BlenderSceneDocument; updatedAt: string }) => {
    setDocument(scene.document);
    pendingDocument.current = null;
    baseUpdatedAt.current = scene.updatedAt;
    writeScopedMirror('dockflow:blender:scene', JSON.stringify(scene));
  };

  const scheduleSave = (next: BlenderSceneDocument) => {
    setDocument(next);
    pendingDocument.current = next;
    if (sceneId === null) return;
    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => {
      // Serialise saves and read the latest document/base at fire
      // time: overlapping debounced saves (or a save racing an
      // operator mutation) otherwise send a stale baseUpdatedAt and
      // the server rightly refuses with CONFLICT.
      saveChain.current = saveChain.current.then(async () => {
        const documentToSave = pendingDocument.current;
        if (!documentToSave) return;
        pendingDocument.current = null;
        try {
          const saved = await save.mutateAsync({
            id: sceneId,
            document: documentToSave,
            baseUpdatedAt: baseUpdatedAt.current,
          });
          baseUpdatedAt.current = saved.updatedAt;
        } catch (e) {
          setError(e instanceof Error ? e.message : 'Save failed');
        }
      });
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
    fireAndForget(
      'run blender operator: brush asset save',
      runOperator(() => brushAssetSave.mutateAsync({ sceneId, asset })),
    );
  };
  const deleteBrushAsset = (assetId: string) => {
    if (sceneId === null) return;
    fireAndForget(
      'run blender operator: brush asset delete',
      runOperator(() => brushAssetDelete.mutateAsync({ sceneId, assetId })),
    );
  };

  const selectedMesh = selected ? displayMesh(selected) : null;
  const statistics = selectedMesh ? meshStatistics(selectedMesh) : null;

  const runMeshOperator = (operator: MeshOperator) => {
    if (sceneId === null || !selected) return;
    fireAndForget(
      'run blender operator: mesh operator',
      runOperator(async () => {
        const result = await meshOperator.mutateAsync({
          sceneId,
          objectId: selected.id,
          operator,
        });
        setEditSelection({ vertices: [], edges: [], faces: [] });
        return result;
      }),
    );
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
    fireAndForget(
      'run blender operator: add object',
      runOperator(async () => {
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
      }),
    );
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
    fireAndForget(
      'run blender operator: import gltf',
      runOperator(() =>
        importGltf.mutateAsync({ sceneId, fileName: file.name, dataBase64: btoa(binary) }),
      ),
    );
  };

  useBlenderToolbar({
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
  });

  if (isPending) return <PanelLoading label="Loading 3D Model…" />;
  if (!session) return <SignInRequired description="Sign in to open the 3D Model editor." />;
  if (error && !document)
    return <PanelError title="3D Model" error={new Error(error)} onRetry={() => setError(null)} />;
  if (!document) return <PanelLoading label="Opening scene…" />;

  return (
    // Panel-scoped Blender keymap: the section takes click/programmatic
    // focus (tabIndex -1) and keys bubble from any focused control inside;
    // tab order enters through the panel's own controls.
    <section
      aria-label="3D Model"
      className="relative flex h-full min-h-0 outline-none"
      tabIndex={-1}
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
          fireAndForget(
            'run blender operator: paint stroke',
            runOperator(() =>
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
            ),
          );
        }}
        onSculptLasso={(polygon, normal) => {
          if (sceneId === null || !selected) return;
          fireAndForget(
            'run blender operator: sculpt mask by',
            runOperator(() =>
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
            ),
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
              data-highlight-active={object.id === selectedId || undefined}
              className={cn(
                'flex w-full items-center gap-2 rounded-md px-2 py-1 text-start text-sm',
                object.id !== selectedId && 'hover:bg-accent/50',
              )}
            >
              <Button
                variant="plain"
                size="none"
                type="button"
                onClick={() => setSelectedId(object.id)}
                className="flex min-w-0 flex-1 items-center gap-2 text-start"
              >
                <span className="min-w-0 flex-1 truncate">{object.name}</span>
                <span className="text-xs text-muted-foreground">{object.kind}</span>
              </Button>
              <Button
                variant="ghost"
                size="default"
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
              </Button>
            </div>
          ))}
          {document.objects.length === 0 && (
            <p className="px-1 py-2 text-sm text-muted-foreground">
              Empty scene. Add an object from the toolbar.
            </p>
          )}
        </div>
        {sceneId !== null && (
          <BlenderSceneProperties
            document={document}
            sceneId={sceneId}
            selected={selected}
            runOperator={runOperator}
            particleFrame={particleFrame}
            setParticleFrame={setParticleFrame}
            restoreWorkspaceOnOpen={restoreWorkspaceOnOpen}
            onRestoreWorkspaceOnOpenChange={(value) => {
              setRestoreWorkspaceOnOpen(value);
              // Turning restore back on resumes write-back from the
              // current scene layout.
              if (value) workspaceSyncBackRef.current = true;
            }}
          />
        )}
        {selected && (
          <BlenderObjectProperties
            document={document}
            selected={selected}
            sceneId={sceneId}
            selectedMesh={selectedMesh}
            editSelection={editSelection}
            sculptMode={sculptMode}
            paintMode={paintMode}
            sculptBrush={sculptBrush}
            paintBrush={paintBrush}
            brushAssets={brushAssets}
            materialUpdateTimer={materialUpdateTimer}
            updateSelected={updateSelected}
            runOperator={runOperator}
            applyBrushAsset={applyBrushAsset}
            saveBrushAsset={saveBrushAsset}
            deleteBrushAsset={deleteBrushAsset}
            setSculptBrush={setSculptBrush}
            setPaintBrush={setPaintBrush}
            setSelectedId={setSelectedId}
            setEditSelection={setEditSelection}
          />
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
    </section>
  );
}
