/**
 * PCB 3D viewer scene engine (slice 11, docs/plans/kicad-editor.md §6):
 * pure board → 3D scene compilation. The substrate is extruded from the
 * Edge.Cuts outline, copper/silk/paste become thin surface boxes, and each
 * footprint becomes a component body (courtyard footprint, height estimated
 * from the library id, overridable per reference) or a missing-model
 * placeholder. Bottom-side parts hang below the board. The same scene
 * feeds the panel's orbit canvas, collision/clearance checks, measurement,
 * and glTF / VRML export — one evaluated form, no second geometry path.
 */
import type { Board, FootprintInstance } from './board';
import { boxMesh, type ModelMesh, meshBounds, transformModelMesh, type Vec3 } from './model-mesh';
import { exportStepMeshes } from './step-model';

export type { Vec3 } from './model-mesh';

export interface SceneBox {
  id: string;
  kind:
    | 'substrate'
    | 'copper'
    | 'silk'
    | 'paste'
    | 'component'
    | 'placeholder'
    | 'via'
    | 'model'
    | 'enclosure';
  /** Centre in mm; z = 0 is the board top surface, board extends to -thickness. */
  center: Vec3;
  size: Vec3;
  /** Rotation about z in degrees (footprint angle). */
  angle: number;
  colour: string;
  reference?: string | undefined;
  layer?: string | undefined;
  side?: 'top' | 'bottom' | undefined;
  /** Placed triangulated geometry for kind model/enclosure (world mm). */
  mesh?: ModelMesh | undefined;
  opacity?: number | undefined;
}

export interface View3dOptions {
  maskColour?: string | undefined;
  finish?: 'hasl' | 'enig' | 'osp' | undefined;
  showCopper?: boolean | undefined;
  showSilk?: boolean | undefined;
  showPaste?: boolean | undefined;
  showComponents?: boolean | undefined;
  showBoard?: boolean | undefined;
  /** 0 = assembled, 1 = fully exploded along z. */
  explode?: number | undefined;
  /** Per-reference model overrides (offset/rotation/scale/height). */
  models?:
    | Record<
        string,
        {
          height?: number | undefined;
          offset?: Vec3 | undefined;
          rotation?: Vec3 | undefined;
          scale?: Vec3 | undefined;
          missing?: boolean | undefined;
        }
      >
    | undefined;
  /** Parsed STEP/VRML meshes per reference (slice 41); replaces the box. */
  modelMeshes?: Record<string, ModelMesh[]> | undefined;
  /** Enclosure reference overlay (slice 41), transparent by default. */
  enclosure?:
    | { meshes: ModelMesh[]; opacity?: number | undefined; offset?: Vec3 | undefined }
    | undefined;
}

/** Presentation settings (slice 41): lighting, background, render mode. */
export interface View3dPresentation {
  /** fast = flat shaded; quality = high-quality shaded + shadow/AO approx. */
  mode: 'fast' | 'quality';
  lightAzimuth: number;
  lightElevation: number;
  lightIntensity: number;
  ambient: number;
  shadows: boolean;
  reflections: boolean;
  background: string;
  backgroundGradient: string | null;
  axes: boolean;
  boundingBoxes: boolean;
}

export const DEFAULT_PRESENTATION: View3dPresentation = {
  mode: 'quality',
  lightAzimuth: -35,
  lightElevation: 55,
  lightIntensity: 1,
  ambient: 0.35,
  shadows: true,
  reflections: true,
  background: '#101014',
  backgroundGradient: '#1c1c22',
  axes: false,
  boundingBoxes: false,
};

const clamp = (value: number, min: number, max: number, fallback: number) =>
  Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
const hexOr = (value: unknown, fallback: string) =>
  typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value) ? value : fallback;

