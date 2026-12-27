import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { cn } from 'cn';
import { Box, Circle, Download, Plus, Square, Trash2, Upload } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import * as Three from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { PanelError, PanelLoading, SignInRequired } from '@/components/PanelStates';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useSession } from '@/lib/auth-client';
import {
  type CadDesign,
  type CadRecomputeResult,
  type CadSketchEntity,
  defaultCadDesign,
} from '@/lib/cad-types';
import { useToolbarContributions } from '@/lib/toolbar';
import { useTRPC } from '@/lib/trpc';

/** CAD editor panel (Fusion parity slice 1): sketch + extrude feature
 * program, OCCT kernel recompute server-side, three.js viewport, STEP
 * import/export. Tools live in the global toolbar; browser tree +
 * sketch are the panel's own sidebar (content). */

function CadViewport({ result }: { result: CadRecomputeResult | null }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const meshRef = useRef<Three.Mesh | null>(null);
  const sceneRef = useRef<Three.Scene | null>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const renderer = new Three.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    host.appendChild(renderer.domElement);
    const scene = new Three.Scene();
    scene.background = new Three.Color(0x18181b);
    sceneRef.current = scene;
    const camera = new Three.PerspectiveCamera(45, 1, 0.1, 10000);
    camera.position.set(90, -110, 80);
    camera.up.set(0, 0, 1);
    const controls = new OrbitControls(camera, renderer.domElement);
    scene.add(new Three.AmbientLight(0xffffff, 0.7));
    const sun = new Three.DirectionalLight(0xffffff, 1.6);
    sun.position.set(80, -60, 140);
    scene.add(sun);
    const grid = new Three.GridHelper(200, 20, 0x3f3f46, 0x27272a);
    grid.rotation.x = Math.PI / 2;
    scene.add(grid);
    const resize = () => {
      const { clientWidth: w, clientHeight: h } = host;
      if (w === 0 || h === 0) return;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(host);
    let frame = 0;
    const loop = () => {
      frame = requestAnimationFrame(loop);
      controls.update();
      renderer.render(scene, camera);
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

  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    if (meshRef.current) {
      scene.remove(meshRef.current);
      meshRef.current.geometry.dispose();
      meshRef.current = null;
    }
    if (!result || result.mesh.indices.length === 0) return;
    const geometry = new Three.BufferGeometry();
    geometry.setAttribute('position', new Three.Float32BufferAttribute(result.mesh.positions, 3));
    geometry.setIndex(result.mesh.indices);
    geometry.computeVertexNormals();
    const mesh = new Three.Mesh(
      geometry,
      new Three.MeshStandardMaterial({ color: 0x7dd3fc, metalness: 0.1, roughness: 0.45 }),
    );
    scene.add(mesh);
    meshRef.current = mesh;
  }, [result]);

  return <div ref={hostRef} className="min-h-0 flex-1" role="img" aria-label="CAD viewport" />;
}

