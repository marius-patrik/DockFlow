import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ColorPicker } from '@/components/ColorPicker';
import { Button } from '@/components/ui/button';
import type { Board } from '@/lib/kicad/board';
import { downloadBoardFiles } from '@/lib/kicad/download-board-files';
import type { ModelMesh, Vec3 } from '@/lib/kicad/model-mesh';
import type { Board } from '@dockflow/plugin-pcb/functions/board';
import { downloadBoardFiles } from '@dockflow/plugin-pcb/functions/download-board-files';
import type { ModelMesh, Vec3 } from '@dockflow/plugin-pcb/functions/model-mesh';
import { readScopedMirror } from '@dockflow/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@dockflow/lib/account-mirror/write-scoped-mirror';
import { ColorPicker } from '@dockflow/lib/components/ColorPicker';
import { Button } from '@dockflow/lib/components/ui/button';
import type { Board } from '../../functions/board';
import { downloadBoardFiles } from '../../functions/download-board-files';
import type { ModelMesh, Vec3 } from '../../functions/model-mesh';
import {
  buildBoardScene,
  componentCollisions,
  exportBoardStep,
  exportGltf,
  exportVrml,
  MASK_COLOURS,
  measure3d,
  normalizePresentation,
  PRESET_VIEWS,
  type PresetView,
  type SceneBox,
  type View3dPresentation,
} from '@/lib/kicad/view3d';
import { parseView3dPresentation } from '@/lib/kicad/view3d-presentation-settings';
import { readSyncedSetting } from '@/lib/profile-sync/read-synced-setting';
import { KICAD_VIEW3D_PRESENTATION_KEY } from '@/lib/profile-sync/synced-setting-keys';
import { writeSyncedSetting } from '@/lib/profile-sync/write-synced-setting';
} from '@dockflow/plugin-pcb/functions/view3d';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ColorPicker } from '@/components/ColorPicker';
import { Button } from '@/components/ui/button';
import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { useTRPCClient } from '@/lib/trpc';
} from '../../functions/view3d';
import { getPcbHost } from '../pcb-host/get-pcb-host';

const shade = (hex: string, factor: number, alpha = 1) => {
  const n = Number.parseInt(hex.replace('#', ''), 16);
  const ch = (v: number) => Math.max(0, Math.min(255, Math.round(v * factor)));
  return `rgba(${ch((n >> 16) & 255)},${ch((n >> 8) & 255)},${ch(n & 255)},${alpha})`;
};

type Face = { pts: Array<[number, number]>; depth: number; colour: string };

/**
 * PCB 3D sub-editor (slices 11 + 41): orbit/pan canvas over the pure
 * scene engine — preset views, layer toggles incl. paste, mask/finish
 * colours, exploded slider, STEP/VRML footprint models parsed
 * server-side, enclosure overlay, presentation (lighting, shadows,
 * reflections, background gradient, axes, bounding boxes, fast vs
 * high-quality shaded mode), board-flip animation, click-measure,
 * cross-probe click, collision readout, glTF/VRML/STEP/PNG export at
 * configurable resolution. Presentation persists per account.
 */