/** Junk-tolerant normalisation of persisted presentation settings. */
export function normalizePresentation(input: unknown): View3dPresentation {
  const raw = (input ?? {}) as Partial<View3dPresentation>;
  return {
    mode: raw.mode === 'fast' ? 'fast' : 'quality',
    lightAzimuth: clamp(
      raw.lightAzimuth ?? Number.NaN,
      -360,
      360,
      DEFAULT_PRESENTATION.lightAzimuth,
    ),
    lightElevation: clamp(
      raw.lightElevation ?? Number.NaN,
      -90,
      90,
      DEFAULT_PRESENTATION.lightElevation,
    ),
    lightIntensity: clamp(
      raw.lightIntensity ?? Number.NaN,
      0,
      3,
      DEFAULT_PRESENTATION.lightIntensity,
    ),
    ambient: clamp(raw.ambient ?? Number.NaN, 0, 1, DEFAULT_PRESENTATION.ambient),
    shadows: raw.shadows !== false,
    reflections: raw.reflections !== false,
    background: hexOr(raw.background, DEFAULT_PRESENTATION.background),
    backgroundGradient:
      raw.backgroundGradient === null
        ? null
        : hexOr(raw.backgroundGradient, DEFAULT_PRESENTATION.backgroundGradient!),
    axes: raw.axes === true,
    boundingBoxes: raw.boundingBoxes === true,
  };
}

export interface BoardScene {
  boxes: SceneBox[];
  outline: Array<[number, number]>;
  bounds: { min: Vec3; max: Vec3 };
  thickness: number;
  maskColour: string;
  finishColour: string;
}

const FINISH_COLOURS = { hasl: '#c0c4cc', enig: '#d4af37', osp: '#b87333' } as const;
export const MASK_COLOURS: Record<string, string> = {
  green: '#14532d',
  red: '#7f1d1d',
  blue: '#1e3a8a',
  black: '#171717',
  white: '#e5e5e5',
  purple: '#4c1d95',
  yellow: '#a16207',
};

/** Component body height estimate from the footprint library id (mm). */
export function componentHeight(libId: string): number {
  const id = libId.toLowerCase();
  if (/capacitor.*(radial|electrolytic)|cp_radial/.test(id)) return 11;
  if (/pinheader|pin_header|header/.test(id)) return 8.5;
  if (/usb|hdmi|rj45|ethernet/.test(id)) return 6;
  if (/terminal|phoenix|screw/.test(id)) return 10;
  if (/sot-223|dpack|to-220|to-252/.test(id)) return 2.3;
  if (/sot-23|sod-123|sod-323/.test(id)) return 1.1;
  if (/qfn|dfn|bga|lga/.test(id)) return 0.9;
  if (/soic|so-|tssop|ssop|qfp|lqfp|tqfp/.test(id)) return 1.6;
  if (/dip|pdip/.test(id)) return 5;
  if (/led/.test(id)) return 1.1;
  if (/crystal|oscillator/.test(id)) return 1;
  if (/inductor/.test(id)) return 3;
  if (/resistor.*(0402|0603|0805|1206|1210|2010|2512)|capacitor.*(0402|0603|0805|1206)/.test(id))
    return 0.8;
  if (/battery|cr2032/.test(id)) return 4;
  return 1.6;
}

/** Board outline polygon from Edge.Cuts graphics (bbox fallback). */
export function boardOutline(board: Board): Array<[number, number]> {
  const cuts = board.graphics.filter((g) => g.layer === 'Edge.Cuts');
  const rect = cuts.find((g) => g.kind === 'rect');
  if (rect) {
    const [x1, y1] = rect.start;
    const [x2, y2] = rect.end;
    return [
      [Math.min(x1, x2), Math.min(y1, y2)],
      [Math.max(x1, x2), Math.min(y1, y2)],
      [Math.max(x1, x2), Math.max(y1, y2)],
      [Math.min(x1, x2), Math.max(y1, y2)],
    ];
  }
  const points: Array<[number, number]> = [];
  for (const g of cuts) points.push(g.start, g.end);
  if (points.length === 0) for (const fp of board.footprints) points.push([fp.x, fp.y]);
  if (points.length === 0)
    return [
      [0, 0],
      [100, 0],
      [100, 80],
      [0, 80],
    ];
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const pad = cuts.length ? 0 : 5;
  const minX = Math.min(...xs) - pad;
  const maxX = Math.max(...xs) + pad;
  const minY = Math.min(...ys) - pad;
  const maxY = Math.max(...ys) + pad;
  return [
    [minX, minY],
    [maxX, minY],
    [maxX, maxY],
    [minX, maxY],
  ];
}