export function CadPanel() {
  const { data: session, isPending } = useSession();
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [designId, setDesignId] = useState<number | null>(null);
  const [name, setName] = useState('Untitled design');
  const [design, setDesign] = useState<CadDesign>(defaultCadDesign);
  const [result, setResult] = useState<CadRecomputeResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [draftPoints, setDraftPoints] = useState<Array<[number, number]>>([]);
  const fileRef = useRef<HTMLInputElement>(null);
  const baseUpdatedAt = useRef<string | undefined>(undefined);
  const saveTimer = useRef<number | null>(null);

  const list = useQuery({ ...trpc.cad.list.queryOptions(), enabled: !!session });
  const kernel = useQuery({ ...trpc.cad.kernelStatus.queryOptions(), enabled: !!session });
  const create = useMutation(trpc.cad.create.mutationOptions());
  const save = useMutation(trpc.cad.save.mutationOptions());
  const recompute = useMutation(trpc.cad.recompute.mutationOptions());
  const exportStep = useMutation(trpc.cad.exportStep.mutationOptions());
  const importStep = useMutation(trpc.cad.importStep.mutationOptions());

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

  const applyDesign = (next: CadDesign) => {
    setDesign(next);
    void runRecompute(next);
    if (designId === null) return;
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

  const setSketchEntities = (entities: CadSketchEntity[]) => {
    if (!sketch) return;
    applyDesign({
      ...design,
      features: design.features.map((f) =>
        f.id === sketch.id && f.kind === 'sketch' ? { ...f, entities } : f,
      ),
    });
  };

  const addRectangle = () => {
    const w = 50;
    const h = 30;
    setSketchEntities([
      { type: 'line', x1: -w / 2, y1: -h / 2, x2: w / 2, y2: -h / 2 },
      { type: 'line', x1: w / 2, y1: -h / 2, x2: w / 2, y2: h / 2 },
      { type: 'line', x1: w / 2, y1: h / 2, x2: -w / 2, y2: h / 2 },
      { type: 'line', x1: -w / 2, y1: h / 2, x2: -w / 2, y2: -h / 2 },
    ]);
  };

  const addCircle = () => setSketchEntities([{ type: 'circle', cx: 0, cy: 0, r: 20 }]);

  const closeDraft = () => {
    if (draftPoints.length < 3) return;
    const entities: CadSketchEntity[] = draftPoints.map(([x1, y1], i) => {
      const [x2, y2] = draftPoints[(i + 1) % draftPoints.length];
      return { type: 'line', x1, y1, x2, y2 };
    });
    setDraftPoints([]);
    setSketchEntities(entities);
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
        document: defaultCadDesign(),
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
      <aside className="flex w-64 shrink-0 flex-col gap-3 overflow-y-auto border-r border-border p-3">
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
            {design.features.map((feature) => (
              <li
                key={feature.id}
                className="flex items-center gap-2 rounded-md bg-muted/50 px-2 py-1 text-sm"
              >
                <Box className="size-4 shrink-0" />
                <span className="min-w-0 flex-1 truncate">{feature.name}</span>
                <span className="text-xs text-muted-foreground">{feature.kind}</span>
              </li>
            ))}
          </ul>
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
              setDraftPoints((points) => [...points, [Math.round(x), Math.round(y)]]);
            }}
          >
            {sketch?.kind === 'sketch' &&
              sketch.entities.map((entity) =>
                entity.type === 'circle' ? (
                  <circle
                    key={`circle-${entity.cx}-${entity.cy}-${entity.r}`}
                    cx={entity.cx}
                    cy={-entity.cy}
                    r={entity.r}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={0.7}
                  />
                ) : entity.type === 'line' ? (
                  <line
                    key={`line-${entity.x1}-${entity.y1}-${entity.x2}-${entity.y2}`}
                    x1={entity.x1}
                    y1={-entity.y1}
                    x2={entity.x2}
                    y2={-entity.y2}
                    stroke="currentColor"
                    strokeWidth={0.7}
                  />
                ) : null,
              )}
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
        {extrude?.kind === 'extrude' && (
          <label
            htmlFor="cad-extrude-depth"
            className="block text-xs font-medium text-muted-foreground"
          >
            Extrude depth (mm)
            <Input
              id="cad-extrude-depth"
              type="number"
              className="mt-1"
              value={extrude.depth}
              onChange={(event) => {
                const depth = Number(event.target.value);
                if (!Number.isFinite(depth) || depth === 0) return;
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
            <div>
              Size:{' '}
              {result.mass.bbox.max
                .map((value, i) => (value - result.mass.bbox.min[i]).toFixed(1))
                .join(' × ')}{' '}
              mm
            </div>
          </div>
        )}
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
                      const opened = await queryClient.fetchQuery(trpc.cad.get.queryOptions({ id: row.id }));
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
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        {error && (
          <PanelError title="CAD" error={error} onRetry={() => void runRecompute(design)} />
        )}
        <CadViewport result={result} />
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
