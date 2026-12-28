import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { cn } from 'cn';
import {
  Box,
  ChevronDown,
  ChevronUp,
  Circle,
  Download,
  Eye,
  EyeOff,
  Plus,
  Square,
  Trash2,
  Upload,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import * as Three from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { AccessibilitySection } from '@/components/cad/AccessibilitySection';
import { AssemblySection } from '@/components/cad/AssemblySection';
import { BodiesSection } from '@/components/cad/BodiesSection';
import { CamSection } from '@/components/cad/CamSection';
import { CollaborationSection } from '@/components/cad/CollaborationSection';
import { CustomisationSection } from '@/components/cad/CustomisationSection';
import { DocumentsSection } from '@/components/cad/DocumentsSection';
import { DrawingSection } from '@/components/cad/DrawingSection';
import { DressUpSection } from '@/components/cad/DressUpSection';
import { ElectronicsSection } from '@/components/cad/ElectronicsSection';
import { ExportSection } from '@/components/cad/ExportSection';
import { FormSection } from '@/components/cad/FormSection';
import { GenerativeSection } from '@/components/cad/GenerativeSection';
import { HistorySection } from '@/components/cad/HistorySection';
import { HoleThreadSection } from '@/components/cad/HoleThreadSection';
import { ImportSection } from '@/components/cad/ImportSection';
import { MaterialsSection } from '@/components/cad/MaterialsSection';
import { ModifySection } from '@/components/cad/ModifySection';
import { PatternSection } from '@/components/cad/PatternSection';
import { RenderSection } from '@/components/cad/RenderSection';
import { SheetMetalSection } from '@/components/cad/SheetMetalSection';
import { SimulationSection } from '@/components/cad/SimulationSection';
import { SketchSection } from '@/components/cad/SketchSection';
import { SurfaceSection } from '@/components/cad/SurfaceSection';
import { VerificationSection } from '@/components/cad/VerificationSection';
import { VersionsSection } from '@/components/cad/VersionsSection';
import { ViewportSection } from '@/components/cad/ViewportSection';
import { NumericInput } from '@/components/NumericInput';
import { PanelSidebar } from '@/components/PanelSidebar';
import { PanelError, PanelLoading, SignInRequired } from '@/components/PanelStates';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useSession } from '@/lib/auth-client';
import {
  altTextFor,
  cadAnnouncement,
  normalizeCadAccessibility,
  normalizeCadLocale,
} from '@/lib/cad/accessibility';
import { CAD_COMMANDS, normalizeCustomisation } from '@/lib/cad/customisation';
import { stampNewFeatures } from '@/lib/cad/bodies';
import {
  CAD_COMMANDS,
  cadNewDesignDefaults,
  cadPixelRatio,
  cadRecoveryIntervalMs,
  cadViewportBackground,
  cadViewportEdgeColour,
  formatCadLength,
  normalizeCustomisation,
  snapSketchPoint,
import { normalizeCadDocumentMeta } from '@/lib/cad/documents';
import { deleteFeatureWithHealing } from '@/lib/cad/history';
import { findAppearance, resolveAppearance } from '@/lib/cad/materials';
import { cycleColour, focalToFov, normalizeCadViewport } from '@/lib/cad/viewport';
import {
  type CadConstraint,
  type CadDesign,
  type CadFeature,
  type CadPointRef,
  type CadRecomputeResult,
  type CadSketchEntity,
  type CadSolidFeature,
  type CadSolveResult,
  constraintEntityIndexes,
  defaultCadDesign,
} from '@/lib/cad-types';
import { registerCommand } from '@/lib/keybindings';
import { omitUndefined } from '@/lib/omit-undefined';
import { useToolbarContributions } from '@/lib/toolbar';
import { useTRPC } from '@/lib/trpc';
import { useAppStore } from '@/store/app-store';

/** CAD editor panel (Fusion parity slices 1-3): sketch + solid feature
 * program, constraint solver + OCCT kernel server-side, three.js
 * viewport, STEP import/export. Tools live in the global toolbar;
 * browser tree + sketch + constraints are the panel's own sidebar. */

let featureCounter = 100;
function nextFeatureId(kind: string) {
  featureCounter += 1;
  return `${kind}-${featureCounter}`;
}

let constraintCounter = 100;
function nextConstraintId() {
  constraintCounter += 1;
  return `c${constraintCounter}`;
}

/** Dimension entry with inline units: 25, 25mm, 1in, 1/2in, 2.5cm. */
function parseDimensionInput(text: string): number | null {
  const match = text.trim().match(/^(-?[\d.]+(?:\/[\d.]+)?)\s*(mm|cm|in|")?$/i);
  if (!match) return null;
  const [numerator, denominator] = match[1].split('/').map(Number);
  const value = denominator ? numerator / denominator : numerator;
  if (!Number.isFinite(value)) return null;
  const unit = (match[2] ?? 'mm').toLowerCase();
  return value * (unit === 'cm' ? 10 : unit === 'mm' ? 1 : 25.4);
}

const CONSTRAINT_GLYPHS: Record<CadConstraint['kind'], string> = {
  coincident: '≡',
  pointOnObject: '∈',
  collinear: '∥≡',
  concentric: '◎',
  midpoint: '▽',
  tangent: '⌒',
  equal: '=',
  parallel: '∥',
  perpendicular: '⊥',
  horizontal: '─',
  vertical: '│',
  fix: '⚓',
  symmetry: '⇋',
  distance: '↔',
  distanceX: '↔x',
  distanceY: '↔y',
  length: '↔',
  radius: 'R',
  diameter: '⌀',
  angle: '∠',
  pointLineDistance: '↕',
};

function CadViewport({ result, design }: { result: CadRecomputeResult | null; design: CadDesign }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const meshRef = useRef<Three.Object3D | null>(null);
  const sceneRef = useRef<Three.Scene | null>(null);
  const cameraRef = useRef<Three.PerspectiveCamera | Three.OrthographicCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const rendererRef = useRef<Three.WebGLRenderer | null>(null);
  const gridRef = useRef<Three.GridHelper | null>(null);
  const axesRef = useRef<Three.AxesHelper | null>(null);
  const groundRef = useRef<Three.Mesh | null>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const renderer = new Three.WebGLRenderer({ antialias: true });
    renderer.localClippingEnabled = true;
    renderer.shadowMap.enabled = true;
    rendererRef.current = renderer;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    host.appendChild(renderer.domElement);
    const scene = new Three.Scene();
    scene.background = new Three.Color(0x18181b);
    sceneRef.current = scene;
    const camera = new Three.PerspectiveCamera(45, 1, 0.1, 10000);
    camera.position.set(90, -110, 80);
    camera.up.set(0, 0, 1);
    const controls = new OrbitControls(camera, renderer.domElement);
    cameraRef.current = camera;
    controlsRef.current = controls;
    controls.enableDamping = true;
    scene.add(new Three.AmbientLight(0xffffff, 0.7));
    const sun = new Three.DirectionalLight(0xffffff, 1.6);
    sun.position.set(80, -60, 140);
    scene.add(sun);
    const grid = new Three.GridHelper(200, 20, 0x3f3f46, 0x27272a);
    grid.rotation.x = Math.PI / 2;
    gridRef.current = grid;
    scene.add(grid);
    const axes = new Three.AxesHelper(60);
    axesRef.current = axes;
    scene.add(axes);
    const ground = new Three.Mesh(
      new Three.PlaneGeometry(400, 400),
      new Three.ShadowMaterial({ opacity: 0.25 }),
    );
    ground.receiveShadow = true;
    ground.visible = false;
    groundRef.current = ground;
    scene.add(ground);
    const resize = () => {
      const { clientWidth: w, clientHeight: h } = host;
      if (w === 0 || h === 0) return;
      renderer.setSize(w, h);
      const active = cameraRef.current ?? camera;
      if (active instanceof Three.PerspectiveCamera) active.aspect = w / h;
      active.updateProjectionMatrix();
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(host);
    let frame = 0;
    const loop = () => {
      frame = requestAnimationFrame(loop);
      controls.update();
      renderer.render(scene, cameraRef.current ?? camera);
    };
    loop();
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      controls.dispose();
      renderer.dispose();
      host.removeChild(renderer.domElement);
      sceneRef.current = null;
      meshRef.current = null;
    };
  }, []);

  // Viewport (§2): pose, camera mode/focal, background, grid/origin/
  // ground, orbit mode from design.viewport.
  useEffect(() => {
    const scene = sceneRef.current;
    const renderer = rendererRef.current;
    const controls = controlsRef.current;
    if (!scene || !renderer || !controls) return;
    const viewport = normalizeCadViewport(design.viewport);
    const prefs = normalizeCustomisation(design.customisation).preferences;
    scene.background = new Three.Color(cadViewportBackground(prefs, viewport.background));
    renderer.setPixelRatio(cadPixelRatio(prefs, window.devicePixelRatio));
    if (gridRef.current) gridRef.current.visible = viewport.gridVisible;
    if (axesRef.current) axesRef.current.visible = viewport.originVisible;
    if (groundRef.current) groundRef.current.visible = viewport.groundVisible;
    controls.autoRotate = viewport.orbitMode === 'turntable';
    controls.maxPolarAngle = viewport.orbitMode === 'constrained' ? Math.PI / 2 : Math.PI;
    const host = hostRef.current;
    const aspect = host && host.clientHeight > 0 ? host.clientWidth / host.clientHeight : 1;
    const { pose } = viewport;
    const position = new Three.Vector3(
      pose.target[0] + pose.direction[0] * pose.distance,
      pose.target[1] + pose.direction[1] * pose.distance,
      pose.target[2] + pose.direction[2] * pose.distance,
    );
    let camera = cameraRef.current;
    if (viewport.cameraMode === 'orthographic') {
      const half = pose.distance / 2;
      const ortho =
        camera instanceof Three.OrthographicCamera
          ? camera
          : new Three.OrthographicCamera(-half * aspect, half * aspect, half, -half, 0.1, 10000);
      ortho.left = -half * aspect;
      ortho.right = half * aspect;
      ortho.top = half;
      ortho.bottom = -half;
      camera = ortho;
    } else {
      const persp =
        camera instanceof Three.PerspectiveCamera
          ? camera
          : new Three.PerspectiveCamera(45, aspect, 0.1, 10000);
      persp.fov = focalToFov(viewport.focalLength);
      persp.aspect = aspect;
      camera = persp;
    }
    camera.position.copy(position);
    camera.up.set(pose.up[0], pose.up[1], pose.up[2]);
    camera.updateProjectionMatrix();
    cameraRef.current = camera;
    controls.object = camera;
    controls.target.set(pose.target[0], pose.target[1], pose.target[2]);
    controls.update();
  }, [design.viewport]);

  // Appearance (§10): the viewport renders the same resolved PBR
  // appearance agents read via cad.resolveAppearance — body material,
  // per-face overrides as geometry groups, decal + canvas planes.
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    if (meshRef.current) {
      scene.remove(meshRef.current);
      meshRef.current.traverse((object) => {
        if (object instanceof Three.Mesh) object.geometry.dispose();
      });
      meshRef.current = null;
    }
    const group = new Three.Group();
    const toMaterial = (appearanceId: string | undefined, faceIndex?: number) => {
      const appearance =
        faceIndex !== undefined
          ? resolveAppearance(design, faceIndex)
          : (findAppearance(design, appearanceId) ?? resolveAppearance(design));
      const texture = appearance.texture?.image.startsWith('data:')
        ? new Three.TextureLoader().load(appearance.texture.image)
        : undefined;
      if (texture && appearance.texture) {
        texture.wrapS = Three.RepeatWrapping;
        texture.wrapT = Three.RepeatWrapping;
        texture.repeat.setScalar(appearance.texture.scale);
        texture.rotation = (appearance.texture.rotation * Math.PI) / 180;
        texture.center.set(0.5, 0.5);
      }
      const viewport = normalizeCadViewport(design.viewport);
      const clippingPlanes = viewport.sectionEnabled
        ? [
            new Three.Plane(
              new Three.Vector3(
                viewport.sectionAxis === 'x' ? 1 : 0,
                viewport.sectionAxis === 'y' ? 1 : 0,
                viewport.sectionAxis === 'z' ? 1 : 0,
              ).multiplyScalar(viewport.sectionFlipped ? 1 : -1),
              viewport.sectionFlipped ? -viewport.sectionOffset : viewport.sectionOffset,
            ),
          ]
        : undefined;
      return new Three.MeshStandardMaterial(
        omitUndefined({
          color: new Three.Color(
            viewport.componentColourCycling ? cycleColour(0) : appearance.color,
          ),
          wireframe: viewport.displayStyle.startsWith('wireframe'),
          clippingPlanes,
          metalness: appearance.metalness,
          roughness: appearance.roughness,
          envMapIntensity: appearance.reflectivity,
          transparent: (appearance.opacity ?? 1) * viewport.bodyOpacity < 1,
          opacity: (appearance.opacity ?? 1) * viewport.bodyOpacity,
          map: texture,
          bumpMap: texture,
          bumpScale: appearance.texture?.bumpScale ?? 0,
        }),
      );
    };
    if (result && result.mesh.indices.length > 0) {
      const geometry = new Three.BufferGeometry();
      geometry.setAttribute('position', new Three.Float32BufferAttribute(result.mesh.positions, 3));
      geometry.setIndex(result.mesh.indices);
      geometry.computeVertexNormals();
      // Planar UVs (XY, 100 mm per tile) so appearance textures render.
      const positions = result.mesh.positions;
      const uvs = new Float32Array((positions.length / 3) * 2);
      for (let vertex = 0; vertex < positions.length / 3; vertex++) {
        uvs[vertex * 2] = positions[vertex * 3] / 100;
        uvs[vertex * 2 + 1] = positions[vertex * 3 + 1] / 100;
      }
      geometry.setAttribute('uv', new Three.BufferAttribute(uvs, 2));
      const overrides = design.faceAppearanceIds ?? {};
      const overrideFaces = Object.keys(overrides)
        .map(Number)
        .filter((face) => face * 3 < result.mesh.indices.length);
      if (overrideFaces.length > 0 && result.mesh.indices.length <= 60000) {
        const materials = [toMaterial(undefined)];
        const materialIndex = new Map<string, number>();
        for (const face of overrideFaces) {
          const id = overrides[String(face)];
          if (!materialIndex.has(id)) {
            materialIndex.set(id, materials.length);
            materials.push(toMaterial(id, face));
          }
        }
        const triangles = result.mesh.indices.length / 3;
        for (let face = 0; face < triangles; face++) {
          geometry.addGroup(face * 3, 3, materialIndex.get(overrides[String(face)]) ?? 0);
        }
        group.add(new Three.Mesh(geometry, materials));
      } else {
        group.add(new Three.Mesh(geometry, toMaterial(undefined)));
      }
      const viewport = normalizeCadViewport(design.viewport);
      if (
        viewport.displayStyle === 'shaded-edges' ||
        viewport.displayStyle === 'wireframe-hidden'
      ) {
        const edges = new Three.LineSegments(
          new Three.EdgesGeometry(
            geometry,
            viewport.hiddenLineQuality === 'high'
              ? 10
              : viewport.hiddenLineQuality === 'low'
                ? 45
                : 25,
          ),
          new Three.LineBasicMaterial({
            color: cadViewportEdgeColour(
              normalizeCustomisation(design.customisation).preferences,
            ),
            color: cadViewportEdgeColour(normalizeCustomisation(design.customisation).preferences),
          }),
        );
        group.add(edges);
      }
    }
    const loader = new Three.TextureLoader();
    for (const decal of design.decals ?? []) {
      const texture = decal.image.startsWith('data:') ? loader.load(decal.image) : undefined;
      const plane = new Three.Mesh(
        new Three.PlaneGeometry(decal.scale, decal.scale),
        new Three.MeshBasicMaterial(
          omitUndefined({
            map: texture,
            color: texture ? 0xffffff : 0xf59e0b,
            transparent: true,
            opacity: decal.opacity,
            side: Three.DoubleSide,
            depthWrite: false,
          }),
        ),
      );
      plane.position.set(...decal.position);
      plane.lookAt(
        decal.position[0] + decal.normal[0],
        decal.position[1] + decal.normal[1],
        decal.position[2] + decal.normal[2],
      );
      plane.rotateZ((decal.rotation * Math.PI) / 180);
      group.add(plane);
    }
    for (const canvas of design.canvases ?? []) {
      if (canvas.visible === false) continue;
      const texture = canvas.image.startsWith('data:') ? loader.load(canvas.image) : undefined;
      const plane = new Three.Mesh(
        new Three.PlaneGeometry(canvas.width, canvas.width * 0.75),
        new Three.MeshBasicMaterial(
          omitUndefined({
            map: texture,
            color: texture ? 0xffffff : 0x64748b,
            transparent: true,
            opacity: canvas.opacity,
            side: Three.DoubleSide,
            depthWrite: false,
          }),
        ),
      );
      plane.position.set(...canvas.origin);
      if (canvas.plane === 'XZ') plane.rotation.x = -Math.PI / 2;
      if (canvas.plane === 'YZ') plane.rotation.y = Math.PI / 2;
      group.add(plane);
    }
    scene.add(group);
    meshRef.current = group;
  }, [result, design]);

  return (
    <div
      ref={hostRef}
      className="min-h-0 flex-1"
      role="img"
      aria-label={altTextFor(
        normalizeCadAccessibility(design.accessibility),
        'design',
        '',
        'CAD viewport',
      )}
    />
  );
}