const rotate = (x: number, y: number, angleDeg: number): [number, number] => {
  const a = (angleDeg * Math.PI) / 180;
  return [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
};

function componentBox(fp: FootprintInstance, options: View3dOptions, thickness: number): SceneBox {
  const model = options.models?.[fp.reference];
  const side = fp.layer.startsWith('B.') ? 'bottom' : 'top';
  const scale = model?.scale ?? [1, 1, 1];
  const height = (model?.height ?? componentHeight(fp.libId)) * scale[2];
  const width = Math.max(0.4, fp.courtyardWidth - 0.5) * scale[0];
  const depth = Math.max(0.4, fp.courtyardHeight - 0.5) * scale[1];
  const explode = (options.explode ?? 0) * 12;
  const offset = model?.offset ?? [0, 0, 0];
  const z =
    side === 'top'
      ? height / 2 + explode + offset[2]
      : -thickness - height / 2 - explode + offset[2];
  return {
    id: `component:${fp.uuid}`,
    kind: model?.missing ? 'placeholder' : 'component',
    center: [fp.x + offset[0], fp.y + offset[1], z],
    size: [width, depth, height],
    angle: fp.angle + (model?.rotation?.[2] ?? 0),
    colour: model?.missing ? '#f59e0b' : '#26262b',
    reference: fp.reference,
    layer: fp.layer,
    side,
  };
}

export function buildBoardScene(board: Board, options: View3dOptions = {}): BoardScene {
  const outline = boardOutline(board);
  const xs = outline.map((p) => p[0]);
  const ys = outline.map((p) => p[1]);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const thickness = board.thickness > 0 ? board.thickness : 1.6;
  const maskColour = options.maskColour ?? MASK_COLOURS.green!;
  const finishColour = FINISH_COLOURS[options.finish ?? 'hasl'];
  const boxes: SceneBox[] = [];
  if (options.showBoard !== false)
    boxes.push({
      id: 'substrate',
      kind: 'substrate',
      center: [(minX + maxX) / 2, (minY + maxY) / 2, -thickness / 2],
      size: [maxX - minX, maxY - minY, thickness],
      angle: 0,
      colour: maskColour,
    });
  if (options.showCopper !== false) {
    for (const track of board.tracks) {
      const top = track.layer.startsWith('F.');
      const dx = track.end[0] - track.start[0];
      const dy = track.end[1] - track.start[1];
      boxes.push({
        id: `track:${track.uuid}`,
        kind: 'copper',
        center: [
          (track.start[0] + track.end[0]) / 2,
          (track.start[1] + track.end[1]) / 2,
          top ? 0.018 : -thickness - 0.018,
        ],
        size: [Math.hypot(dx, dy), track.width, 0.035],
        angle: (Math.atan2(dy, dx) * 180) / Math.PI,
        colour: finishColour,
        layer: track.layer,
        side: top ? 'top' : 'bottom',
      });
    }
    for (const fp of board.footprints)
      for (const pad of fp.pads) {
        const [rx, ry] = rotate(pad.x, pad.y, fp.angle);
        const top = fp.layer.startsWith('F.');
        boxes.push({
          id: `pad:${fp.uuid}:${pad.number}`,
          kind: 'copper',
          center: [fp.x + rx, fp.y + ry, top ? 0.018 : -thickness - 0.018],
          size: [pad.width, pad.height, 0.035],
          angle: fp.angle,
          colour: finishColour,
          reference: fp.reference,
          side: top ? 'top' : 'bottom',
        });
      }
    for (const via of board.vias)
      boxes.push({
        id: `via:${via.uuid}`,
        kind: 'via',
        center: [via.x, via.y, -thickness / 2],
        size: [via.size, via.size, thickness + 0.07],
        angle: 0,
        colour: finishColour,
      });
  }
  if (options.showSilk !== false)
    for (const g of board.graphics.filter((g) => g.layer.endsWith('SilkS'))) {
      const top = g.layer.startsWith('F.');
      const dx = g.end[0] - g.start[0];
      const dy = g.end[1] - g.start[1];
      boxes.push({
        id: `silk:${g.uuid}`,
        kind: 'silk',
        center: [
          (g.start[0] + g.end[0]) / 2,
          (g.start[1] + g.end[1]) / 2,
          top ? 0.01 : -thickness - 0.01,
        ],
        size: [Math.max(0.1, Math.hypot(dx, dy)), Math.max(0.1, g.width), 0.02],
        angle: (Math.atan2(dy, dx) * 180) / Math.PI,
        colour: '#f5f5f4',
        layer: g.layer,
        side: top ? 'top' : 'bottom',
      });
    }
  if (options.showPaste !== false)
    for (const fp of board.footprints)
      for (const pad of fp.pads) {
        const pasteLayer = pad.layers.find((layer) => layer.endsWith('Paste'));
        if (!pasteLayer) continue;
        const [rx, ry] = rotate(pad.x, pad.y, fp.angle);
        const top = pasteLayer.startsWith('F.');
        boxes.push({
          id: `paste:${fp.uuid}:${pad.number}`,
          kind: 'paste',
          center: [fp.x + rx, fp.y + ry, top ? 0.06 : -thickness - 0.06],
          size: [pad.width * 0.9, pad.height * 0.9, 0.12],
          angle: fp.angle,
          colour: '#9ca3af',
          reference: fp.reference,
          layer: pasteLayer,
          side: top ? 'top' : 'bottom',
        });
      }
  if (options.showComponents !== false)
    for (const fp of board.footprints) {
      const meshes = options.modelMeshes?.[fp.reference];
      if (!meshes?.length || options.models?.[fp.reference]?.missing) {
        boxes.push(componentBox(fp, options, thickness));
        continue;
      }
      const model = options.models?.[fp.reference];
      const side = fp.layer.startsWith('B.') ? 'bottom' : 'top';
      const explode = (options.explode ?? 0) * 12;
      for (const [index, mesh] of meshes.entries()) {
        const adjusted = transformModelMesh(mesh, {
          ...(model?.scale ? { scale: model.scale } : {}),
          ...(model?.rotation ? { rotation: model.rotation } : {}),
          ...(model?.offset ? { offset: model.offset } : {}),
        });
        const placed: ModelMesh = {
          ...adjusted,
          vertices: adjusted.vertices.map((v) => {
            const [rx, ry] = rotate(v[0], -v[1], fp.angle);
            return [
              fp.x + rx,
              fp.y + ry,
              side === 'top' ? v[2] + explode : -thickness - v[2] - explode,
            ] as Vec3;
          }),
        };
        const bounds = meshBounds([placed])!;
        boxes.push({
          id: `model:${fp.uuid}:${index}`,
          kind: 'model',
          center: [
            (bounds.min[0] + bounds.max[0]) / 2,
            (bounds.min[1] + bounds.max[1]) / 2,
            (bounds.min[2] + bounds.max[2]) / 2,
          ],
          size: [
            bounds.max[0] - bounds.min[0],
            bounds.max[1] - bounds.min[1],
            bounds.max[2] - bounds.min[2],
          ],
          angle: 0,
          colour: placed.colour ?? '#26262b',
          reference: fp.reference,
          layer: fp.layer,
          side,
          mesh: placed,
          ...(placed.opacity !== undefined ? { opacity: placed.opacity } : {}),
        });
      }
    }
  if (options.enclosure?.meshes.length) {
    const offset = options.enclosure.offset ?? [0, 0, 0];
    const opacity = options.enclosure.opacity ?? 0.35;
    for (const [index, mesh] of options.enclosure.meshes.entries()) {
      const placed: ModelMesh = {
        ...mesh,
        opacity,
        vertices: mesh.vertices.map(
          (v) => [v[0] + offset[0], -v[1] + offset[1], v[2] + offset[2]] as Vec3,
        ),
      };
      const bounds = meshBounds([placed])!;
      boxes.push({
        id: `enclosure:${index}`,
        kind: 'enclosure',
        center: [
          (bounds.min[0] + bounds.max[0]) / 2,
          (bounds.min[1] + bounds.max[1]) / 2,
          (bounds.min[2] + bounds.max[2]) / 2,
        ],
        size: [
          bounds.max[0] - bounds.min[0],
          bounds.max[1] - bounds.min[1],
          bounds.max[2] - bounds.min[2],
        ],
        angle: 0,
        colour: placed.colour ?? '#64748b',
        mesh: placed,
        opacity,
      });
    }
  }
  let maxZ = 0;
  let minZ = -thickness;
  for (const box of boxes) {
    maxZ = Math.max(maxZ, box.center[2] + box.size[2] / 2);
    minZ = Math.min(minZ, box.center[2] - box.size[2] / 2);
  }
  return {
    boxes,
    outline,
    bounds: { min: [minX, minY, minZ], max: [maxX, maxY, maxZ] },
    thickness,
    maskColour,
    finishColour,
  };
}

export interface Collision {
  a: string;
  b: string;
  /** AABB overlap depth in mm (min axis). */
  overlap: number;
  clearance: number;
}

/** Component-vs-component AABB collision + clearance report (same side). */
export function componentCollisions(
  board: Board,
  options: View3dOptions & { minClearance?: number } = {},
): Collision[] {
  const scene = buildBoardScene(board, { ...options, showCopper: false, showSilk: false });
  const parts = scene.boxes.filter(
    (b) => b.kind === 'component' || b.kind === 'placeholder' || b.kind === 'model',
  );
  const aabb = (box: SceneBox) => {
    const corners = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].map(([sx, sy]) => rotate((sx! * box.size[0]) / 2, (sy! * box.size[1]) / 2, box.angle));
    const xs = corners.map((c) => box.center[0] + c[0]);
    const ys = corners.map((c) => box.center[1] + c[1]);
    return {
      minX: Math.min(...xs),
      maxX: Math.max(...xs),
      minY: Math.min(...ys),
      maxY: Math.max(...ys),
      minZ: box.center[2] - box.size[2] / 2,
      maxZ: box.center[2] + box.size[2] / 2,
    };
  };
  const result: Collision[] = [];
  for (let i = 0; i < parts.length; i++)
    for (let j = i + 1; j < parts.length; j++) {
      const a = parts[i]!;
      const b = parts[j]!;
      if (a.side !== b.side) continue;
      const ba = aabb(a);
      const bb = aabb(b);
      const overlapX = Math.min(ba.maxX, bb.maxX) - Math.max(ba.minX, bb.minX);
      const overlapY = Math.min(ba.maxY, bb.maxY) - Math.max(ba.minY, bb.minY);
      const overlapZ = Math.min(ba.maxZ, bb.maxZ) - Math.max(ba.minZ, bb.minZ);
      const gapX = Math.max(ba.minX - bb.maxX, bb.minX - ba.maxX);
      const gapY = Math.max(ba.minY - bb.maxY, bb.minY - ba.maxY);
      const clearance = Math.hypot(Math.max(0, gapX), Math.max(0, gapY));
      if (overlapX > 0 && overlapY > 0 && overlapZ > 0)
        result.push({
          a: a.reference ?? a.id,
          b: b.reference ?? b.id,
          overlap: Math.min(overlapX, overlapY),
          clearance: 0,
        });
      else if (clearance < (options.minClearance ?? 0))
        result.push({ a: a.reference ?? a.id, b: b.reference ?? b.id, overlap: 0, clearance });
    }
  return result;
}

