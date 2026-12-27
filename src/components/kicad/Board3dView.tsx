import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import type { Board } from '@/lib/kicad/board';
import { downloadBoardFiles } from '@/lib/kicad/download-board-files';
import {
  buildBoardScene,
  componentCollisions,
  exportGltf,
  exportVrml,
  MASK_COLOURS,
  PRESET_VIEWS,
  type PresetView,
  type SceneBox,
} from '@/lib/kicad/view3d';

const shade = (hex: string, factor: number) => {
  const n = Number.parseInt(hex.replace('#', ''), 16);
  const ch = (v: number) => Math.max(0, Math.min(255, Math.round(v * factor)));
  return `rgb(${ch((n >> 16) & 255)},${ch((n >> 8) & 255)},${ch(n & 255)})`;
};

/**
 * PCB 3D sub-editor (slice 11): orbit canvas over the pure scene engine —
 * drag orbits, wheel zooms, preset views, layer toggles, mask/finish
 * colours, exploded slider, click cross-probes the component, collision
 * readout, glTF/VRML/PNG export. Painter-sorted shaded boxes; the scene
 * model is shared with the server `kicad.view3d.*` procedures.
 */
export function Board3dView({ board }: { board: Board }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [azimuth, setAzimuth] = useState<number>(PRESET_VIEWS.iso.azimuth);
  const [elevation, setElevation] = useState<number>(PRESET_VIEWS.iso.elevation);
  const [zoom, setZoom] = useState(1);
  const [explode, setExplode] = useState(0);
  const [mask, setMask] = useState('green');
  const [finish, setFinish] = useState<'hasl' | 'enig' | 'osp'>('hasl');
  const [show, setShow] = useState({ copper: true, silk: true, components: true, board: true });
  const [selected, setSelected] = useState<string | null>(null);
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const projected = useRef<Array<{ box: SceneBox; x: number; y: number }>>([]);

  const options = useMemo(
    () => ({
      maskColour: MASK_COLOURS[mask],
      finish,
      explode,
      showCopper: show.copper,
      showSilk: show.silk,
      showComponents: show.components,
      showBoard: show.board,
    }),
    [mask, finish, explode, show],
  );
  const scene = useMemo(() => buildBoardScene(board, options), [board, options]);
  const collisions = useMemo(() => componentCollisions(board), [board]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.max(1, rect.width * dpr);
    canvas.height = Math.max(1, rect.height * dpr);
    ctx.scale(dpr, dpr);
    ctx.fillStyle = '#101014';
    ctx.fillRect(0, 0, rect.width, rect.height);
    const [minX, minY] = scene.bounds.min;
    const [maxX, maxY] = scene.bounds.max;
    const span = Math.max(maxX - minX, maxY - minY, 10);
    const scale = ((Math.min(rect.width, rect.height) * 0.8) / span) * zoom;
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
        rect.width / 2 + rx * scale,
        rect.height / 2 + (ry * Math.sin(el) - z) * scale,
        ry * Math.cos(el) + z * Math.sin(el),
      ];
    };
    type Face = { pts: Array<[number, number]>; depth: number; colour: string };
    const faces: Face[] = [];
    projected.current = [];
    for (const box of scene.boxes) {
      const a = (box.angle * Math.PI) / 180;
      const corners: Array<[number, number, number]> = [];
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
      const quads: Array<[number[], number]> = [
        [[4, 5, 6, 7], 1],
        [[0, 1, 5, 4], 0.62],
        [[1, 2, 6, 5], 0.78],
        [[2, 3, 7, 6], 0.7],
        [[3, 0, 4, 7], 0.55],
      ];
      for (const [idx, f] of quads)
        faces.push({
          pts: idx.map((i) => [p[i]![0], p[i]![1]]),
          depth: idx.reduce((sum, i) => sum + p[i]![2], 0) / 4,
          colour: shade(box.colour, selected === box.reference ? 1.6 : f),
        });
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
    ctx.fillStyle = '#e4e4e7';
    ctx.font = '11px sans-serif';
    for (const { box, x, y } of projected.current)
      if (box.kind === 'component') ctx.fillText(box.reference ?? '', x + 3, y - 3);
  }, [scene, azimuth, elevation, zoom, selected]);

  const toggle = (key: keyof typeof show) => setShow((s) => ({ ...s, [key]: !s[key] }));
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
            {key}
          </Button>
        ))}
        <label>
          Explode{' '}
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={explode}
            onChange={(e) => setExplode(Number(e.target.value))}
          />
        </label>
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
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            const canvas = canvasRef.current;
            if (!canvas) return;
            const a = document.createElement('a');
            a.href = canvas.toDataURL('image/png');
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
        aria-label="PCB 3D view — drag to orbit, wheel to zoom, click a component to select it"
        onPointerDown={(e) => {
          drag.current = { x: e.clientX, y: e.clientY, moved: false };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!drag.current) return;
          const dx = e.clientX - drag.current.x;
          const dy = e.clientY - drag.current.y;
          if (Math.abs(dx) + Math.abs(dy) > 3) drag.current.moved = true;
          setAzimuth((v) => v + dx * 0.5);
          setElevation((v) => Math.max(-90, Math.min(90, v + dy * 0.5)));
          drag.current = { x: e.clientX, y: e.clientY, moved: drag.current.moved };
        }}
        onPointerUp={(e) => {
          if (drag.current && !drag.current.moved) {
            const rect = e.currentTarget.getBoundingClientRect();
            const x = e.clientX - rect.left;
            const y = e.clientY - rect.top;
            const hit = projected.current
              .map((p) => ({ ...p, d: Math.hypot(p.x - x, p.y - y) }))
              .sort((a, b) => a.d - b.d)[0];
            setSelected(hit && hit.d < 40 ? (hit.box.reference ?? null) : null);
          }
          drag.current = null;
        }}
        onWheel={(e) => setZoom((v) => Math.max(0.2, Math.min(8, v * (e.deltaY < 0 ? 1.1 : 0.9))))}
      />
      <div className="border-t p-1 text-xs text-muted-foreground">
        {selected ? `Selected ${selected} · ` : ''}
        {scene.boxes.filter((b) => b.kind === 'component').length} components ·{' '}
        {collisions.length
          ? `collisions: ${collisions.map((c) => `${c.a}↔${c.b}`).join(', ')}`
          : 'no component collisions'}{' '}
        · height {(scene.bounds.max[2] - scene.bounds.min[2]).toFixed(1)} mm
      </div>
    </div>
  );
}