export function CadPanel() {
  const { i18n } = useTranslation();
  const { data: session, isPending } = useSession();
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [designId, setDesignId] = useState<number | null>(null);
  const [name, setName] = useState('Untitled design');
  const [design, setDesign] = useState<CadDesign>(defaultCadDesign);
  const [result, setResult] = useState<CadRecomputeResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [draftPoints, setDraftPoints] = useState<Array<[number, number]>>([]);
  const [selectedEntities, setSelectedEntities] = useState<number[]>([]);
  const [selectedFeatureId, setSelectedFeatureId] = useState<string | null>(null);
  const [solveResult, setSolveResult] = useState<CadSolveResult | null>(null);
  const dragRef = useRef<CadPointRef | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const baseUpdatedAt = useRef<string | undefined>(undefined);
  const saveTimer = useRef<number | null>(null);
  const [announcement, setAnnouncement] = useState({ polite: '', assertive: '' });
  const prevFeatureCount = useRef<number | null>(null);
  const prevError = useRef<string | null>(null);
  const announcePrefs = useRef({ accessibility: design.accessibility, language: i18n.language });
  announcePrefs.current = { accessibility: design.accessibility, language: i18n.language };
  const announce = useCallback((event: Parameters<typeof cadAnnouncement>[0]) => {
    const current = announcePrefs.current;
    if (!normalizeCadAccessibility(current.accessibility).prefs.announce) return;
    const next = cadAnnouncement(event, normalizeCadLocale(current.language));
    setAnnouncement((prev) => ({ ...prev, [next.politeness]: next.text }));
  }, []);
  useEffect(() => {
    const count = design.features.length;
    if (prevFeatureCount.current !== null && count > prevFeatureCount.current) {
      const added = design.features[count - 1];
      if (added) announce({ kind: 'feature-created', name: added.name });
    } else if (prevFeatureCount.current !== null && count < prevFeatureCount.current) {
      announce({ kind: 'recompute-ok', featureCount: count });
    }
    prevFeatureCount.current = count;
  }, [design.features, announce]);
  useEffect(() => {
    if (error && error !== prevError.current) {
      announce({ kind: 'recompute-error', message: error });
    }
    prevError.current = error;
  }, [error, announce]);
  useEffect(() => {
    if (solveResult) {
      announce({
        kind: 'solver-state',
        status: solveResult.status,
        dof: solveResult.dof,
      });
    }
  }, [solveResult, announce]);

  const list = useQuery({ ...trpc.cad.list.queryOptions(), enabled: !!session });
  const kernel = useQuery({ ...trpc.cad.kernelStatus.queryOptions(), enabled: !!session });
  const create = useMutation(trpc.cad.create.mutationOptions());
  const save = useMutation(trpc.cad.save.mutationOptions());
  const recompute = useMutation(trpc.cad.recompute.mutationOptions());
  const exportStep = useMutation(trpc.cad.exportStep.mutationOptions());
  const importStep = useMutation(trpc.cad.importStep.mutationOptions());
  const solveSketch = useMutation(trpc.cad.solveSketch.mutationOptions());

  const runRecompute = useCallback(
    async (doc: CadDesign) => {
      try {
        setResult(await recompute.mutateAsync({ document: doc }));
        setError(null);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Recompute failed');
      }
    },
    [recompute],
  );

  // biome-ignore lint/correctness/useExhaustiveDependencies: open-once effect guarded by designId
  useEffect(() => {
    if (!session || designId !== null || list.isPending) return;
    (async () => {
      try {
        const first = list.data?.[0];
        const row = first
          ? await queryClient.fetchQuery(trpc.cad.get.queryOptions({ id: first.id }))
          : await create.mutateAsync({ name: 'Untitled design', document: defaultCadDesign() });
        setDesignId(row.id);
        setName(row.name);
        setDesign(row.document);
        baseUpdatedAt.current = row.updatedAt;
        void runRecompute(row.document);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Could not open design');
      }
    })();
  }, [session, list.isPending, list.data]);

  const recoverySave = useMutation(trpc.cad.documents.recoverySave.mutationOptions());
  const designRef = useRef(design);
  designRef.current = design;
  const docMeta = normalizeCadDocumentMeta(design.documentMeta);
  const cadPrefs = normalizeCustomisation(design.customisation).preferences;
  // Crash-recovery snapshot on the autosave interval (§1): the
  // preferences interval (stock 300 s) wins, document meta is fallback.
  const recoveryIntervalMs =
    cadRecoveryIntervalMs(cadPrefs) ?? docMeta.autosave.intervalMinutes * 60_000;
  useEffect(() => {
    if (designId === null || !docMeta.autosave.enabled || docMeta.readOnly) return;
    const timer = window.setInterval(() => {
      void recoverySave
        .mutateAsync({ id: designId, document: designRef.current })
        .catch(() => undefined);
    }, recoveryIntervalMs);
    return () => window.clearInterval(timer);
  }, [
    designId,
    docMeta.autosave.enabled,
    recoveryIntervalMs,
    docMeta.readOnly,
    recoverySave.mutateAsync,
  ]);

  const applyDesign = (nextInput: CadDesign) => {
    // Features added by any section land in the active component (§4).
    const next = stampNewFeatures(design, nextInput);
    setDesign(next);
    void runRecompute(next);
    if (designId === null || normalizeCadDocumentMeta(next.documentMeta).readOnly) return;
    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(async () => {
      try {
        const saved = await save.mutateAsync({
          id: designId,
          document: next,
          baseUpdatedAt: baseUpdatedAt.current,
        });
        baseUpdatedAt.current = saved.updatedAt;
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Save failed');
      }
    }, 600);
  };

  const sketch = design.features.find((f) => f.kind === 'sketch');
  const extrude = design.features.find((f) => f.kind === 'extrude');

  const sketchConstraints: CadConstraint[] =
    sketch?.kind === 'sketch' ? (sketch.constraints ?? []) : [];

  /** Solve on the server, then apply solved entities + diagnostics. */
  const applySketch = async (
    entities: CadSketchEntity[],
    constraints: CadConstraint[],
    drag?: { point: CadPointRef; x: number; y: number },
  ) => {
    if (!sketch) return;
    try {
      const solved = await solveSketch.mutateAsync({ entities, constraints, drag });
      setSolveResult(solved);
      applyDesign({
        ...design,
        features: design.features.map((f) =>
          f.id === sketch.id && f.kind === 'sketch'
            ? { ...f, entities: solved.entities, constraints }
            : f,
        ),
      });
      if (!solved.solved) {
        setError(`Conflicting constraints: ${solved.conflictingConstraintIds.join(', ')}`);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Sketch solve failed');
    }
  };

  const setSketchEntities = (entities: CadSketchEntity[], constraints: CadConstraint[] = []) => {
    setSelectedEntities([]);
    void applySketch(entities, constraints);
  };

  const addRectangle = () => {
    const preset = defaultCadDesign().features[0];
    if (preset.kind === 'sketch') setSketchEntities(preset.entities, preset.constraints ?? []);
  };

  const addCircle = () =>
    setSketchEntities(
      [{ type: 'circle', cx: 0, cy: 0, r: 20 }],
      [
        { id: nextConstraintId(), kind: 'fix', point: { entity: 0, point: 'center' }, x: 0, y: 0 },
        { id: nextConstraintId(), kind: 'diameter', entity: 0, value: 40 },
      ],
    );

  const closeDraft = () => {
    if (draftPoints.length < 3) return;
    const entities: CadSketchEntity[] = draftPoints.map(([x1, y1], i) => {
      const [x2, y2] = draftPoints[(i + 1) % draftPoints.length];
      return { type: 'line', x1, y1, x2, y2 };
    });
    // Constraint inference: coincident corners, near-axis lines snap H/V.
    const inferred: CadConstraint[] = entities.flatMap((entity, i) => {
      const list: CadConstraint[] = [
        {
          id: nextConstraintId(),
          kind: 'coincident',
          a: { entity: i, point: 'end' },
          b: { entity: (i + 1) % entities.length, point: 'start' },
        },
      ];
      if (entity.type === 'line' && cadPrefs.sketchInference) {
        if (Math.abs(entity.y2 - entity.y1) <= 1 && Math.abs(entity.x2 - entity.x1) > 5) {
          list.push({ id: nextConstraintId(), kind: 'horizontal', entity: i });
        } else if (Math.abs(entity.x2 - entity.x1) <= 1 && Math.abs(entity.y2 - entity.y1) > 5) {
          list.push({ id: nextConstraintId(), kind: 'vertical', entity: i });
        }
      }
      return list;
    });
    setDraftPoints([]);
    setSketchEntities(entities, inferred);
  };

  const addConstraint = (constraint: CadConstraint) => {
    if (sketch?.kind !== 'sketch') return;
    void applySketch(sketch.entities, [...sketchConstraints, constraint]);
  };

  const addSolidFeature = (feature: CadSolidFeature) => {
    setSelectedFeatureId(feature.id);
    applyDesign({ ...design, features: [...design.features, feature] });
  };

  const updateFeature = (id: string, patch: Partial<CadSolidFeature>) => {
    applyDesign({
      ...design,
      features: design.features.map((f) =>
        f.id === id && f.kind !== 'sketch' ? ({ ...f, ...patch } as CadFeature) : f,
      ),
    });
  };

  const moveFeature = (id: string, delta: number) => {
    const index = design.features.findIndex((f) => f.id === id);
    const target = index + delta;
    if (index < 0 || target < 0 || target >= design.features.length) return;
    const features = [...design.features];
    [features[index], features[target]] = [features[target], features[index]];
    applyDesign({ ...design, features });
  };

  const selectedFeature = design.features.find(
    (f): f is CadSolidFeature => f.id === selectedFeatureId && f.kind !== 'sketch',
  );

  const entityPoint = (entity: CadSketchEntity, point: CadPointRef['point']): [number, number] => {
    if (entity.type === 'circle') return [entity.cx, entity.cy];
    if (point === 'start') return [entity.x1, entity.y1];
    if (point === 'end') return [entity.x2, entity.y2];
    if (entity.type === 'arc' && point === 'mid') return [entity.xm, entity.ym];
    return [(entity.x1 + entity.x2) / 2, (entity.y1 + entity.y2) / 2];
  };

  const downloadStep = async () => {
    try {
      const { dataBase64 } = await exportStep.mutateAsync({ document: design });
      const bytes = Uint8Array.from(atob(dataBase64), (c) => c.charCodeAt(0));
      const url = URL.createObjectURL(new Blob([bytes], { type: 'application/step' }));
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `${name || 'design'}.step`;
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'STEP export failed');
    }
  };

  const uploadStep = async (file: File) => {
    try {
      const buffer = new Uint8Array(await file.arrayBuffer());
      let binary = '';
      for (let i = 0; i < buffer.length; i += 0x8000) {
        binary += String.fromCharCode(...buffer.subarray(i, i + 0x8000));
      }
      const imported = await importStep.mutateAsync({
        name: file.name.replace(/\.(step|stp)$/i, ''),
        dataBase64: btoa(binary),
      });
      setResult(imported);
      setName(imported.name);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'STEP import failed');
    }
  };

  const newDesign = async () => {
    try {
      const row = await create.mutateAsync({
        name: 'Untitled design',
        document: { ...defaultCadDesign(), ...cadNewDesignDefaults(cadPrefs) },
      });
      setDesignId(row.id);
      setName(row.name);
      setDesign(row.document);
      baseUpdatedAt.current = row.updatedAt;
      void runRecompute(row.document);
      await queryClient.invalidateQueries({ queryKey: trpc.cad.list.queryKey() });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not create design');
    }
  };

  // Fusion-default keybindings (§17): catalogue commands registered in
  // the shell registry (rebindable, conflict-checked), gated to the
  // active CAD panel so single letters never steal other panels.
  const cadCommandHandlers = {
    'cad.sketch.line': () =>
      sketch?.kind === 'sketch' &&
      setSketchEntities(
        [...sketch.entities, { type: 'line', x1: -20, y1: 0, x2: 20, y2: 0 }],
        sketchConstraints,
      ),
    'cad.sketch.circle': addCircle,
    'cad.sketch.rectangle': addRectangle,
    'cad.sketch.arc': () =>
      sketch?.kind === 'sketch' &&
      setSketchEntities(
        [...sketch.entities, { type: 'arc', x1: -20, y1: 0, xm: 0, ym: 15, x2: 20, y2: 0 }],
        sketchConstraints,
      ),
    'cad.sketch.dimension': () => {
      const entity = sketch?.kind === 'sketch' ? sketch.entities[selectedEntities[0] ?? 0] : null;
      if (!entity) return;
      addConstraint({
        id: nextConstraintId(),
        kind: entity.type === 'circle' ? 'diameter' : 'length',
        entity: selectedEntities[0] ?? 0,
        value: entity.type === 'circle' ? entity.r * 2 : 40,
      });
    },
    'cad.sketch.close': closeDraft,
    'cad.solid.extrude': () =>
      sketch &&
      !extrude &&
      addSolidFeature({
        id: nextFeatureId('extrude'),
        kind: 'extrude',
        name: 'Extrude',
        sketchId: sketch.id,
        depth: 10,
        operation: 'join',
      }),
    'cad.solid.pressPull': () => {
      if (extrude?.kind !== 'extrude') return;
      applyDesign({
        ...design,
        features: design.features.map((f) =>
          f.id === extrude.id && f.kind === 'extrude' ? { ...f, depth: f.depth + 1 } : f,
        ),
      });
    },
    'cad.solid.revolve': () =>
      sketch &&
      addSolidFeature({
        id: nextFeatureId('revolve'),
        kind: 'revolve',
        name: 'Revolve',
        sketchId: sketch.id,
        axis: 'y',
        angle: 360,
        operation: 'join',
      }),
    'cad.solid.fillet': () =>
      addSolidFeature({
        id: nextFeatureId('fillet'),
        kind: 'fillet',
        name: 'Fillet',
        radius: 2,
        edges: 'vertical',
      }),
    'cad.solid.chamfer': () =>
      addSolidFeature({
        id: nextFeatureId('chamfer'),
        kind: 'chamfer',
        name: 'Chamfer',
        distance: 2,
        edges: 'vertical',
      }),
    'cad.solid.hole': () =>
      addSolidFeature({
        id: nextFeatureId('hole'),
        kind: 'hole',
        name: 'Hole',
        position: [0, 0],
        diameter: 6,
        depth: 10,
        holeType: 'simple',
      }),
    'cad.solid.box': () =>
      addSolidFeature({
        id: nextFeatureId('box'),
        kind: 'primitive',
        name: 'Box',
        shape: 'box',
        size: [20, 20, 10],
        origin: [0, 0, 5],
        operation: 'join',
      }),
    'cad.solid.cylinder': () =>
      addSolidFeature({
        id: nextFeatureId('cylinder'),
        kind: 'primitive',
        name: 'Cylinder',
        shape: 'cylinder',
        size: [10, 10, 0],
        origin: [0, 0, 5],
        operation: 'join',
      }),
    'cad.inspect.measure': () =>
      setError(
        result
          ? `Measure: volume ${result.mass.volume.toFixed(1)} mm³ · size ${result.mass.bbox.max
              .map((value, i) => formatCadLength(cadPrefs, value - result.mass.bbox.min[i]))
              .join(' × ')}`
          : 'Measure: recompute first',
      ),
    'cad.design.new': () => void newDesign(),
    'cad.design.save': () => applyDesign(design),
    'cad.shortcutBar': () =>
      setError(
        `Shortcut bar: ${normalizeCustomisation(design.customisation).shortcutBar.join(', ')}`,
      ),
  } as Record<string, () => void>;
  const cadCommandHandlersRef = useRef(cadCommandHandlers);
  cadCommandHandlersRef.current = cadCommandHandlers;
  useEffect(() => {
    const disposers = CAD_COMMANDS.map((command) =>
      registerCommand({
        id: command.id,
        label: command.label,
        category: `CAD · ${command.workspace}`,
        defaultBinding: command.defaultBinding,
        when: () => useAppStore.getState().activePanelId === 'cad',
        handler: () => cadCommandHandlersRef.current[command.id]?.(),
      }),
    );
    return () => {
      for (const dispose of disposers) dispose();
    };
  }, []);

  useToolbarContributions('cad', {
    actions: [
      { id: 'cad.new', label: 'New design', icon: Plus, onSelect: () => void newDesign() },
      {
        id: 'cad.sketch',
        label: 'Sketch',
        icon: Square,
        submenu: [
          { id: 'cad.sketch.rectangle', label: 'Rectangle', icon: Square, onSelect: addRectangle },
          { id: 'cad.sketch.circle', label: 'Circle', icon: Circle, onSelect: addCircle },
          {
            id: 'cad.sketch.close',
            label: 'Close profile',
            icon: Box,
            disabled: draftPoints.length < 3,
            onSelect: closeDraft,
          },
        ],
      },
      {
        id: 'cad.constrain',
        label: 'Constrain',
        icon: Square,
        disabled: selectedEntities.length === 0,
        submenu: [
          {
            id: 'cad.constrain.horizontal',
            label: 'Horizontal',
            disabled: selectedEntities.length !== 1,
            onSelect: () =>
              addConstraint({
                id: nextConstraintId(),
                kind: 'horizontal',
                entity: selectedEntities[0],
              }),
          },
          {
            id: 'cad.constrain.vertical',
            label: 'Vertical',
            disabled: selectedEntities.length !== 1,
            onSelect: () =>
              addConstraint({
                id: nextConstraintId(),
                kind: 'vertical',
                entity: selectedEntities[0],
              }),
          },
          {
            id: 'cad.constrain.length',
            label: 'Length dimension',
            disabled: selectedEntities.length !== 1,
            onSelect: () => {
              const entity =
                sketch?.kind === 'sketch' ? sketch.entities[selectedEntities[0]] : null;
              if (!entity) return;
              const [x1, y1] = entityPoint(entity, 'start');
              const [x2, y2] = entityPoint(entity, 'end');
              addConstraint({
                id: nextConstraintId(),
                kind: entity.type === 'circle' ? 'diameter' : 'length',
                entity: selectedEntities[0],
                value: entity.type === 'circle' ? entity.r * 2 : Math.hypot(x2 - x1, y2 - y1),
              });
            },
          },
          {
            id: 'cad.constrain.parallel',
            label: 'Parallel',
            disabled: selectedEntities.length !== 2,
            onSelect: () =>
              addConstraint({
                id: nextConstraintId(),
                kind: 'parallel',
                a: selectedEntities[0],
                b: selectedEntities[1],
              }),
          },
          {
            id: 'cad.constrain.perpendicular',
            label: 'Perpendicular',
            disabled: selectedEntities.length !== 2,
            onSelect: () =>
              addConstraint({
                id: nextConstraintId(),
                kind: 'perpendicular',
                a: selectedEntities[0],
                b: selectedEntities[1],
              }),
          },
          {
            id: 'cad.constrain.equal',
            label: 'Equal',
            disabled: selectedEntities.length !== 2,
            onSelect: () =>
              addConstraint({
                id: nextConstraintId(),
                kind: 'equal',
                a: selectedEntities[0],
                b: selectedEntities[1],
              }),
          },
          {
            id: 'cad.constrain.tangent',
            label: 'Tangent',
            disabled: selectedEntities.length !== 2,
            onSelect: () =>
              addConstraint({
                id: nextConstraintId(),
                kind: 'tangent',
                a: selectedEntities[0],
                b: selectedEntities[1],
              }),
          },
          {
            id: 'cad.constrain.coincident',
            label: 'Coincident endpoints',
            disabled: selectedEntities.length !== 2,
            onSelect: () => {
              if (sketch?.kind !== 'sketch') return;
              const [first, second] = selectedEntities;
              let best: { a: CadPointRef; b: CadPointRef; distance: number } | null = null;
              for (const pa of ['start', 'end'] as const) {
                for (const pb of ['start', 'end'] as const) {
                  const [ax, ay] = entityPoint(sketch.entities[first], pa);
                  const [bx, by] = entityPoint(sketch.entities[second], pb);
                  const distance = Math.hypot(ax - bx, ay - by);
                  if (!best || distance < best.distance) {
                    best = {
                      a: { entity: first, point: pa },
                      b: { entity: second, point: pb },
                      distance,
                    };
                  }
                }
              }
              if (best)
                addConstraint({ id: nextConstraintId(), kind: 'coincident', a: best.a, b: best.b });
            },
          },
        ],
      },
      {
        id: 'cad.solid',
        label: 'Solid',
        icon: Box,
        submenu: [
          {
            id: 'cad.solid.box',
            label: 'Box',
            onSelect: () =>
              addSolidFeature({
                id: nextFeatureId('box'),
                kind: 'primitive',
                name: 'Box',
                shape: 'box',
                size: [20, 20, 10],
                origin: [0, 0, 5],
                operation: 'join',
              }),
          },
          {
            id: 'cad.solid.cylinder',
            label: 'Cylinder',
            onSelect: () =>
              addSolidFeature({
                id: nextFeatureId('cylinder'),
                kind: 'primitive',
                name: 'Cylinder',
                shape: 'cylinder',
                size: [10, 10, 0],
                origin: [0, 0, 5],
                operation: 'join',
              }),
          },
          {
            id: 'cad.solid.sphere',
            label: 'Sphere',
            onSelect: () =>
              addSolidFeature({
                id: nextFeatureId('sphere'),
                kind: 'primitive',
                name: 'Sphere',
                shape: 'sphere',
                size: [10, 0, 0],
                origin: [0, 0, 10],
                operation: 'join',
              }),
          },
          {
            id: 'cad.solid.revolve',
            label: 'Revolve sketch',
            disabled: !sketch,
            onSelect: () =>
              sketch &&
              addSolidFeature({
                id: nextFeatureId('revolve'),
                kind: 'revolve',
                name: 'Revolve',
                sketchId: sketch.id,
                axis: 'y',
                angle: 360,
                operation: 'join',
              }),
          },
          {
            id: 'cad.solid.fillet',
            label: 'Fillet vertical edges',
            onSelect: () =>
              addSolidFeature({
                id: nextFeatureId('fillet'),
                kind: 'fillet',
                name: 'Fillet',
                radius: 2,
                edges: 'vertical',
              }),
          },
          {
            id: 'cad.solid.chamfer',
            label: 'Chamfer vertical edges',
            onSelect: () =>
              addSolidFeature({
                id: nextFeatureId('chamfer'),
                kind: 'chamfer',
                name: 'Chamfer',
                distance: 2,
                edges: 'vertical',
              }),
          },
          {
            id: 'cad.solid.shell',
            label: 'Shell (open top)',
            onSelect: () =>
              addSolidFeature({
                id: nextFeatureId('shell'),
                kind: 'shell',
                name: 'Shell',
                thickness: 2,
                openFaces: 'top',
              }),
          },
          {
            id: 'cad.solid.draft',
            label: 'Draft faces',
            onSelect: () =>
              addSolidFeature({
                id: nextFeatureId('draft'),
                kind: 'draft',
                name: 'Draft',
                angle: 5,
              }),
          },
          {
            id: 'cad.solid.hole',
            label: 'Hole (through)',
            onSelect: () =>
              addSolidFeature({
                id: nextFeatureId('hole'),
                kind: 'hole',
                name: 'Hole',
                position: [0, 0],
                diameter: 6,
                depth: 10,
                throughAll: true,
                holeType: 'simple',
              }),
          },
          {
            id: 'cad.solid.mirror',
            label: 'Mirror (YZ plane)',
            onSelect: () =>
              addSolidFeature({
                id: nextFeatureId('mirror'),
                kind: 'mirror',
                name: 'Mirror',
                plane: 'YZ',
                offset: 0,
                operation: 'join',
              }),
          },
          {
            id: 'cad.solid.patternRect',
            label: 'Rectangular pattern',
            onSelect: () =>
              addSolidFeature({
                id: nextFeatureId('pattern'),
                kind: 'pattern',
                name: 'Rectangular pattern',
                patternType: 'rectangular',
                counts: [2, 1, 1],
                spacing: [60, 0, 0],
              }),
          },
          {
            id: 'cad.solid.patternCirc',
            label: 'Circular pattern',
            onSelect: () =>
              addSolidFeature({
                id: nextFeatureId('pattern'),
                kind: 'pattern',
                name: 'Circular pattern',
                patternType: 'circular',
                count: 4,
                totalAngle: 360,
                axis: 'z',
              }),
          },
          {
            id: 'cad.solid.sweep',
            label: 'Sweep sketch',
            disabled: !sketch,
            onSelect: () =>
              sketch &&
              addSolidFeature({
                id: nextFeatureId('sweep'),
                kind: 'sweep',
                name: 'Sweep',
                sketchId: sketch.id,
                path: [
                  [0, 0, 0],
                  [0, 0, 30],
                  [30, 0, 30],
                ],
                operation: 'join',
              }),
          },
          {
            id: 'cad.solid.loft',
            label: 'Loft sketch (tapered)',
            disabled: !sketch,
            onSelect: () =>
              sketch &&
              addSolidFeature({
                id: nextFeatureId('loft'),
                kind: 'loft',
                name: 'Loft',
                sections: [
                  { sketchId: sketch.id, z: 0, scale: 1 },
                  { sketchId: sketch.id, z: 30, scale: 0.5 },
                ],
                operation: 'join',
              }),
          },
          {
            id: 'cad.solid.coil',
            label: 'Coil',
            onSelect: () =>
              addSolidFeature({
                id: nextFeatureId('coil'),
                kind: 'coil',
                name: 'Coil',
                radius: 15,
                height: 30,
                revolutions: 3,
                sectionDiameter: 4,
                origin: [0, 0, 0],
                operation: 'join',
              }),
          },
          {
            id: 'cad.solid.pipe',
            label: 'Pipe',
            onSelect: () =>
              addSolidFeature({
                id: nextFeatureId('pipe'),
                kind: 'pipe',
                name: 'Pipe',
                path: [
                  [0, 0, 0],
                  [0, 0, 30],
                  [30, 0, 30],
                ],
                diameter: 8,
                hollowThickness: 1.5,
                operation: 'join',
              }),
          },
          {
            id: 'cad.solid.split',
            label: 'Split body (XY plane)',
            onSelect: () =>
              addSolidFeature({
                id: nextFeatureId('split'),
                kind: 'split',
                name: 'Split',
                plane: 'XY',
                offset: 5,
                keep: 'both',
              }),
          },
          {
            id: 'cad.solid.thinExtrude',
            label: 'Thin-wall extrude sketch',
            disabled: !sketch,
            onSelect: () =>
              sketch &&
              addSolidFeature({
                id: nextFeatureId('extrude'),
                kind: 'extrude',
                name: 'Thin extrude',
                sketchId: sketch.id,
                depth: 20,
                thinWall: 2,
                thinSide: 'inside',
                operation: 'join',
              }),
          },
          {
            id: 'cad.solid.throughAll',
            label: 'Extrude cut through all',
            disabled: !sketch,
            onSelect: () =>
              sketch &&
              addSolidFeature({
                id: nextFeatureId('extrude'),
                kind: 'extrude',
                name: 'Through-all cut',
                sketchId: sketch.id,
                depth: 1,
                extent: 'through-all',
                operation: 'cut',
              }),
          },
          {
            id: 'cad.solid.rib',
            label: 'Rib from sketch',
            disabled: !sketch,
            onSelect: () =>
              sketch &&
              addSolidFeature({
                id: nextFeatureId('rib'),
                kind: 'rib',
                name: 'Rib',
                sketchId: sketch.id,
                ribType: 'rib',
                thickness: 3,
                depth: 20,
                operation: 'join',
              }),
          },
          {
            id: 'cad.solid.offsetFace',
            label: 'Offset top face',
            onSelect: () =>
              addSolidFeature({
                id: nextFeatureId('offsetFace'),
                kind: 'offsetFace',
                name: 'Offset face',
                face: 'top',
                distance: 5,
              }),
          },
          {
            id: 'cad.solid.splitFace',
            label: 'Split face (XY plane)',
            onSelect: () =>
              addSolidFeature({
                id: nextFeatureId('splitFace'),
                kind: 'splitFace',
                name: 'Split face',
                plane: 'XY',
                offset: 5,
              }),
          },
        ],
      },
      {
        id: 'cad.construct',
        label: 'Construct',
        icon: Square,
        submenu: [
          {
            id: 'cad.construct.planeOffset',
            label: 'Offset plane',
            onSelect: () =>
              addSolidFeature({
                id: nextFeatureId('plane'),
                kind: 'constructionPlane',
                name: 'Offset plane',
                mode: 'offset',
                basePlane: 'XY',
                offset: 20,
                visible: true,
              }),
          },
          {
            id: 'cad.construct.planeAngle',
            label: 'Plane at angle',
            onSelect: () =>
              addSolidFeature({
                id: nextFeatureId('plane'),
                kind: 'constructionPlane',
                name: 'Angled plane',
                mode: 'angle',
                basePlane: 'XY',
                offset: 0,
                angle: 45,
                rotationAxis: 'x',
                visible: true,
              }),
          },
          {
            id: 'cad.construct.planeMid',
            label: 'Midplane',
            onSelect: () =>
              addSolidFeature({
                id: nextFeatureId('plane'),
                kind: 'constructionPlane',
                name: 'Midplane',
                mode: 'midplane',
                basePlane: 'XY',
                offset: 0,
                offset2: 20,
                visible: true,
              }),
          },
          {
            id: 'cad.construct.axis',
            label: 'Construction axis',
            onSelect: () =>
              addSolidFeature({
                id: nextFeatureId('axis'),
                kind: 'constructionAxis',
                name: 'Axis',
                mode: 'two-points',
                origin: [0, 0, 0],
                end: [0, 0, 50],
                visible: true,
              }),
          },
          {
            id: 'cad.construct.point',
            label: 'Construction point',
            onSelect: () =>
              addSolidFeature({
                id: nextFeatureId('point'),
                kind: 'constructionPoint',
                name: 'Point',
                position: [0, 0, 20],
                visible: true,
              }),
          },
          {
            id: 'cad.construct.sketchOnPlane',
            label: 'Sketch on latest plane',
            disabled: !sketch || !design.features.some((f) => f.kind === 'constructionPlane'),
            onSelect: () => {
              const plane = [...design.features]
                .reverse()
                .find((f) => f.kind === 'constructionPlane');
              if (!sketch || !plane) return;
              applyDesign({
                ...design,
                features: design.features.map((f) =>
                  f.id === sketch.id && f.kind === 'sketch' ? { ...f, planeId: plane.id } : f,
                ),
              });
            },
          },
        ],
      },
      {
        id: 'cad.surface',
        label: 'Surface',
        icon: Circle,
        submenu: [
          {
            id: 'cad.surface.extrude',
            label: 'Extrude surface',
            disabled: !sketch,
            onSelect: () =>
              sketch &&
              addSolidFeature({
                id: nextFeatureId('surface'),
                kind: 'surfaceExtrude',
                name: 'Surface extrude',
                sketchId: sketch.id,
                depth: 20,
                operation: 'new',
              }),
          },
          {
            id: 'cad.surface.revolve',
            label: 'Revolve surface',
            disabled: !sketch,
            onSelect: () =>
              sketch &&
              addSolidFeature({
                id: nextFeatureId('surface'),
                kind: 'surfaceRevolve',
                name: 'Surface revolve',
                sketchId: sketch.id,
                axis: 'y',
                angle: 360,
                operation: 'new',
              }),
          },
          {
            id: 'cad.surface.loft',
            label: 'Loft surface',
            disabled: !sketch,
            onSelect: () =>
              sketch &&
              addSolidFeature({
                id: nextFeatureId('surface'),
                kind: 'surfaceLoft',
                name: 'Surface loft',
                sections: [
                  { sketchId: sketch.id, z: 0, scale: 1 },
                  { sketchId: sketch.id, z: 30, scale: 0.5 },
                ],
                ruled: true,
                operation: 'new',
              }),
          },
          {
            id: 'cad.surface.patch',
            label: 'Patch',
            disabled: !sketch,
            onSelect: () =>
              sketch &&
              addSolidFeature({
                id: nextFeatureId('patch'),
                kind: 'patch',
                name: 'Patch',
                sketchId: sketch.id,
                z: 0,
                operation: 'new',
              }),
          },
          {
            id: 'cad.surface.offset',
            label: 'Offset surface',
            onSelect: () =>
              addSolidFeature({
                id: nextFeatureId('offsetSurface'),
                kind: 'offsetSurface',
                name: 'Offset surface',
                distance: 2,
              }),
          },
          {
            id: 'cad.surface.thicken',
            label: 'Thicken',
            onSelect: () =>
              addSolidFeature({
                id: nextFeatureId('thicken'),
                kind: 'thicken',
                name: 'Thicken',
                thickness: 2,
                side: 'outside',
              }),
          },
          {
            id: 'cad.surface.stitch',
            label: 'Stitch',
            onSelect: () =>
              addSolidFeature({
                id: nextFeatureId('stitch'),
                kind: 'stitch',
                name: 'Stitch',
                tolerance: 0.001,
              }),
          },
          {
            id: 'cad.surface.unstitch',
            label: 'Unstitch',
            onSelect: () =>
              addSolidFeature({
                id: nextFeatureId('unstitch'),
                kind: 'unstitch',
                name: 'Unstitch',
              }),
          },
          {
            id: 'cad.surface.reverse',
            label: 'Reverse normal',
            onSelect: () =>
              addSolidFeature({
                id: nextFeatureId('reverseNormal'),
                kind: 'reverseNormal',
                name: 'Reverse normal',
              }),
          },
        ],
      },

      {
        id: 'cad.sheetMetal',
        label: 'Sheet Metal',
        icon: Square,
        submenu: [
          {
            id: 'cad.sheetMetal.flange',
            label: 'Base flange (sketch)',
            disabled: !sketch,
            onSelect: () =>
              sketch &&
              addSolidFeature({
                id: nextFeatureId('flange'),
                kind: 'flange',
                name: 'Base flange',
                sketchId: sketch.id,
                operation: 'new',
              }),
          },
          ...(['north', 'south', 'east', 'west'] as const).map((edge) => ({
            id: `cad.sheetMetal.edgeFlange.${edge}`,
            label: `Edge flange ${edge}`,
            onSelect: () =>
              addSolidFeature({
                id: nextFeatureId('edgeFlange'),
                kind: 'edgeFlange' as const,
                name: `Edge flange ${edge}`,
                edges: [edge],
                height: 20,
                angle: 90,
              }),
          })),
          {
            id: 'cad.sheetMetal.edgeFlange.all',
            label: 'Edge flange all edges (tray)',
            onSelect: () =>
              addSolidFeature({
                id: nextFeatureId('edgeFlange'),
                kind: 'edgeFlange',
                name: 'Tray flanges',
                edges: ['north', 'south', 'east', 'west'],
                height: 20,
                angle: 90,
                cornerTreatment: 'miter',
              }),
          },
          {
            id: 'cad.sheetMetal.hem',
            label: 'Hem north (closed)',
            onSelect: () =>
              addSolidFeature({
                id: nextFeatureId('hem'),
                kind: 'hem',
                name: 'Hem',
                edge: 'north',
                hemType: 'closed',
                length: 10,
              }),
          },
          {
            id: 'cad.sheetMetal.contourFlange',
            label: 'Contour flange north',
            onSelect: () =>
              addSolidFeature({
                id: nextFeatureId('contourFlange'),
                kind: 'contourFlange',
                name: 'Contour flange',
                edge: 'north',
                profile: [
                  [0, 0],
                  [0, 15],
                  [10, 15],
                ],
              }),
          },
          {
            id: 'cad.sheetMetal.bend',
            label: 'Bend north edge',
            onSelect: () =>
              addSolidFeature({
                id: nextFeatureId('bend'),
                kind: 'bend',
                name: 'Bend',
                edge: 'north',
                distanceFromEdge: 24,
                angle: 90,
              }),
          },
          {
            id: 'cad.sheetMetal.punch',
            label: 'Punch slot',
            onSelect: () =>
              addSolidFeature({
                id: nextFeatureId('punch'),
                kind: 'punch',
                name: 'Punch',
                shape: 'slot',
                position: [0, 0],
                diameter: 6,
                size: 16,
              }),
          },
          {
            id: 'cad.sheetMetal.unfold',
            label: 'Unfold (flatten bends)',
            onSelect: () =>
              addSolidFeature({
                id: nextFeatureId('unfold'),
                kind: 'unfold',
                name: 'Unfold',
              }),
          },
        ],
      },

      {
        id: 'cad.exportStep',
        label: 'Export STEP',
        icon: Download,
        onSelect: () => void downloadStep(),
      },
      {
        id: 'cad.importStep',
        label: 'Import STEP',
        icon: Upload,
        onSelect: () => fileRef.current?.click(),
      },
    ],
  });

  if (isPending) return <PanelLoading label="Loading CAD…" />;
  if (!session) return <SignInRequired />;

  return (
    <div className="flex h-full min-h-0">
      <div className="sr-only" role="status" aria-live="polite">
        {announcement.polite}
      </div>
      <div className="sr-only" role="alert" aria-live="assertive">
        {announcement.assertive}
      </div>
      <PanelSidebar
        id="cad"
        side="left"
        defaultWidth={256}
        className="flex flex-col gap-3 overflow-y-auto border-r border-border p-3"
      >
        <Input
          value={name}
          aria-label="Design name"
          onChange={(event) => setName(event.target.value)}
          onBlur={() => {
            if (designId !== null) {
              void save
                .mutateAsync({ id: designId, name, baseUpdatedAt: baseUpdatedAt.current })
                .then((saved) => {
                  baseUpdatedAt.current = saved.updatedAt;
                })
                .catch(() => undefined);
            }
          }}
        />
        <div className="text-xs text-muted-foreground">
          {kernel.data?.installed
            ? `Kernel: OpenCascade (server)`
            : 'Kernel: not installed on server'}
        </div>
        <div>
          <div className="mb-1 text-xs font-medium text-muted-foreground">Timeline</div>
          <ul className="space-y-1">
            {design.features.map((feature, featureIndex) => {
              const state = result?.featureStates.find((f) => f.featureId === feature.id);
              const suppressed = feature.kind !== 'sketch' && feature.suppressed;
              const rolledBack =
                design.timelineMarker !== undefined && featureIndex >= design.timelineMarker;
              const inCollapsedGroup = (design.featureGroups ?? []).some(
                (group) => group.collapsed && group.featureIds.includes(feature.id),
              );
              if (inCollapsedGroup) return null;
              return (
                <li
                  key={feature.id}
                  className={cn(
                    'flex items-center gap-1 rounded-md bg-muted/50 px-2 py-1 text-sm',
                    selectedFeatureId === feature.id && 'bg-muted',
                    (suppressed || rolledBack) && 'opacity-50',
                    state?.status === 'error' && 'text-destructive',
                    state?.status === 'warning' && 'text-warning',
                  )}
                >
                  <button
                    type="button"
                    className="flex min-w-0 flex-1 items-center gap-2 text-left"
                    aria-label={`Select ${feature.name}`}
                    onClick={() => setSelectedFeatureId(feature.id)}
                  >
                    <Box className="size-4 shrink-0" />
                    <span className="min-w-0 flex-1 truncate">{feature.name}</span>
                    <span className="text-xs text-muted-foreground">
                      {state?.status === 'error' || state?.status === 'warning'
                        ? state.status
                        : rolledBack
                          ? 'rolled back'
                          : feature.kind}
                    </span>
                  </button>
                  {feature.kind !== 'sketch' && (
                    <>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-6 px-1"
                        aria-label={`${suppressed ? 'Unsuppress' : 'Suppress'} ${feature.name}`}
                        onClick={() => updateFeature(feature.id, { suppressed: !suppressed })}
                      >
                        {suppressed ? <EyeOff className="size-3" /> : <Eye className="size-3" />}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-6 px-1"
                        aria-label={`Move ${feature.name} earlier`}
                        onClick={() => moveFeature(feature.id, -1)}
                      >
                        <ChevronUp className="size-3" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-6 px-1"
                        aria-label={`Move ${feature.name} later`}
                        onClick={() => moveFeature(feature.id, 1)}
                      >
                        <ChevronDown className="size-3" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-6 px-1"
                        aria-label={`Delete ${feature.name}`}
                        onClick={() => {
                          const healed = deleteFeatureWithHealing(design, feature.id);
                          applyDesign(healed.document);
                          if (healed.healed.length > 0) {
                            setError(`Deleted ${feature.name}: ${healed.healed.join('; ')}`);
                          }
                        }}
                      >
                        <Trash2 className="size-3" />
                      </Button>
                    </>
                  )}
                </li>
              );
            })}
          </ul>
          {selectedFeature && (
            <div className="mt-2 space-y-1">
              <div className="text-xs font-medium text-muted-foreground">
                {selectedFeature.name} ({selectedFeature.kind})
              </div>
              {Object.entries(selectedFeature)
                .filter(([key, value]) => typeof value === 'number' && key !== 'id')
                .map(([key, value]) => (
                  <label
                    key={key}
                    htmlFor={`cad-feature-${key}`}
                    className="flex items-center gap-2 text-xs text-muted-foreground"
                  >
                    <span className="w-24 shrink-0 truncate">{key}</span>
                    <NumericInput
                      id={`cad-feature-${key}`}
                      className="h-6 text-xs"
                      step={0.01}
                      value={value as number}
                      onChange={(next) =>
                        updateFeature(selectedFeature.id, {
                          [key]: next,
                        } as Partial<CadSolidFeature>)
                      }
                    />
                  </label>
                ))}
              {Object.entries(selectedFeature)
                .filter(
                  ([, value]) => Array.isArray(value) && value.every((v) => typeof v === 'number'),
                )
                .map(([key, value]) => (
                  <div key={key} className="flex items-center gap-2 text-xs text-muted-foreground">
                    <span className="w-24 shrink-0 truncate">{key}</span>
                    {(value as number[]).map((entry, index) => (
                      <NumericInput
                        // biome-ignore lint/suspicious/noArrayIndexKey: tuple position is the identity
                        key={index}
                        id={`cad-feature-${key}-${index}`}
                        aria-label={`${key} ${index + 1}`}
                        className="h-6 text-xs"
                        step={0.01}
                        value={entry}
                        onChange={(next) => {
                          const tuple = [...(value as number[])];
                          tuple[index] = next;
                          updateFeature(selectedFeature.id, {
                            [key]: tuple,
                          } as Partial<CadSolidFeature>);
                        }}
                      />
                    ))}
                  </div>
                ))}
            </div>
          )}
          {(result?.referenceGeometry.length ?? 0) > 0 && (
            <div className="mt-3">
              <div className="mb-1 text-xs font-medium text-muted-foreground">
                Reference geometry
              </div>
              <ul className="space-y-1">
                {result?.referenceGeometry.map((entry) => (
                  <li
                    key={entry.id}
                    className={cn(
                      'flex items-center gap-1 rounded-md bg-muted/50 px-2 py-1 text-xs',
                      !entry.visible && 'opacity-50',
                    )}
                  >
                    <span className="min-w-0 flex-1 truncate">{entry.name}</span>
                    <span className="text-muted-foreground">
                      {entry.kind.replace('construction', '').toLowerCase()}{' '}
                      {entry.origin.map((v) => v.toFixed(0)).join(', ')}
                    </span>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-6 px-1"
                      aria-label={`${entry.visible ? 'Hide' : 'Show'} ${entry.name}`}
                      onClick={() =>
                        updateFeature(entry.id, {
                          visible: !entry.visible,
                        } as Partial<CadSolidFeature>)
                      }
                    >
                      {entry.visible ? <Eye className="size-3" /> : <EyeOff className="size-3" />}
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="mt-3">
            <HistorySection
              design={design}
              selectedFeatureId={selectedFeatureId}
              warnings={result?.warnings ?? []}
              onChange={applyDesign}
              onNotice={setError}
            />
          </div>
        </div>
        <div>
          <div className="mb-1 text-xs font-medium text-muted-foreground">
            Sketch (click to add profile points, mm)
          </div>
          <svg
            viewBox="-60 -45 120 90"
            className="w-full cursor-crosshair rounded-md border border-border bg-muted/30"
            role="img"
            aria-label="Sketch canvas"
            onKeyDown={(event) => {
              if (event.key === 'Enter') closeDraft();
            }}
            onClick={(event) => {
              const rect = event.currentTarget.getBoundingClientRect();
              const x = ((event.clientX - rect.left) / rect.width) * 120 - 60;
              const y = -(((event.clientY - rect.top) / rect.height) * 90 - 45);
              setDraftPoints((points) => [
                ...points,
                snapSketchPoint(cadPrefs, [x, y], points[points.length - 1]),
              ]);
            }}
            onPointerUp={(event) => {
              const drag = dragRef.current;
              dragRef.current = null;
              if (!drag || sketch?.kind !== 'sketch') return;
              const rect = event.currentTarget.getBoundingClientRect();
              const x = ((event.clientX - rect.left) / rect.width) * 120 - 60;
              const y = -(((event.clientY - rect.top) / rect.height) * 90 - 45);
              void applySketch(sketch.entities, sketchConstraints, { point: drag, x, y });
            }}
          >
            {sketch?.kind === 'sketch' &&
              sketch.entities.map((entity, index) => {
                const stroke = selectedEntities.includes(index)
                  ? 'var(--info)'
                  : solveResult?.unconstrainedEntities.includes(index)
                    ? 'var(--warning)'
                    : solveResult?.status === 'fully-constrained'
                      ? 'var(--success)'
                      : 'currentColor';
                const select = (event: React.MouseEvent) => {
                  event.stopPropagation();
                  setSelectedEntities((current) =>
                    current.includes(index)
                      ? current.filter((i) => i !== index)
                      : [...current.slice(-1), index],
                  );
                };
                return (
                  <g key={JSON.stringify(entity)}>
                    {entity.type === 'circle' ? (
                      // biome-ignore lint/a11y/noInteractiveElementToNoninteractiveRole: sketch entity selection/drag surface
                      <circle
                        cx={entity.cx}
                        cy={-entity.cy}
                        r={entity.r}
                        fill="none"
                        stroke={stroke}
                        strokeWidth={1.4}
                        role="img"
                        tabIndex={-1}
                        aria-label={`Sketch entity ${index + 1}`}
                        onClick={select}
                      />
                    ) : entity.type === 'line' ? (
                      // biome-ignore lint/a11y/noInteractiveElementToNoninteractiveRole: sketch entity selection/drag surface
                      <line
                        x1={entity.x1}
                        y1={-entity.y1}
                        x2={entity.x2}
                        y2={-entity.y2}
                        stroke={stroke}
                        strokeWidth={1.4}
                        role="img"
                        tabIndex={-1}
                        aria-label={`Sketch entity ${index + 1}`}
                        onClick={select}
                      />
                    ) : (
                      // biome-ignore lint/a11y/noInteractiveElementToNoninteractiveRole: sketch entity selection/drag surface
                      <path
                        d={`M ${entity.x1} ${-entity.y1} Q ${entity.xm} ${-entity.ym} ${entity.x2} ${-entity.y2}`}
                        fill="none"
                        stroke={stroke}
                        strokeWidth={1.4}
                        role="img"
                        tabIndex={-1}
                        aria-label={`Sketch entity ${index + 1}`}
                        onClick={select}
                      />
                    )}
                    {(['start', 'end'] as const).map((point) => {
                      const [px, py] = entityPoint(entity, point);
                      return (
                        // biome-ignore lint/a11y/noInteractiveElementToNoninteractiveRole: sketch entity selection/drag surface
                        <circle
                          key={point}
                          cx={px}
                          cy={-py}
                          r={1.6}
                          fill={stroke}
                          role="img"
                          tabIndex={-1}
                          aria-label={`Drag entity ${index + 1} ${point}`}
                          className="cursor-move"
                          onPointerDown={(event) => {
                            event.stopPropagation();
                            dragRef.current = { entity: index, point };
                          }}
                          onClick={(event) => event.stopPropagation()}
                        />
                      );
                    })}
                  </g>
                );
              })}
            {sketch?.kind === 'sketch' &&
              sketchConstraints.map((constraint) => {
                const first = constraintEntityIndexes(constraint)[0];
                const entity = sketch.entities[first];
                if (!entity) return null;
                const [gx, gy] = entityPoint(entity, 'mid');
                const conflicting = solveResult?.conflictingConstraintIds.includes(constraint.id);
                const redundant = solveResult?.redundantConstraintIds.includes(constraint.id);
                return (
                  <text
                    key={constraint.id}
                    x={gx + 1}
                    y={-gy - 1}
                    fontSize={4}
                    fill={
                      conflicting
                        ? 'var(--destructive)'
                        : redundant
                          ? 'var(--warning)'
                          : 'var(--muted-foreground)'
                    }
                  >
                    {CONSTRAINT_GLYPHS[constraint.kind]}
                    {'value' in constraint
                      ? ` ${constraint.driven ? `(${constraint.value.toFixed(1)})` : constraint.value.toFixed(1)}`
                      : ''}
                  </text>
                );
              })}
            {draftPoints.map(([x, y]) => (
              <circle key={`draft-${x}-${y}`} cx={x} cy={-y} r={1.4} fill="currentColor" />
            ))}
          </svg>
          <div className="mt-2 flex gap-2">
            <Button size="sm" variant="outline" onClick={addRectangle}>
              <Square /> Rectangle
            </Button>
            <Button size="sm" variant="outline" onClick={addCircle}>
              <Circle /> Circle
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={draftPoints.length < 3}
              onClick={closeDraft}
            >
              Close
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={draftPoints.length === 0}
              onClick={() => setDraftPoints([])}
              aria-label="Clear draft points"
            >
              <Trash2 />
            </Button>
          </div>
        </div>
        <div>
          <div className="mb-1 text-xs font-medium text-muted-foreground">
            Constraints
            {solveResult
              ? ` — ${solveResult.status}, ${solveResult.dof} DOF`
              : ' — select entities, then Constrain'}
          </div>
          {solveResult && solveResult.redundantConstraintIds.length > 0 && (
            <div className="mb-1 text-xs text-warning">
              Redundant: {solveResult.redundantConstraintIds.join(', ')}
            </div>
          )}
          {solveResult && solveResult.conflictingConstraintIds.length > 0 && (
            <div className="mb-1 text-xs text-destructive">
              Conflicting: {solveResult.conflictingConstraintIds.join(', ')}
            </div>
          )}
          <ul className="space-y-1">
            {sketchConstraints
              .filter(
                (constraint) =>
                  selectedEntities.length === 0 ||
                  constraintEntityIndexes(constraint).some((i) => selectedEntities.includes(i)),
              )
              .map((constraint) => (
                <li
                  key={constraint.id}
                  className={cn(
                    'flex items-center gap-1 rounded-md bg-muted/50 px-2 py-1 text-xs',
                    solveResult?.conflictingConstraintIds.includes(constraint.id) &&
                      'text-destructive',
                    solveResult?.redundantConstraintIds.includes(constraint.id) && 'text-warning',
                  )}
                >
                  <span className="min-w-0 flex-1 truncate">
                    {CONSTRAINT_GLYPHS[constraint.kind]} {constraint.kind}
                  </span>
                  {'value' in constraint && (
                    <>
                      <Input
                        className="h-6 w-20 text-xs"
                        aria-label={`${constraint.kind} dimension`}
                        defaultValue={String(
                          solveResult?.dimensionValues.find((d) => d.id === constraint.id)?.value ??
                            constraint.value,
                        )}
                        onBlur={(event) => {
                          const value = parseDimensionInput(event.target.value);
                          if (value === null || sketch?.kind !== 'sketch') return;
                          void applySketch(
                            sketch.entities,
                            sketchConstraints.map((c) =>
                              c.id === constraint.id && 'value' in c ? { ...c, value } : c,
                            ),
                          );
                        }}
                      />
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-6 px-1 text-xs"
                        aria-label="Toggle driven dimension"
                        onClick={() => {
                          if (sketch?.kind !== 'sketch') return;
                          void applySketch(
                            sketch.entities,
                            sketchConstraints.map((c) =>
                              c.id === constraint.id && 'value' in c
                                ? { ...c, driven: !c.driven }
                                : c,
                            ),
                          );
                        }}
                      >
                        {constraint.driven ? '(ref)' : 'drive'}
                      </Button>
                    </>
                  )}
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-6 px-1"
                    aria-label={`Delete ${constraint.kind} constraint`}
                    onClick={() => {
                      if (sketch?.kind !== 'sketch') return;
                      void applySketch(
                        sketch.entities,
                        sketchConstraints.filter((c) => c.id !== constraint.id),
                      );
                    }}
                  >
                    <Trash2 className="size-3" />
                  </Button>
                </li>
              ))}
          </ul>
        </div>
        {extrude?.kind === 'extrude' && (
          <label
            htmlFor="cad-extrude-depth"
            className="block text-xs font-medium text-muted-foreground"
          >
            Extrude depth (mm)
            <NumericInput
              id="cad-extrude-depth"
              className="mt-1"
              step={0.1}
              unit="mm"
              value={extrude.depth}
              onChange={(depth) => {
                if (depth === 0) return;
                applyDesign({
                  ...design,
                  features: design.features.map((f) =>
                    f.id === extrude.id && f.kind === 'extrude' ? { ...f, depth } : f,
                  ),
                });
              }}
            />
          </label>
        )}
        {result && (
          <div className="space-y-1 text-xs text-muted-foreground">
            <div>Volume: {result.mass.volume.toFixed(1)} mm³</div>
            <div>Area: {result.mass.area.toFixed(1)} mm²</div>
            <div>Inertia: {result.mass.inertia.map((v) => v.toExponential(2)).join(' / ')} mm⁵</div>
            <div>
              Centroid: {result.mass.centroid.map((v) => formatCadLength(cadPrefs, v)).join(', ')}
            </div>
            <div>
              Size:{' '}
              {result.mass.bbox.max
                .map((value, i) => formatCadLength(cadPrefs, value - result.mass.bbox.min[i]))
                .join(' × ')}
            </div>
          </div>
        )}
        <MaterialsSection
          design={design}
          volumeMm3={result?.mass.volume ?? null}
          onChange={applyDesign}
          onNotice={setError}
        />
        <SimulationSection design={design} onChange={applyDesign} onNotice={setError} />
        <GenerativeSection design={design} onChange={applyDesign} onNotice={setError} />
        <CamSection design={design} onChange={applyDesign} onNotice={setError} />
        <DrawingSection
          design={design}
          designName={name}
          bbox={result?.mass.bbox ?? null}
          onChange={applyDesign}
          onNotice={setError}
        />
        <RenderSection
          design={design}
          designName={name}
          onChange={applyDesign}
          onNotice={setError}
        />
        <ElectronicsSection
          design={design}
          designName={name}
          bbox={result?.mass.bbox ?? null}
          onChange={applyDesign}
          onNotice={setError}
        />
        <CustomisationSection
          design={design}
          designName={name}
          onChange={applyDesign}
          onNotice={setError}
        />
        <AccessibilitySection
          design={design}
          onChange={applyDesign}
          onSelectFeature={setSelectedFeatureId}
        />
        <BodiesSection
          design={design}
          bodies={result?.bodies}
          onChange={applyDesign}
          onNotice={setError}
        />
        <AssemblySection
          design={design}
          savedDesigns={list.data ?? []}
          currentDesignId={designId}
          onChange={applyDesign}
        />
        <SheetMetalSection
          design={design}
          onApplyRule={(rule) => applyDesign({ ...design, sheetMetalRule: rule })}
        />
        <DocumentsSection
          design={design}
          designId={designId}
          onChange={applyDesign}
          onNotice={setError}
          onOpen={(row) => {
            setDesignId(row.id);
            setName(row.name);
            setDesign(row.document);
            baseUpdatedAt.current = row.updatedAt;
            void runRecompute(row.document);
            void list.refetch();
          }}
        />
        <VersionsSection
          designId={designId}
          onNotice={setError}
          onOpen={(row) => {
            setDesignId(row.id);
            setName(row.name);
            setDesign(row.document);
            baseUpdatedAt.current = row.updatedAt;
            void runRecompute(row.document);
            void list.refetch();
          }}
        />
        <CollaborationSection
          design={design}
          designId={designId}
          designName={name}
          selectedFeatureId={selectedFeatureId}
          onNotice={setError}
          onOpen={(row) => {
            setDesignId(row.id);
            setName(row.name);
            setDesign(row.document);
            baseUpdatedAt.current = row.updatedAt;
            void runRecompute(row.document);
            void list.refetch();
          }}
        />
        <ImportSection
          design={design}
          designId={designId}
          savedDesigns={list.data ?? []}
          onChange={applyDesign}
          onNotice={setError}
          onOpen={(row) => {
            setDesignId(row.id);
            setName(row.name);
            setDesign(row.document);
            baseUpdatedAt.current = row.updatedAt;
            void runRecompute(row.document);
            void list.refetch();
          }}
        />
        <SketchSection design={design} onChange={applyDesign} />
        <HoleThreadSection design={design} onChange={applyDesign} />
        <DressUpSection design={design} onChange={applyDesign} />
        <PatternSection design={design} onChange={applyDesign} />
        <ModifySection design={design} onChange={applyDesign} />
        <SurfaceSection design={design} onChange={applyDesign} />
        <FormSection design={design} onChange={applyDesign} />
        <ViewportSection
          design={design}
          result={result}
          selectedFeatureId={selectedFeatureId}
          onChange={applyDesign}
        />
        <ExportSection design={design} designName={name} onNotice={setError} />
        <VerificationSection onNotice={setError} />
        {(list.data?.length ?? 0) > 1 && (
          <div>
            <div className="mb-1 text-xs font-medium text-muted-foreground">Designs</div>
            <ul className="space-y-1">
              {list.data?.map((row) => (
                <li key={row.id}>
                  <button
                    type="button"
                    className={cn(
                      'w-full truncate rounded-md px-2 py-1 text-left text-sm hover:bg-muted',
                      row.id === designId && 'bg-muted font-medium',
                    )}
                    onClick={async () => {
                      const opened = await queryClient.fetchQuery(
                        trpc.cad.get.queryOptions({ id: row.id }),
                      );
                      setDesignId(opened.id);
                      setName(opened.name);
                      setDesign(opened.document);
                      baseUpdatedAt.current = opened.updatedAt;
                      void runRecompute(opened.document);
                    }}
                  >
                    {row.name}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </PanelSidebar>
      <div className="flex min-w-0 flex-1 flex-col">
        {error && (
          <PanelError title="CAD" error={error} onRetry={() => void runRecompute(design)} />
        )}
        <CadViewport result={result} design={design} />
      </div>
      <input
        ref={fileRef}
        type="file"
        accept=".step,.stp"
        className="hidden"
        aria-label="Import STEP file"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void uploadStep(file);
          event.target.value = '';
        }}
      />
    </div>
  );
}