/**
 * Cross-probe target for a clicked 3D model: the footprint to highlight
 * on the board and the schematic symbol path/reference to highlight.
 */
export function crossProbeTarget(
  board: Board,
  reference: string,
): { reference: string; footprintUuid: string; symbolPath: string | null } | null {
  const fp = board.footprints.find((entry) => entry.reference === reference);
  if (!fp) return null;
  return { reference, footprintUuid: fp.uuid, symbolPath: fp.symbolPath ?? null };
}

export interface ExportStepOptions extends View3dOptions {
  includeComponents?: boolean | undefined;
  /** When set, only these references are exported as components. */
  onlyReferences?: string[] | undefined;
  excludeReferences?: string[] | undefined;
  projectName?: string | undefined;
}

/**
 * Board STEP export (AP214 faceted): substrate plus component bodies —
 * parsed model meshes when supplied, estimated boxes otherwise —
 * with include/exclude reference filtering. STEP y is negated from
 * board y (board y down, STEP y up).
 */
export function exportBoardStep(board: Board, options: ExportStepOptions = {}): string {
  const scene = buildBoardScene(board, {
    ...options,
    showCopper: false,
    showSilk: false,
    showPaste: false,
    showComponents: options.includeComponents !== false,
  });
  const only = options.onlyReferences ? new Set(options.onlyReferences) : null;
  const exclude = new Set(options.excludeReferences ?? []);
  const meshes: ModelMesh[] = [];
  for (const box of scene.boxes) {
    if (box.kind === 'enclosure') continue;
    if (box.reference && only && !only.has(box.reference)) continue;
    if (box.reference && exclude.has(box.reference)) continue;
    const source = box.mesh ?? boxMesh(box.reference ?? box.id, box.center, box.size, box.colour);
    // Rotate box bodies by the footprint angle; meshes are pre-placed.
    const rotated = box.mesh
      ? source
      : {
          ...source,
          vertices: source.vertices.map((v) => {
            const [rx, ry] = rotate(v[0] - box.center[0], v[1] - box.center[1], box.angle);
            return [box.center[0] + rx, box.center[1] + ry, v[2]] as Vec3;
          }),
        };
    meshes.push({
      ...rotated,
      name: box.reference ?? box.id,
      vertices: rotated.vertices.map((v) => [v[0], -v[1], v[2]] as Vec3),
      faces: rotated.faces.map((face) => [face[0], face[2], face[1]] as [number, number, number]),
    });
  }
  return exportStepMeshes(meshes, options.projectName ?? 'dockflow');
}