export function Board3dView({
  board,
  accountKey = 'anonymous',
  onCrossProbe,
}: {
  board: Board;
  accountKey?: string;
  onCrossProbe?: ((reference: string) => void) | undefined;
}) {
  const { t } = useTranslation();
  const client = getPcbHost().usePcbClient();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const modelInputRef = useRef<HTMLInputElement>(null);
  const enclosureInputRef = useRef<HTMLInputElement>(null);
  const [azimuth, setAzimuth] = useState<number>(PRESET_VIEWS.iso.azimuth);
  const [elevation, setElevation] = useState<number>(PRESET_VIEWS.iso.elevation);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState<[number, number]>([0, 0]);
  const [explode, setExplode] = useState(0);
  const [mask, setMask] = useState('green');
  const [finish, setFinish] = useState<'hasl' | 'enig' | 'osp'>('hasl');
  const [show, setShow] = useState({
    copper: true,
    silk: true,
    paste: true,
    components: true,
    board: true,
  });
  const [selected, setSelected] = useState<string | null>(null);
  const [panMode, setPanMode] = useState(false);
  const [measureMode, setMeasureMode] = useState(false);
  const [measurePoints, setMeasurePoints] = useState<Vec3[]>([]);
  const [pngWidth, setPngWidth] = useState(1600);
  const [stepComponents, setStepComponents] = useState(true);
  const [modelMeshes, setModelMeshes] = useState<Record<string, ModelMesh[]>>({});
  const [enclosure, setEnclosure] = useState<{ meshes: ModelMesh[]; opacity: number } | null>(null);
  const [diagnostics, setDiagnostics] = useState<string[]>([]);
  const storageKey = `dockflow-kicad-view3d-${accountKey}`;
  const [presentation, setPresentation] = useState<View3dPresentation>(
    () =>
      readSyncedSetting(KICAD_VIEW3D_PRESENTATION_KEY, storageKey, parseView3dPresentation) ??
      normalizePresentation(null),
  );
  useEffect(() => {
    writeSyncedSetting(KICAD_VIEW3D_PRESENTATION_KEY, storageKey, presentation);
  }, [presentation, storageKey]);
  const patchPresentation = (patch: Partial<View3dPresentation>) =>
    setPresentation((current) => normalizePresentation({ ...current, ...patch }));

  const drag = useRef<{ x: number; y: number; moved: boolean; panning: boolean } | null>(null);
  const projected = useRef<Array<{ box: SceneBox; x: number; y: number }>>([]);

  const options = useMemo(
    () => ({
      maskColour: MASK_COLOURS[mask],
      finish,
      explode,
      showCopper: show.copper,
      showSilk: show.silk,
      showPaste: show.paste,
      showComponents: show.components,
      showBoard: show.board,
      modelMeshes,
      ...(enclosure ? { enclosure } : {}),
    }),
    [mask, finish, explode, show, modelMeshes, enclosure],
  );
  const scene = useMemo(() => buildBoardScene(board, options), [board, options]);
  const collisions = useMemo(
    () => componentCollisions(board, { modelMeshes }),
    [board, modelMeshes],
  );

  const draw = useCallback(
    (ctx: CanvasRenderingContext2D, width: number, height: number) => {
      const quality = presentation.mode === 'quality';
      if (presentation.backgroundGradient) {
        const gradient = ctx.createLinearGradient(0, 0, 0, height);
        gradient.addColorStop(0, presentation.backgroundGradient);
        gradient.addColorStop(1, presentation.background);
        ctx.fillStyle = gradient;
      } else ctx.fillStyle = presentation.background;
      ctx.fillRect(0, 0, width, height);
      const [minX, minY] = scene.bounds.min;
      const [maxX, maxY] = scene.bounds.max;
      const span = Math.max(maxX - minX, maxY - minY, 10);
      const scale = ((Math.min(width, height) * 0.8) / span) * zoom;
      const cx = (minX + maxX) / 2;
      const cy = (minY + maxY) / 2;
      const az = (azimuth * Math.PI) / 180;
      const el = (elevation * Math.PI) / 180;
      const project = (x: number, y: number, z: number): [number, number, number] => {
        const dx = x - cx;
        const dy = y - cy;
        const rx = dx * Math.cos(az) - dy * Math.sin(az);
        const ry = dx * Math.sin(az) + dy * Math.cos(az);
        return [
          width / 2 + pan[0] + rx * scale,
          height / 2 + pan[1] + (ry * Math.sin(el) - z) * scale,
          ry * Math.cos(el) + z * Math.sin(el),
        ];
      };
      const lightAz = (presentation.lightAzimuth * Math.PI) / 180;
      const lightEl = (presentation.lightElevation * Math.PI) / 180;
      const light: Vec3 = [
        Math.cos(lightEl) * Math.sin(lightAz),
        -Math.cos(lightEl) * Math.cos(lightAz),
        Math.sin(lightEl),
      ];
      const faceColour = (colour: string, normal: Vec3, z: number, opacity = 1) => {
        const diffuse = Math.max(
          0,
          normal[0] * light[0] + normal[1] * light[1] + normal[2] * light[2],
        );
        let factor =
          presentation.ambient + presentation.lightIntensity * (quality ? diffuse : 0.55);
        if (quality && presentation.shadows) factor *= 0.82 + Math.min(0.18, Math.max(0, z) * 0.03);
        if (quality && presentation.reflections && diffuse > 0.92) factor += (diffuse - 0.92) * 2.2;
        return shade(colour, factor, opacity);
      };
      const normalOf = (a: Vec3, b: Vec3, c: Vec3): Vec3 => {
        const u: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
        const v: Vec3 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
        const n: Vec3 = [
          u[1] * v[2] - u[2] * v[1],
          u[2] * v[0] - u[0] * v[2],
          u[0] * v[1] - u[1] * v[0],
        ];
        const len = Math.hypot(...n) || 1;
        return [n[0] / len, n[1] / len, n[2] / len];
      };

      // Soft shadows: component footprints projected onto the board plane,
      // offset away from the light (quality mode approximation).
      if (quality && presentation.shadows) {
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        for (const box of scene.boxes) {
          if (box.kind !== 'component' && box.kind !== 'model') continue;
          const lift = Math.max(0, box.center[2]);
          const [sx, sy] = project(
            box.center[0] - light[0] * lift * 0.6,
            box.center[1] - light[1] * lift * 0.6,
            0.02,
          );
          ctx.beginPath();
          ctx.ellipse(
            sx,
            sy,
            Math.max(2, (box.size[0] / 2) * scale),
            Math.max(1, (box.size[1] / 2) * scale * Math.abs(Math.sin(el))),
            0,
            0,
            Math.PI * 2,
          );
          ctx.fill();
        }
      }

      const faces: Face[] = [];
      projected.current = [];
      for (const box of scene.boxes) {
        const opacity = box.opacity ?? 1;
        if (box.mesh) {
          for (const face of box.mesh.faces) {
            const verts = face.map((index) => box.mesh!.vertices[index]!) as [Vec3, Vec3, Vec3];
            const pts = verts.map((v) => project(...v));
            faces.push({
              pts: pts.map((p) => [p[0], p[1]]),
              depth: pts.reduce((sum, p) => sum + p[2], 0) / 3,
              colour: faceColour(
                selected === box.reference ? '#f59e0b' : box.colour,
                normalOf(...verts),
                box.center[2],
                opacity,
              ),
            });
          }
        } else {
          const a = (box.angle * Math.PI) / 180;
          const corners: Vec3[] = [];
          for (const sz of [-1, 1])
            for (const [sx, sy] of [
              [-1, -1],
              [1, -1],
              [1, 1],
              [-1, 1],
            ] as const) {
              const lx = (sx * box.size[0]) / 2;
              const ly = (sy * box.size[1]) / 2;
              corners.push([
                box.center[0] + lx * Math.cos(a) - ly * Math.sin(a),
                box.center[1] + lx * Math.sin(a) + ly * Math.cos(a),
                box.center[2] + (sz * box.size[2]) / 2,
              ]);
            }
          const p = corners.map((c) => project(...c));
          const quads = [
            [4, 5, 6, 7],
            [0, 1, 5, 4],
            [1, 2, 6, 5],
            [2, 3, 7, 6],
            [3, 0, 4, 7],
          ];
          for (const idx of quads) {
            const verts = idx.map((i) => corners[i]!) as Vec3[];
            faces.push({
              pts: idx.map((i) => [p[i]![0], p[i]![1]]),
              depth: idx.reduce((sum, i) => sum + p[i]![2], 0) / 4,
              colour: faceColour(
                selected === box.reference ? '#f59e0b' : box.colour,
                normalOf(verts[0]!, verts[1]!, verts[2]!),
                box.center[2],
                opacity,
              ),
            });
          }
        }
        if (box.reference) {
          const [px, py] = project(...box.center);
          projected.current.push({ box, x: px, y: py });
        }
      }
      faces.sort((a, b) => a.depth - b.depth);
      for (const face of faces) {
        ctx.beginPath();
        face.pts.forEach(([x, y], i) => {
          if (i) ctx.lineTo(x, y);
          else ctx.moveTo(x, y);
        });
        ctx.closePath();
        ctx.fillStyle = face.colour;
        ctx.fill();
      }
      if (presentation.boundingBoxes) {
        ctx.strokeStyle = 'rgba(245,158,11,0.8)';
        for (const box of scene.boxes) {
          if (box.kind !== 'component' && box.kind !== 'model' && box.kind !== 'placeholder')
            continue;
          const [hx, hy, hz] = [box.size[0] / 2, box.size[1] / 2, box.size[2] / 2];
          const corners: Vec3[] = [];
          for (const sz of [-1, 1])
            for (const [sx, sy] of [
              [-1, -1],
              [1, -1],
              [1, 1],
              [-1, 1],
            ] as const)
              corners.push([
                box.center[0] + sx * hx,
                box.center[1] + sy * hy,
                box.center[2] + sz * hz,
              ]);
          const edges: Array<[number, number]> = [
            [0, 1],
            [1, 2],
            [2, 3],
            [3, 0],
            [4, 5],
            [5, 6],
            [6, 7],
            [7, 4],
            [0, 4],
            [1, 5],
            [2, 6],
            [3, 7],
          ];
          ctx.beginPath();
          for (const [from, to] of edges) {
            const [x1, y1] = project(...corners[from]!);
            const [x2, y2] = project(...corners[to]!);
            ctx.moveTo(x1, y1);
            ctx.lineTo(x2, y2);
          }
          ctx.stroke();
        }
      }
      if (presentation.axes) {
        const origin: Vec3 = [minX, minY, 0];
        const axes: Array<[Vec3, string, string]> = [
          [[minX + span * 0.25, minY, 0], '#ef4444', 'X'],
          [[minX, minY + span * 0.25, 0], '#22c55e', 'Y'],
          [[minX, minY, span * 0.25], '#3b82f6', 'Z'],
        ];
        ctx.font = '11px sans-serif';
        for (const [end, colour, label] of axes) {
          const [x1, y1] = project(...origin);
          const [x2, y2] = project(...end);
          ctx.strokeStyle = colour;
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();
          ctx.fillStyle = colour;
          ctx.fillText(label, x2 + 3, y2 - 3);
        }
      }
      if (measurePoints.length) {
        ctx.fillStyle = '#f59e0b';
        for (const point of measurePoints) {
          const [x, y] = project(...point);
          ctx.beginPath();
          ctx.arc(x, y, 4, 0, Math.PI * 2);
          ctx.fill();
        }
        if (measurePoints.length === 2) {
          const [x1, y1] = project(...measurePoints[0]!);
          const [x2, y2] = project(...measurePoints[1]!);
          ctx.strokeStyle = '#f59e0b';
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();
        }
      }
      ctx.fillStyle = '#e4e4e7';
      ctx.font = '11px sans-serif';
      for (const { box, x, y } of projected.current)
        if (box.kind === 'component' || box.kind === 'model')
          ctx.fillText(box.reference ?? '', x + 3, y - 3);
    },
    [scene, azimuth, elevation, zoom, pan, selected, presentation, measurePoints],
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.max(1, rect.width * dpr);
    canvas.height = Math.max(1, rect.height * dpr);
    ctx.scale(dpr, dpr);
    draw(ctx, rect.width, rect.height);
  }, [draw]);

  const flip = () => {
    const from = elevation;
    const to = elevation >= 0 ? -Math.max(20, elevation) : Math.max(20, -elevation);
    const started = performance.now();
    const step = (now: number) => {
      const progress = Math.min(1, (now - started) / 600);
      const eased = 1 - (1 - progress) ** 3;
      setElevation(from + (to - from) * eased);
      if (progress < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };

  const loadModelFile = async (file: File, target: 'model' | 'enclosure') => {
    const text = await file.text();
    try {
      if (target === 'enclosure') {
        const parsed = await client.kicad.view3d.enclosure.query({
          text,
          opacity: enclosure?.opacity ?? 0.35,
        });
        setEnclosure({ meshes: parsed.meshes, opacity: parsed.opacity });
        setDiagnostics(parsed.diagnostics);
        return;
      }
      if (!selected) {
        setDiagnostics([
          t('kicadView3d.modelDiagnostics', {
            reference: '—',
            message: 'select a component first',
          }),
        ]);
        return;
      }
      const parsed = await client.kicad.view3d.model.query({ text });
      if (parsed.meshes.length)
        setModelMeshes((current) => ({ ...current, [selected]: parsed.meshes }));
      setDiagnostics(
        parsed.diagnostics.map((message) =>
          t('kicadView3d.modelDiagnostics', { reference: selected, message }),
        ),
      );
    } catch (error) {
      setDiagnostics([error instanceof Error ? error.message : String(error)]);
    }
  };

  const toggle = (key: keyof typeof show) => setShow((s) => ({ ...s, [key]: !s[key] }));
  const toggleButton = (active: boolean, label: string, onClick: () => void) => (
    <Button size="sm" variant={active ? 'default' : 'ghost'} onClick={onClick}>
      {label}
    </Button>
  );

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex flex-wrap items-center gap-1 border-b p-1 text-xs">
        {(Object.keys(PRESET_VIEWS) as PresetView[]).map((view) => (
          <Button
            key={view}
            size="sm"
            variant="ghost"
            onClick={() => {
              setAzimuth(PRESET_VIEWS[view].azimuth);
              setElevation(PRESET_VIEWS[view].elevation);
              setPan([0, 0]);
            }}
          >
            {view}
          </Button>
        ))}
        <select aria-label="Mask colour" value={mask} onChange={(e) => setMask(e.target.value)}>
          {Object.keys(MASK_COLOURS).map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>
        <select
          aria-label="Finish"
          value={finish}
          onChange={(e) => setFinish(e.target.value as typeof finish)}
        >
          <option value="hasl">HASL</option>
          <option value="enig">ENIG</option>
          <option value="osp">OSP</option>
        </select>
        {(Object.keys(show) as Array<keyof typeof show>).map((key) => (
          <Button
            key={key}
            size="sm"
            variant={show[key] ? 'default' : 'ghost'}
            onClick={() => toggle(key)}
          >
            {key === 'paste' ? t('kicadView3d.paste') : key}
          </Button>
        ))}
        <label>
          {t('kicadView3d.explode')}{' '}
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={explode}
            onChange={(e) => setExplode(Number(e.target.value))}
          />
        </label>
        {toggleButton(panMode, t('kicadView3d.pan'), () => setPanMode((v) => !v))}
        {toggleButton(measureMode, t('kicadView3d.measure'), () => {
          setMeasureMode((v) => !v);
          setMeasurePoints([]);
        })}
        <Button size="sm" variant="ghost" onClick={flip}>
          {t('kicadView3d.flip')}
        </Button>
      </div>
      <div className="flex flex-wrap items-center gap-1 border-b p-1 text-xs">
        <select
          aria-label={t('kicadView3d.qualityHint')}
          value={presentation.mode}
          onChange={(e) => patchPresentation({ mode: e.target.value as 'fast' | 'quality' })}
        >
          <option value="quality">{t('kicadView3d.quality')}</option>
          <option value="fast">{t('kicadView3d.fast')}</option>
        </select>
        <span className="text-muted-foreground">{t('kicadView3d.qualityHint')}</span>
        {toggleButton(presentation.shadows, t('kicadView3d.shadows'), () =>
          patchPresentation({ shadows: !presentation.shadows }),
        )}
        {toggleButton(presentation.reflections, t('kicadView3d.reflections'), () =>
          patchPresentation({ reflections: !presentation.reflections }),
        )}
        {toggleButton(presentation.axes, t('kicadView3d.axes'), () =>
          patchPresentation({ axes: !presentation.axes }),
        )}
        {toggleButton(presentation.boundingBoxes, t('kicadView3d.boundingBoxes'), () =>
          patchPresentation({ boundingBoxes: !presentation.boundingBoxes }),
        )}
        <label>
          {t('kicadView3d.light')}{' '}
          <input
            type="range"
            min={-180}
            max={180}
            step={5}
            value={presentation.lightAzimuth}
            onChange={(e) => patchPresentation({ lightAzimuth: Number(e.target.value) })}
          />
          <input
            type="range"
            min={0}
            max={2}
            step={0.05}
            value={presentation.lightIntensity}
            onChange={(e) => patchPresentation({ lightIntensity: Number(e.target.value) })}
          />
        </label>
        <ColorPicker
          label={t('kicadView3d.background')}
          value={presentation.background}
          onChange={(value) => patchPresentation({ background: value.slice(0, 7) })}
        />
        {toggleButton(presentation.backgroundGradient !== null, t('kicadView3d.gradient'), () =>
          patchPresentation({
            backgroundGradient: presentation.backgroundGradient ? null : '#1c1c22',
          }),
        )}
        {presentation.backgroundGradient ? (
          <ColorPicker
            label={t('kicadView3d.gradient')}
            value={presentation.backgroundGradient}
            onChange={(value) => patchPresentation({ backgroundGradient: value.slice(0, 7) })}
          />
        ) : null}
      </div>
      <div className="flex flex-wrap items-center gap-1 border-b p-1 text-xs">
        <Button size="sm" variant="ghost" onClick={() => modelInputRef.current?.click()}>
          {t('kicadView3d.loadModel')}
        </Button>
        <input
          ref={modelInputRef}
          type="file"
          accept=".step,.stp,.wrl"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void loadModelFile(file, 'model');
            e.target.value = '';
          }}
        />
        <Button size="sm" variant="ghost" onClick={() => enclosureInputRef.current?.click()}>
          {t('kicadView3d.loadEnclosure')}
        </Button>
        <input
          ref={enclosureInputRef}
          type="file"
          accept=".step,.stp,.wrl"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void loadModelFile(file, 'enclosure');
            e.target.value = '';
          }}
        />
        {enclosure ? (
          <label>
            {t('kicadView3d.enclosureOpacity')}{' '}
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={enclosure.opacity}
              onChange={(e) => setEnclosure({ ...enclosure, opacity: Number(e.target.value) })}
            />
          </label>
        ) : null}
        <Button
          size="sm"
          variant="ghost"
          onClick={() =>
            downloadBoardFiles([{ filename: 'board.gltf', content: exportGltf(board, options) }])
          }
        >
          glTF
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={() =>
            downloadBoardFiles([{ filename: 'board.wrl', content: exportVrml(board, options) }])
          }
        >
          VRML
        </Button>
        {toggleButton(stepComponents, t('kicadView3d.stepComponents'), () =>
          setStepComponents((v) => !v),
        )}
        <Button
          size="sm"
          variant="ghost"
          onClick={() =>
            downloadBoardFiles([
              {
                filename: 'board.step',
                content: exportBoardStep(board, {
                  ...options,
                  includeComponents: stepComponents,
                  ...(selected ? { onlyReferences: undefined } : {}),
                }),
              },
            ])
          }
        >
          {t('kicadView3d.exportStep')}
        </Button>
        <label>
          {t('kicadView3d.pngWidth')}{' '}
          <select value={pngWidth} onChange={(e) => setPngWidth(Number(e.target.value))}>
            {[800, 1600, 3200].map((width) => (
              <option key={width} value={width}>
                {width}
              </option>
            ))}
          </select>
        </label>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            const canvas = canvasRef.current;
            if (!canvas) return;
            const rect = canvas.getBoundingClientRect();
            const offscreen = document.createElement('canvas');
            offscreen.width = pngWidth;
            offscreen.height = Math.max(1, Math.round((pngWidth * rect.height) / rect.width));
            const ctx = offscreen.getContext('2d');
            if (!ctx) return;
            draw(ctx, offscreen.width, offscreen.height);
            const a = document.createElement('a');
            a.href = offscreen.toDataURL('image/png');
            a.download = 'board-3d.png';
            a.click();
          }}
        >
          PNG
        </Button>
      </div>
      <canvas
        ref={canvasRef}
        className="min-h-0 flex-1 touch-none"
        aria-label={t('kicadView3d.aria')}
        onPointerDown={(e) => {
          drag.current = {
            x: e.clientX,
            y: e.clientY,
            moved: false,
            panning: panMode || e.shiftKey || e.button === 2,
          };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onContextMenu={(e) => e.preventDefault()}
        onPointerMove={(e) => {
          if (!drag.current) return;
          const dx = e.clientX - drag.current.x;
          const dy = e.clientY - drag.current.y;
          if (Math.abs(dx) + Math.abs(dy) > 3) drag.current.moved = true;
          if (drag.current.panning) setPan(([x, y]) => [x + dx, y + dy]);
          else {
            setAzimuth((v) => v + dx * 0.5);
            setElevation((v) => Math.max(-90, Math.min(90, v + dy * 0.5)));
          }
          drag.current = { ...drag.current, x: e.clientX, y: e.clientY };
        }}
        onPointerUp={(e) => {
          if (drag.current && !drag.current.moved) {
            const rect = e.currentTarget.getBoundingClientRect();
            const x = e.clientX - rect.left;
            const y = e.clientY - rect.top;
            const hit = projected.current
              .map((p) => ({ ...p, d: Math.hypot(p.x - x, p.y - y) }))
              .sort((a, b) => a.d - b.d)[0];
            if (hit && hit.d < 40 && hit.box.reference) {
              if (measureMode) {
                setMeasurePoints((points) =>
                  points.length >= 2 ? [hit.box.center] : [...points, hit.box.center],
                );
              } else {
                setSelected(hit.box.reference);
                onCrossProbe?.(hit.box.reference);
              }
            } else if (!measureMode) setSelected(null);
          }
          drag.current = null;
        }}
        onWheel={(e) => setZoom((v) => Math.max(0.2, Math.min(8, v * (e.deltaY < 0 ? 1.1 : 0.9))))}
      />
      <div className="border-t p-1 text-xs text-muted-foreground">
        {selected ? `${t('kicadView3d.selected', { reference: selected })} · ` : ''}
        {t('kicadView3d.components', {
          count: scene.boxes.filter((b) => b.kind === 'component' || b.kind === 'model').length,
        })}{' '}
        ·{' '}
        {collisions.length
          ? t('kicadView3d.collisions', {
              list: collisions.map((c) => `${c.a}↔${c.b}`).join(', '),
            })
          : t('kicadView3d.noCollisions')}{' '}
        ·{' '}
        {t('kicadView3d.height', {
          value: (scene.bounds.max[2] - scene.bounds.min[2]).toFixed(1),
        })}
        {measurePoints.length === 2
          ? ` · ${t('kicadView3d.measureDistance', {
              value: measure3d(measurePoints[0]!, measurePoints[1]!).distance.toFixed(2),
            })}`
          : ''}
        {diagnostics.length ? ` · ${diagnostics.join('; ')}` : ''}
      </div>
    </div>
  );
}