export function measure3d(a: Vec3, b: Vec3) {
  const delta: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  return { delta, distance: Math.hypot(...delta) };
}

export const PRESET_VIEWS = {
  top: { azimuth: 0, elevation: 90 },
  bottom: { azimuth: 0, elevation: -90 },
  iso: { azimuth: -35, elevation: 35 },
  front: { azimuth: 0, elevation: 0 },
  side: { azimuth: 90, elevation: 0 },
  back: { azimuth: 180, elevation: 20 },
} as const;
export type PresetView = keyof typeof PRESET_VIEWS;

const hexToRgb = (hex: string): [number, number, number] => {
  const n = Number.parseInt(hex.replace('#', ''), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};

/** glTF 2.0 JSON with embedded buffer (unit cube scaled per node, metres). */
export function exportGltf(board: Board, options: View3dOptions = {}): string {
  const scene = buildBoardScene(board, options);
  // Unit cube centred at origin: 24 verts, 36 indices.
  const faces: Array<[Vec3, Vec3, Vec3, Vec3]> = [];
  const c = 0.5;
  const quads: Vec3[][] = [
    [
      [-c, -c, c],
      [c, -c, c],
      [c, c, c],
      [-c, c, c],
    ],
    [
      [c, -c, -c],
      [-c, -c, -c],
      [-c, c, -c],
      [c, c, -c],
    ],
    [
      [c, -c, c],
      [c, -c, -c],
      [c, c, -c],
      [c, c, c],
    ],
    [
      [-c, -c, -c],
      [-c, -c, c],
      [-c, c, c],
      [-c, c, -c],
    ],
    [
      [-c, c, c],
      [c, c, c],
      [c, c, -c],
      [-c, c, -c],
    ],
    [
      [-c, -c, -c],
      [c, -c, -c],
      [c, -c, c],
      [-c, -c, c],
    ],
  ];
  for (const q of quads) faces.push(q as [Vec3, Vec3, Vec3, Vec3]);
  const positions: number[] = [];
  const indices: number[] = [];
  faces.forEach((quad, f) => {
    for (const v of quad) positions.push(...v);
    const base = f * 4;
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  });
  const posBytes = new Float32Array(positions);
  const idxBytes = new Uint16Array(indices);
  // Model/enclosure meshes get their own geometry appended to the buffer.
  const meshBoxes = scene.boxes.filter((box) => box.mesh);
  const chunks: Uint8Array[] = [new Uint8Array(posBytes.buffer), new Uint8Array(idxBytes.buffer)];
  const accessors: unknown[] = [
    {
      bufferView: 0,
      componentType: 5126,
      count: 24,
      type: 'VEC3',
      min: [-0.5, -0.5, -0.5],
      max: [0.5, 0.5, 0.5],
    },
    { bufferView: 1, componentType: 5123, count: 36, type: 'SCALAR' },
  ];
  const bufferViews: unknown[] = [
    { buffer: 0, byteOffset: 0, byteLength: posBytes.byteLength },
    { buffer: 0, byteOffset: posBytes.byteLength, byteLength: idxBytes.byteLength },
  ];
  let byteOffset = posBytes.byteLength + idxBytes.byteLength;
  const meshGeometry = new Map<string, { position: number; indices: number }>();
  for (const box of meshBoxes) {
    const mesh = box.mesh!;
    const meshPositions = new Float32Array(mesh.vertices.length * 3);
    mesh.vertices.forEach((v, i) => {
      meshPositions[i * 3] = v[0] / 1000;
      meshPositions[i * 3 + 1] = v[2] / 1000;
      meshPositions[i * 3 + 2] = -v[1] / 1000;
    });
    const flat = mesh.faces.flatMap((face) => [face[0], face[2], face[1]]);
    const wide = mesh.vertices.length > 65535;
    const meshIndices = wide ? new Uint32Array(flat) : new Uint16Array(flat);
    const bounds = meshBounds([mesh])!;
    const positionAccessor = accessors.length;
    bufferViews.push({
      buffer: 0,
      byteOffset,
      byteLength: meshPositions.byteLength,
    });
    accessors.push({
      bufferView: bufferViews.length - 1,
      componentType: 5126,
      count: mesh.vertices.length,
      type: 'VEC3',
      min: [bounds.min[0] / 1000, bounds.min[2] / 1000, -bounds.max[1] / 1000],
      max: [bounds.max[0] / 1000, bounds.max[2] / 1000, -bounds.min[1] / 1000],
    });
    byteOffset += meshPositions.byteLength;
    chunks.push(new Uint8Array(meshPositions.buffer));
    const indexAccessor = accessors.length;
    bufferViews.push({ buffer: 0, byteOffset, byteLength: meshIndices.byteLength });
    accessors.push({
      bufferView: bufferViews.length - 1,
      componentType: wide ? 5125 : 5123,
      count: flat.length,
      type: 'SCALAR',
    });
    byteOffset += meshIndices.byteLength;
    chunks.push(new Uint8Array(meshIndices.buffer));
    meshGeometry.set(box.id, { position: positionAccessor, indices: indexAccessor });
  }
  const buffer = new Uint8Array(byteOffset);
  let writeAt = 0;
  for (const chunk of chunks) {
    buffer.set(chunk, writeAt);
    writeAt += chunk.byteLength;
  }
  let binary = '';
  for (const byte of buffer) binary += String.fromCharCode(byte);
  const materials = new Map<string, number>();
  const materialList: unknown[] = [];
  const materialFor = (colour: string) => {
    if (!materials.has(colour)) {
      materials.set(colour, materialList.length);
      materialList.push({
        name: colour,
        pbrMetallicRoughness: { baseColorFactor: [...hexToRgb(colour), 1], roughnessFactor: 0.6 },
      });
    }
    return materials.get(colour)!;
  };
  const materialMeshCount = () => materialList.length;
  const boxNodes = scene.boxes.filter((box) => !box.mesh);
  const nodes: unknown[] = boxNodes.map((box) => {
    const a = (box.angle * Math.PI) / 180;
    return {
      name: box.reference ?? box.id,
      mesh: materialFor(box.colour),
      // glTF: metres, y-up. Board x→x, board y→-z, board z→y.
      translation: [box.center[0] / 1000, box.center[2] / 1000, -box.center[1] / 1000],
      rotation: [0, Math.sin(a / 2), 0, Math.cos(a / 2)],
      scale: [box.size[0] / 1000, box.size[2] / 1000, box.size[1] / 1000],
    };
  });
  const meshes: unknown[] = [];
  // Cube meshes are material-indexed; built after materialFor settles.
  const meshNodeStart = nodes.length;
  for (const box of meshBoxes) {
    const geometry = meshGeometry.get(box.id)!;
    nodes.push({
      name: box.reference ?? box.id,
      mesh: -1, // patched below once cube mesh count is known
      _geometry: geometry,
      _material: materialFor(box.colour),
    });
  }
  for (let i = 0; i < materialMeshCount(); i += 1)
    meshes.push({ primitives: [{ attributes: { POSITION: 0 }, indices: 1, material: i }] });
  for (let i = meshNodeStart; i < nodes.length; i += 1) {
    const node = nodes[i] as {
      mesh: number;
      _geometry: { position: number; indices: number };
      _material: number;
    };
    node.mesh = meshes.length;
    meshes.push({
      primitives: [
        {
          attributes: { POSITION: node._geometry.position },
          indices: node._geometry.indices,
          material: node._material,
        },
      ],
    });
    delete (node as Record<string, unknown>)._geometry;
    delete (node as Record<string, unknown>)._material;
  }
  return JSON.stringify({
    asset: { version: '2.0', generator: 'Dockflow PCB 3D' },
    scene: 0,
    scenes: [{ nodes: nodes.map((_, i) => i) }],
    nodes,
    meshes,
    materials: materialList,
    accessors,
    bufferViews,
    buffers: [
      {
        byteLength: buffer.byteLength,
        uri: `data:application/octet-stream;base64,${btoa(binary)}`,
      },
    ],
  });
}

/**
 * VRML97 export in KiCad's convention: millimetres, y-up
 * (board x -> x, board z -> y, board y -> -z). Model/enclosure meshes
 * export as IndexedFaceSet; boxes as Box geometry.
 */
export function exportVrml(board: Board, options: View3dOptions = {}): string {
  const scene = buildBoardScene(board, options);
  const lines = ['#VRML V2.0 utf8', '# Dockflow PCB 3D export (mm, KiCad convention)'];
  const f = (v: number) => (Math.round(v * 1000) / 1000).toString();
  for (const box of scene.boxes) {
    const [r, g, b] = hexToRgb(box.colour);
    const transparency = box.opacity !== undefined ? ` transparency ${f(1 - box.opacity)}` : '';
    const appearance = `appearance Appearance { material Material { diffuseColor ${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)}${transparency} } }`;
    if (box.mesh) {
      const points = box.mesh.vertices.map((v) => `${f(v[0])} ${f(v[2])} ${f(-v[1])}`).join(' ');
      const index = box.mesh.faces.map((face) => `${face[0]} ${face[2]} ${face[1]} -1`).join(' ');
      lines.push(
        `Shape { ${appearance} geometry IndexedFaceSet { coord Coordinate { point [ ${points} ] } coordIndex [ ${index} ] } } # ${box.reference ?? box.id}`,
      );
      continue;
    }
    const a = (box.angle * Math.PI) / 180;
    lines.push(
      `Transform { translation ${f(box.center[0])} ${f(box.center[2])} ${f(-box.center[1])}` +
        ` rotation 0 1 0 ${a} children [ Shape { ${appearance}` +
        ` geometry Box { size ${f(box.size[0])} ${f(box.size[2])} ${f(box.size[1])} } } ] } # ${box.reference ?? box.id}`,
    );
  }
  return lines.join('\n');
}
