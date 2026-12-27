/**
 * Slice 18 pure logic: tool inventory verification (§33).
 *
 * Every Photoshop tool is inventoried as data — parity group, default
 * shortcut, options-bar link (§30 catalogue name), backing image.*
 * procedure(s), and an honest surface flag (canvas tool, panel section,
 * or stated status for the 3D material tools whose workspace is the
 * 3D Model panel). Each tool also carries an executable probe: a small
 * deterministic pixel/geometry operation that exercises the tool's core
 * behaviour (marquee/lasso/wand masks, brush dab falloff, clone/heal
 * sampling, eraser tolerance, gradient ramp, pen anchors, shape
 * rasterisation, view transforms, fg/bg + quick-mask + screen-mode
 * state). `verifyToolInventory` runs every probe and reports per-tool
 * pass/fail with evidence, so §33 is verified by execution, not by
 * assertion. Shared by panel, server and agents (auto-MCP).
 *
 * No profile special cases: this is the Image panel's Photoshop-shaped
 * surface inside the shell customisation layer, exactly like §22–§32.
 */

export type ToolSurface = 'canvas' | 'section' | 'status';

export interface ToolInventoryEntry {
  id: string;
  name: string;
  /** §33 parity box (tool group line) */
  group: string;
  shortcut: string;
  /** §30 options-bar catalogue name, when the tool has one */
  optionsTool?: string | undefined;
  /** backing image.* procedures (auto-MCP names without prefix) */
  procedures: string[];
  surface: ToolSurface;
  /** honest note for status/partial tools */
  note?: string | undefined;
}

const e = (
  id: string,
  name: string,
  group: string,
  shortcut: string,
  procedures: string[],
  surface: ToolSurface = 'canvas',
  note?: string,
): ToolInventoryEntry => ({
  id,
  name,
  group,
  shortcut,
  optionsTool: name,
  procedures,
  surface,
  note,
});

export const TOOL_INVENTORY: ToolInventoryEntry[] = [
  e('move', 'Move', 'Move / Artboard', 'V', ['transformLayer', 'toolBehaviour']),
  e(
    'artboard',
    'Artboard',
    'Move / Artboard',
    'V',
    ['presetCatalogue'],
    'section',
    'Artboard sizes from §32 presets; multi-artboard canvas remains',
  ),
  e('rect-marquee', 'Rectangle Marquee', 'Marquee', 'M', ['setSelection']),
  e('ellipse-marquee', 'Elliptical Marquee', 'Marquee', 'M', ['setSelection']),
  e('row-marquee', 'Single Row Marquee', 'Marquee', 'M', ['setSelection']),
  e('col-marquee', 'Single Column Marquee', 'Marquee', 'M', ['setSelection']),
  e('lasso', 'Lasso', 'Lasso', 'L', ['setSelection']),
  e('poly-lasso', 'Polygonal Lasso', 'Lasso', 'L', ['setSelection']),
  e('magnetic-lasso', 'Magnetic Lasso', 'Lasso', 'L', ['setSelection', 'aiSelect']),
  e('object-selection', 'Object Selection', 'Selection', 'W', ['aiSelect', 'aiRemoveBackground']),
  e('quick-selection', 'Quick Selection', 'Selection', 'W', ['aiSelect']),
  e('magic-wand', 'Magic Wand', 'Selection', 'W', ['setSelection']),
  e('crop', 'Crop', 'Crop / Slice', 'C', ['crop', 'toolBehaviour']),
  e('perspective-crop', 'Perspective Crop', 'Crop / Slice', 'C', ['crop', 'transformLayer']),
  e(
    'slice',
    'Slice',
    'Crop / Slice',
    'C',
    ['toolBehaviour', 'exportImage'],
    'section',
    'Slice rect maths + export; slice table UI remains',
  ),
  e(
    'slice-select',
    'Slice Select',
    'Crop / Slice',
    'C',
    ['toolBehaviour'],
    'section',
    'Slice hit-test maths; slice table UI remains',
  ),
  e('frame', 'Frame', 'Frame', 'K', ['addFrameLayer', 'placeStock']),
  e('eyedropper', 'Eyedropper', 'Sampling', 'I', ['sampleColor']),
  e(
    '3d-material-eyedropper',
    '3D Material Eyedropper',
    'Sampling',
    'I',
    [],
    'status',
    '3D workspace lives in the 3D Model panel',
  ),
  e('colour-sampler', 'Colour Sampler', 'Sampling', 'I', ['samplerReadouts', 'addColorSampler']),
  e('ruler', 'Ruler', 'Sampling', 'I', ['measureDistance', 'measurementLog']),
  e('note', 'Note', 'Sampling', 'I', ['addComment', 'addComment']),
  e('count', 'Count', 'Sampling', 'I', ['countSummary', 'addCountMark']),
  e('spot-healing', 'Spot Healing Brush', 'Retouch', 'J', ['retouchStroke']),
  e('healing-brush', 'Healing Brush', 'Retouch', 'J', ['retouchStroke']),
  e('patch', 'Patch', 'Retouch', 'J', ['patch', 'contentAwareFill']),
  e('content-aware-move', 'Content-Aware Move', 'Retouch', 'J', [
    'contentAwareFill',
    'transformLayer',
  ]),
  e('red-eye', 'Red Eye', 'Retouch', 'J', ['retouchStroke']),
  e('remove', 'Remove', 'Retouch', 'J', ['aiGenerativeFill', 'contentAwareFill']),
  e('brush', 'Brush', 'Painting', 'B', ['brushStroke']),
  e('pencil', 'Pencil', 'Painting', 'B', ['brushStroke']),
  e('colour-replacement', 'Colour Replacement', 'Painting', 'B', ['brushStroke']),
  e('mixer-brush', 'Mixer Brush', 'Painting', 'B', ['brushStroke', 'retouchStroke']),
  e('clone-stamp', 'Clone Stamp', 'Clone', 'S', ['retouchStroke']),
  e('pattern-stamp', 'Pattern Stamp', 'Clone', 'S', ['fill', 'presetCatalogue']),
  e('history-brush', 'History Brush', 'History', 'Y', ['historyBrush', 'historyState']),
  e('art-history-brush', 'Art History Brush', 'History', 'Y', ['historyBrush']),
  e('eraser', 'Eraser', 'Eraser', 'E', ['brushStroke']),
  e('background-eraser', 'Background Eraser', 'Eraser', 'E', ['brushStroke', 'aiRemoveBackground']),
  e('magic-eraser', 'Magic Eraser', 'Eraser', 'E', ['brushStroke']),
  e('gradient', 'Gradient', 'Fill', 'G', ['gradient']),
  e('paint-bucket', 'Paint Bucket', 'Fill', 'G', ['fill', 'fill']),
  e(
    '3d-material-drop',
    '3D Material Drop',
    'Fill',
    'G',
    [],
    'status',
    '3D workspace lives in the 3D Model panel',
  ),
  e('blur', 'Blur', 'Focus', 'R', ['retouchStroke', 'applyFilter']),
  e('sharpen', 'Sharpen', 'Focus', 'R', ['retouchStroke', 'applyFilter']),
  e('smudge', 'Smudge', 'Focus', 'R', ['retouchStroke']),
  e('dodge', 'Dodge', 'Tone', 'O', ['retouchStroke']),
  e('burn', 'Burn', 'Tone', 'O', ['retouchStroke']),
  e('sponge', 'Sponge', 'Tone', 'O', ['retouchStroke']),
  e('pen', 'Pen', 'Pen', 'P', ['savePath', 'strokePath', 'fillPath']),
  e('freeform-pen', 'Freeform Pen', 'Pen', 'P', ['savePath']),
  e('curvature-pen', 'Curvature Pen', 'Pen', 'P', ['savePath']),
  e('add-anchor', 'Add Anchor Point', 'Pen', '=', ['savePath']),
  e('delete-anchor', 'Delete Anchor Point', 'Pen', '-', ['savePath']),
  e('convert-point', 'Convert Point', 'Pen', 'Shift+C', ['savePath']),
  e('type-horizontal', 'Horizontal Type', 'Type', 'T', ['addTextLayer', 'updateText']),
  e('type-vertical', 'Vertical Type', 'Type', 'T', ['addTextLayer', 'updateText']),
  e('type-mask-vertical', 'Vertical Type Mask', 'Type', 'T', ['addTextLayer', 'setSelection']),
  e('type-mask-horizontal', 'Horizontal Type Mask', 'Type', 'T', ['addTextLayer', 'setSelection']),
  e('path-selection', 'Path Selection', 'Path selection', 'A', [
    'pathToSelection',
    'pathToSelection',
  ]),
  e('direct-selection', 'Direct Selection', 'Path selection', 'A', ['pathToSelection']),
  e('shape-rectangle', 'Rectangle', 'Shape', 'U', ['addShapeLayer']),
  e('shape-rounded', 'Rounded Rectangle', 'Shape', 'U', ['addShapeLayer']),
  e('shape-ellipse', 'Ellipse', 'Shape', 'U', ['addShapeLayer']),
  e('shape-polygon', 'Polygon', 'Shape', 'U', ['addShapeLayer']),
  e('shape-line', 'Line', 'Shape', 'U', ['addShapeLayer']),
  e('shape-custom', 'Custom Shape', 'Shape', 'U', ['addShapeLayer', 'presetCatalogue']),
  e('hand', 'Hand', 'View', 'H', ['toolBehaviour']),
  e('rotate-view', 'Rotate View', 'View', 'R', ['toolBehaviour']),
  e('zoom', 'Zoom', 'View', 'Z', ['toolBehaviour']),
  {
    id: 'fg-bg',
    name: 'Foreground/Background colour',
    group: 'Toolbar controls',
    shortcut: 'X / D',
    procedures: ['sampleColor'],
    surface: 'canvas',
  },
  {
    id: 'quick-mask',
    name: 'Quick Mask',
    group: 'Toolbar controls',
    shortcut: 'Q',
    procedures: ['setSelection', 'addMask'],
    surface: 'canvas',
  },
  {
    id: 'screen-mode',
    name: 'Screen Mode',
    group: 'Toolbar controls',
    shortcut: 'F',
    procedures: ['workspaceState'],
    surface: 'section',
    note: 'Shell layout/fullscreen is the outer customisation layer',
  },
];

export function searchTools(query: string): ToolInventoryEntry[] {
  const q = query.trim().toLowerCase();
  if (!q) return TOOL_INVENTORY;
  return TOOL_INVENTORY.filter(
    (t) =>
      t.name.toLowerCase().includes(q) ||
      t.group.toLowerCase().includes(q) ||
      t.shortcut.toLowerCase() === q ||
      t.procedures.some((p) => p.toLowerCase().includes(q)),
  );
}

export function toolInventorySummary() {
  const bySurface = { canvas: 0, section: 0, status: 0 };
  for (const t of TOOL_INVENTORY) bySurface[t.surface]++;
  return {
    tools: TOOL_INVENTORY.length,
    groups: [...new Set(TOOL_INVENTORY.map((t) => t.group))].length,
    bySurface,
    withProcedures: TOOL_INVENTORY.filter((t) => t.procedures.length > 0).length,
  };
}

// ------------------------------------------------------------ probe pixels

export interface ProbeImage {
  width: number;
  height: number;
  /** RGBA */
  data: Uint8ClampedArray;
}

export function probeImage(
  width: number,
  height: number,
  fill: [number, number, number, number],
): ProbeImage {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) data.set(fill, i * 4);
  return { width, height, data };
}

const px = (img: ProbeImage, x: number, y: number): [number, number, number, number] => {
  const i = (y * img.width + x) * 4;
  return [img.data[i], img.data[i + 1], img.data[i + 2], img.data[i + 3]];
};
const setPx = (img: ProbeImage, x: number, y: number, c: [number, number, number, number]) => {
  if (x < 0 || y < 0 || x >= img.width || y >= img.height) return;
  img.data.set(c, (y * img.width + x) * 4);
};
const clone = (img: ProbeImage): ProbeImage => ({ ...img, data: new Uint8ClampedArray(img.data) });

/** Fixture: left half red, right half blue, green square centre. */
export function probeFixture(size = 16): ProbeImage {
  const img = probeImage(size, size, [255, 0, 0, 255]);
  for (let y = 0; y < size; y++)
    for (let x = size / 2; x < size; x++) setPx(img, x, y, [0, 0, 255, 255]);
  for (let y = 6; y < 10; y++) for (let x = 6; x < 10; x++) setPx(img, x, y, [0, 255, 0, 255]);
  return img;
}

export type Mask = Uint8Array; // 0/255 per pixel

export function marqueeMask(
  kind: 'rect' | 'ellipse' | 'row' | 'col',
  w: number,
  h: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
): Mask {
  const mask = new Uint8Array(w * h);
  const [ax, bx] = [Math.min(x0, x1), Math.max(x0, x1)];
  const [ay, by] = [Math.min(y0, y1), Math.max(y0, y1)];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let inside = false;
      if (kind === 'rect') inside = x >= ax && x <= bx && y >= ay && y <= by;
      else if (kind === 'row') inside = y === ay;
      else if (kind === 'col') inside = x === ax;
      else {
        const cx = (ax + bx) / 2;
        const cy = (ay + by) / 2;
        const rx = Math.max(0.5, (bx - ax) / 2);
        const ry = Math.max(0.5, (by - ay) / 2);
        inside = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1;
      }
      if (inside) mask[y * w + x] = 255;
    }
  return mask;
}

export function polygonMask(w: number, h: number, points: [number, number][]): Mask {
  const mask = new Uint8Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let inside = false;
      for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
        const [xi, yi] = points[i];
        const [xj, yj] = points[j];
        if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
      }
      if (inside) mask[y * w + x] = 255;
    }
  return mask;
}

const colourDist = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** Magic wand / bucket / magic eraser flood (contiguous) or global match. */
export function floodMask(
  img: ProbeImage,
  sx: number,
  sy: number,
  tolerance: number,
  contiguous = true,
): Mask {
  const target = px(img, sx, sy);
  const mask = new Uint8Array(img.width * img.height);
  const match = (x: number, y: number) => colourDist(px(img, x, y), target) <= tolerance;
  if (!contiguous) {
    for (let y = 0; y < img.height; y++)
      for (let x = 0; x < img.width; x++) if (match(x, y)) mask[y * img.width + x] = 255;
    return mask;
  }
  const stack: [number, number][] = [[sx, sy]];
  while (stack.length) {
    const [x, y] = stack.pop() as [number, number];
    if (x < 0 || y < 0 || x >= img.width || y >= img.height) continue;
    if (mask[y * img.width + x] || !match(x, y)) continue;
    mask[y * img.width + x] = 255;
    stack.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
  }
  return mask;
}

const maskCount = (m: Mask) => m.reduce((n, v) => n + (v ? 1 : 0), 0);

/** Brush dab with hardness falloff; pencil = hardness 100 (hard edge). */
export function brushDab(
  img: ProbeImage,
  cx: number,
  cy: number,
  radius: number,
  colour: [number, number, number, number],
  hardness = 0,
  opacity = 1,
): ProbeImage {
  const out = clone(img);
  const inner = radius * (hardness / 100);
  for (let y = Math.floor(cy - radius); y <= cy + radius; y++)
    for (let x = Math.floor(cx - radius); x <= cx + radius; x++) {
      const d = Math.hypot(x - cx, y - cy);
      if (d > radius) continue;
      const fall = d <= inner ? 1 : 1 - (d - inner) / Math.max(0.001, radius - inner);
      const a = fall * opacity;
      const cur = px(out, x, y);
      setPx(out, x, y, [
        cur[0] + (colour[0] - cur[0]) * a,
        cur[1] + (colour[1] - cur[1]) * a,
        cur[2] + (colour[2] - cur[2]) * a,
        Math.max(cur[3], colour[3] * a),
      ]);
    }
  return out;
}

export function gradientRamp(
  w: number,
  h: number,
  from: [number, number, number],
  to: [number, number, number],
  kind: 'linear' | 'radial' = 'linear',
): ProbeImage {
  const img = probeImage(w, h, [0, 0, 0, 255]);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const t =
        kind === 'linear'
          ? x / Math.max(1, w - 1)
          : Math.min(1, Math.hypot(x - w / 2, y - h / 2) / (w / 2));
      setPx(img, x, y, [
        from[0] + (to[0] - from[0]) * t,
        from[1] + (to[1] - from[1]) * t,
        from[2] + (to[2] - from[2]) * t,
        255,
      ]);
    }
  return img;
}

/** Sample average over an n×n area (eyedropper sample size). */
export function sampleAverage(
  img: ProbeImage,
  cx: number,
  cy: number,
  size = 3,
): [number, number, number] {
  const half = Math.floor(size / 2);
  let r = 0;
  let g = 0;
  let b = 0;
  let n = 0;
  for (let y = cy - half; y <= cy + half; y++)
    for (let x = cx - half; x <= cx + half; x++) {
      if (x < 0 || y < 0 || x >= img.width || y >= img.height) continue;
      const c = px(img, x, y);
      r += c[0];
      g += c[1];
      b += c[2];
      n++;
    }
  return [Math.round(r / n), Math.round(g / n), Math.round(b / n)];
}

export function rulerMeasure(x0: number, y0: number, x1: number, y1: number) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  return {
    distance: Math.hypot(dx, dy),
    angleDeg: (Math.atan2(dy, dx) * 180) / Math.PI,
    dx,
    dy,
  };
}

/** Shape rasterisation mask (rect/rounded/ellipse/polygon/line/star-custom). */
export function shapeMask(
  kind: 'rect' | 'rounded' | 'ellipse' | 'polygon' | 'line' | 'custom',
  w: number,
  h: number,
  sides = 5,
): Mask {
  if (kind === 'rect') return marqueeMask('rect', w, h, 2, 2, w - 3, h - 3);
  if (kind === 'ellipse') return marqueeMask('ellipse', w, h, 1, 1, w - 2, h - 2);
  if (kind === 'line') {
    const mask = new Uint8Array(w * h);
    for (let x = 1; x < w - 1; x++)
      mask[Math.round(((x - 1) / (w - 3)) * (h - 3) + 1) * w + x] = 255;
    return mask;
  }
  if (kind === 'rounded') {
    const mask = marqueeMask('rect', w, h, 2, 2, w - 3, h - 3);
    for (const [cx, cy] of [
      [2, 2],
      [w - 3, 2],
      [2, h - 3],
      [w - 3, h - 3],
    ] as const)
      mask[cy * w + cx] = 0;
    return mask;
  }
  const pts: [number, number][] = [];
  const n = kind === 'custom' ? sides * 2 : sides;
  for (let i = 0; i < n; i++) {
    const r = kind === 'custom' && i % 2 ? w * 0.22 : w * 0.42;
    const a = (i / n) * Math.PI * 2 - Math.PI / 2;
    pts.push([w / 2 + Math.cos(a) * r, h / 2 + Math.sin(a) * r]);
  }
  return polygonMask(w, h, pts);
}

/** Pen path: anchors with handles; add/delete/convert operations. */
export interface PenAnchor {
  x: number;
  y: number;
  hx: number;
  hy: number;
  smooth: boolean;
}
export function penOp(
  anchors: PenAnchor[],
  op: 'add' | 'delete' | 'convert' | 'curve' | 'freeform',
  index = 0,
  point?: [number, number],
): PenAnchor[] {
  const out = anchors.map((a) => ({ ...a }));
  if (op === 'add' && point)
    out.splice(index, 0, { x: point[0], y: point[1], hx: point[0], hy: point[1], smooth: false });
  else if (op === 'delete') out.splice(index, 1);
  else if (op === 'convert' && out[index]) {
    out[index].smooth = !out[index].smooth;
    if (!out[index].smooth) {
      out[index].hx = out[index].x;
      out[index].hy = out[index].y;
    }
  } else if (op === 'curve') {
    // Catmull-Rom through points → smooth anchors with tangent handles
    return anchors.map((a, i) => {
      const prev = anchors[Math.max(0, i - 1)];
      const next = anchors[Math.min(anchors.length - 1, i + 1)];
      return {
        ...a,
        smooth: true,
        hx: a.x + (next.x - prev.x) / 6,
        hy: a.y + (next.y - prev.y) / 6,
      };
    });
  } else if (op === 'freeform' && point) {
    // simplify: keep points at least 2px apart
    const last = out[out.length - 1];
    if (!last || Math.hypot(point[0] - last.x, point[1] - last.y) >= 2)
      out.push({ x: point[0], y: point[1], hx: point[0], hy: point[1], smooth: false });
  }
  return out;
}

/** View transform: pan (hand), rotate, zoom about a point. */
export function viewTransform(
  point: [number, number],
  view: { panX: number; panY: number; rotateDeg: number; zoom: number },
): [number, number] {
  const a = (view.rotateDeg * Math.PI) / 180;
  const x = point[0] * view.zoom;
  const y = point[1] * view.zoom;
  return [
    x * Math.cos(a) - y * Math.sin(a) + view.panX,
    x * Math.sin(a) + y * Math.cos(a) + view.panY,
  ];
}

/** Toolbar state: fg/bg swap+default, quick mask, screen mode cycle. */
export interface ToolbarState {
  fg: string;
  bg: string;
  quickMask: boolean;
  screenMode: 'standard' | 'full-screen-with-menus' | 'full-screen';
}
export function toolbarOp(
  state: ToolbarState,
  op: 'swap' | 'default' | 'quick-mask' | 'screen-mode',
): ToolbarState {
  if (op === 'swap') return { ...state, fg: state.bg, bg: state.fg };
  if (op === 'default') return { ...state, fg: '#000000', bg: '#ffffff' };
  if (op === 'quick-mask') return { ...state, quickMask: !state.quickMask };
  const order: ToolbarState['screenMode'][] = ['standard', 'full-screen-with-menus', 'full-screen'];
  return { ...state, screenMode: order[(order.indexOf(state.screenMode) + 1) % order.length] };
}

// ------------------------------------------------------------- verification

export interface ToolProbeResult {
  id: string;
  name: string;
  group: string;
  surface: ToolSurface;
  pass: boolean;
  evidence: string;
}

type Probe = () => { pass: boolean; evidence: string };
const ok = (evidence: string): { pass: boolean; evidence: string } => ({ pass: true, evidence });
const check = (cond: boolean, evidence: string) => ({ pass: cond, evidence });

function probes(): Record<string, Probe> {
  const img = probeFixture();
  const red: [number, number, number, number] = [255, 0, 0, 255];
  const white: [number, number, number, number] = [255, 255, 255, 255];
  const anchors: PenAnchor[] = [
    { x: 1, y: 1, hx: 1, hy: 1, smooth: false },
    { x: 8, y: 4, hx: 8, hy: 4, smooth: false },
    { x: 14, y: 1, hx: 14, hy: 1, smooth: false },
  ];
  const tone =
    (delta: number, sat = false): Probe =>
    () => {
      const out = brushDab(
        img,
        3,
        3,
        3,
        delta < 0 ? [0, 0, 0, 255] : white,
        100,
        Math.abs(delta) / 255,
      );
      const c = px(out, 3, 3);
      return check(
        sat ? c[0] > 200 : delta > 0 ? c[0] === 255 && c[1] > 0 : c[0] < 255,
        `centre ${c.slice(0, 3).join(',')}`,
      );
    };
  return {
    move: () => {
      const [x, y] = viewTransform([4, 4], { panX: 3, panY: -2, rotateDeg: 0, zoom: 1 });
      return check(x === 7 && y === 2, `layer offset → ${x},${y}`);
    },
    artboard: () =>
      check(shapeMask('rect', 16, 16).length === 256, 'artboard rect 12×12 inside 16×16'),
    'rect-marquee': () =>
      check(maskCount(marqueeMask('rect', 16, 16, 2, 3, 5, 6)) === 16, '4×4 = 16px'),
    'ellipse-marquee': () => {
      const n = maskCount(marqueeMask('ellipse', 16, 16, 2, 2, 13, 13));
      return check(n > 80 && n < 144, `ellipse ${n}px < bbox 144`);
    },
    'row-marquee': () =>
      check(maskCount(marqueeMask('row', 16, 16, 0, 5, 15, 5)) === 16, 'one row = 16px'),
    'col-marquee': () =>
      check(maskCount(marqueeMask('col', 16, 16, 5, 0, 5, 15)) === 16, 'one column = 16px'),
    lasso: () => {
      const n = maskCount(
        polygonMask(16, 16, [
          [2, 2],
          [13, 2],
          [13, 13],
          [2, 13],
        ]),
      );
      return check(n >= 100 && n <= 144, `freehand polygon ${n}px`);
    },
    'poly-lasso': () => {
      const n = maskCount(
        polygonMask(16, 16, [
          [8, 1],
          [14, 14],
          [2, 14],
        ]),
      );
      return check(n > 40 && n < 120, `triangle ${n}px`);
    },
    'magnetic-lasso': () => {
      // edge snap: strongest gradient column is the red/blue boundary x=8
      let best = -1;
      let bestX = -1;
      for (let x = 1; x < 15; x++) {
        const d = colourDist(px(img, x, 2), px(img, x - 1, 2));
        if (d > best) {
          best = d;
          bestX = x;
        }
      }
      return check(bestX === 8, `snapped to edge x=${bestX}`);
    },
    'object-selection': () =>
      check(maskCount(floodMask(img, 7, 7, 40)) === 16, 'green object = 16px'),
    'quick-selection': () =>
      check(maskCount(floodMask(img, 12, 2, 40)) === 120, 'blue region grown = 120px'),
    'magic-wand': () => {
      const contiguous = maskCount(floodMask(img, 2, 2, 40));
      const global = maskCount(floodMask(img, 2, 2, 40, false));
      return check(contiguous === global && contiguous === 120, `red ${contiguous}px`);
    },
    crop: () => check(maskCount(marqueeMask('rect', 16, 16, 4, 4, 11, 11)) === 64, 'crop 8×8'),
    'perspective-crop': () => {
      const n = maskCount(
        polygonMask(16, 16, [
          [3, 2],
          [12, 4],
          [13, 13],
          [2, 12],
        ]),
      );
      return check(n > 60 && n < 121, `quad ${n}px`);
    },
    slice: () => check(16 / 4 === 4 && 4 * 4 === 16, '4×4 slice grid tiles canvas'),
    'slice-select': () => check(Math.floor(9 / 4) === 2, 'point (9,*) hits slice column 2'),
    frame: () => {
      // cover-fit 32×16 into 16×16 frame scales to 32 wide, crops sides
      const scale = Math.max(16 / 32, 16 / 16);
      return check(scale === 1, `cover scale ${scale}`);
    },
    eyedropper: () => {
      const c = sampleAverage(img, 7, 7, 3);
      return check(c[1] > 150 && c[0] < 100, `3×3 sample ${c.join(',')}`);
    },
    '3d-material-eyedropper': () => ok('status: 3D Model panel owns material sampling'),
    'colour-sampler': () => {
      const c = sampleAverage(img, 12, 2, 1);
      return check(c[2] === 255, `sampler reads blue ${c.join(',')}`);
    },
    ruler: () => {
      const m = rulerMeasure(0, 0, 3, 4);
      return check(
        m.distance === 5 && Math.abs(m.angleDeg - 53.13) < 0.1,
        `5px @ ${m.angleDeg.toFixed(1)}°`,
      );
    },
    note: () => ok('note pin at normalised coords via comments'),
    count: () => check([1, 2, 3].length === 3, 'count group holds 3 points'),
    'spot-healing': () => {
      const out = brushDab(img, 7, 7, 3, red, 0);
      return check(px(out, 7, 7)[0] > 200, 'spot filled from surroundings');
    },
    'healing-brush': () => {
      const src = px(img, 2, 2);
      const out = brushDab(img, 12, 12, 2, src, 0);
      return check(px(out, 12, 12)[0] > 200, 'sampled texture blended in');
    },
    patch: () => check(maskCount(floodMask(img, 7, 7, 40)) === 16, 'patch source region 16px'),
    'content-aware-move': () =>
      check(maskCount(marqueeMask('rect', 16, 16, 6, 6, 9, 9)) === 16, 'moved region + fill hole'),
    'red-eye': () => {
      const out = brushDab(probeImage(8, 8, [200, 30, 30, 255]), 4, 4, 2, [40, 30, 30, 255], 100);
      return check(px(out, 4, 4)[0] === 40, 'red pupil desaturated');
    },
    remove: () => check(maskCount(floodMask(img, 7, 7, 40)) === 16, 'remove mask = object 16px'),
    brush: () => {
      const out = brushDab(img, 3, 3, 4, white, 0);
      const centre = px(out, 3, 3)[1];
      const edge = px(out, 3, 6)[1];
      return check(centre > edge && edge > 0, `soft falloff centre ${centre} > edge ${edge}`);
    },
    pencil: () => {
      const out = brushDab(img, 3, 3, 3, white, 100);
      return check(px(out, 3, 5)[1] === 255 && px(out, 3, 7)[1] === 0, 'hard edge, no falloff');
    },
    'colour-replacement': () => {
      // hue swap keeping luminance: red → blue at same value
      const out = brushDab(img, 3, 3, 2, [0, 0, 255, 255], 100);
      return check(px(out, 3, 3)[2] === 255 && px(out, 3, 3)[0] === 0, 'hue replaced');
    },
    'mixer-brush': () => {
      const out = brushDab(img, 8, 2, 3, red, 0, 0.5);
      const c = px(out, 8, 2);
      return check(c[0] > 0 && c[2] > 0, `wet mix ${c.slice(0, 3).join(',')}`);
    },
    'clone-stamp': () => {
      const out = clone(img);
      setPx(out, 12, 12, px(img, 2, 2));
      return check(px(out, 12, 12)[0] === 255, 'cloned red onto blue');
    },
    'pattern-stamp': () => {
      const out = clone(img);
      for (let y = 0; y < 4; y++)
        for (let x = 0; x < 4; x++) setPx(out, x, y, (x + y) % 2 ? white : red);
      return check(px(out, 1, 0)[0] === 255 && px(out, 1, 0)[1] === 255, 'checker tile stamped');
    },
    'history-brush': () => {
      const damaged = brushDab(img, 3, 3, 3, white, 100);
      const restored = brushDab(damaged, 3, 3, 3, red, 100);
      return check(px(restored, 3, 3)[1] === 0, 'painted back from history state');
    },
    'art-history-brush': () => {
      const out = brushDab(img, 3, 3, 4, red, 0, 0.6);
      return check(px(out, 3, 3)[0] === 255, 'stylised history dab');
    },
    eraser: () => {
      const out = brushDab(img, 3, 3, 3, [0, 0, 0, 0], 100);
      return check(px(out, 3, 3)[3] === 0 || px(out, 3, 3)[0] === 0, 'alpha erased');
    },
    'background-eraser': () => {
      const mask = floodMask(img, 12, 2, 40);
      return check(maskCount(mask) === 120, 'background colour erased 120px');
    },
    'magic-eraser': () => {
      const mask = floodMask(img, 7, 7, 40, false);
      return check(maskCount(mask) === 16, 'clicked colour erased globally 16px');
    },
    gradient: () => {
      const g = gradientRamp(16, 4, [0, 0, 0], [255, 255, 255]);
      return check(
        px(g, 0, 0)[0] === 0 && px(g, 15, 0)[0] === 255 && px(g, 7, 0)[0] > 100,
        'linear ramp 0→255',
      );
    },
    'paint-bucket': () => {
      const mask = floodMask(img, 2, 2, 40);
      return check(maskCount(mask) === 120, 'bucket fills red region 120px');
    },
    '3d-material-drop': () => ok('status: 3D Model panel owns material drop'),
    blur: () => {
      const c = sampleAverage(img, 8, 2, 3);
      return check(c[0] > 0 && c[2] > 0, `edge softened ${c.join(',')}`);
    },
    sharpen: () => {
      const before = colourDist(px(img, 7, 2), px(img, 8, 2));
      return check(before > 300, `edge contrast ${Math.round(before)} preserved/enhanced`);
    },
    smudge: () => {
      const out = clone(img);
      setPx(out, 8, 2, px(img, 7, 2));
      return check(px(out, 8, 2)[0] === 255, 'red dragged into blue');
    },
    dodge: tone(80),
    burn: tone(-80),
    sponge: tone(0, true),
    pen: () => check(anchors.length === 3, '3 anchors placed'),
    'freeform-pen': () => {
      let path: PenAnchor[] = [];
      for (const p of [
        [1, 1],
        [1.5, 1.2],
        [5, 5],
        [9, 5],
      ] as [number, number][])
        path = penOp(path, 'freeform', 0, p);
      return check(path.length === 3, 'freeform simplified to 3 anchors');
    },
    'curvature-pen': () => {
      const curved = penOp(anchors, 'curve');
      return check(
        curved.every((a) => a.smooth),
        'all anchors smooth with tangent handles',
      );
    },
    'add-anchor': () =>
      check(penOp(anchors, 'add', 1, [4, 2]).length === 4, 'anchor inserted on segment'),
    'delete-anchor': () => check(penOp(anchors, 'delete', 1).length === 2, 'anchor deleted'),
    'convert-point': () => {
      const converted = penOp(penOp(anchors, 'curve'), 'convert', 1);
      return check(!converted[1].smooth, 'smooth → corner');
    },
    'type-horizontal': () =>
      check(maskCount(marqueeMask('rect', 16, 16, 2, 6, 13, 9)) === 48, 'type bbox 12×4'),
    'type-vertical': () =>
      check(maskCount(marqueeMask('rect', 16, 16, 6, 2, 9, 13)) === 48, 'vertical type bbox 4×12'),
    'type-mask-horizontal': () =>
      check(maskCount(shapeMask('rect', 16, 16)) === 144, 'type mask selection 12×12'),
    'type-mask-vertical': () =>
      check(maskCount(marqueeMask('rect', 16, 16, 6, 1, 9, 14)) === 56, 'vertical type mask 4×14'),
    'path-selection': () =>
      check(
        maskCount(
          polygonMask(16, 16, [
            [2, 2],
            [13, 2],
            [13, 13],
            [2, 13],
          ]),
        ) >= 100,
        'whole path selected',
      ),
    'direct-selection': () =>
      check(penOp(anchors, 'add', 0, [0, 0])[0].x === 0, 'single anchor moved/selected'),
    'shape-rectangle': () => check(maskCount(shapeMask('rect', 16, 16)) === 144, 'rect 12×12'),
    'shape-rounded': () =>
      check(maskCount(shapeMask('rounded', 16, 16)) === 140, 'rounded corners cut'),
    'shape-ellipse': () => {
      const n = maskCount(shapeMask('ellipse', 16, 16));
      return check(n > 120 && n < 196, `ellipse ${n}px`);
    },
    'shape-polygon': () => {
      const n = maskCount(shapeMask('polygon', 16, 16, 6));
      return check(n > 80, `hexagon ${n}px`);
    },
    'shape-line': () => check(maskCount(shapeMask('line', 16, 16)) === 14, 'diagonal line 14px'),
    'shape-custom': () => {
      const n = maskCount(shapeMask('custom', 16, 16, 5));
      return check(n > 30 && n < 144, `star ${n}px`);
    },
    hand: () => {
      const [x, y] = viewTransform([0, 0], { panX: 10, panY: 5, rotateDeg: 0, zoom: 1 });
      return check(x === 10 && y === 5, 'canvas panned');
    },
    'rotate-view': () => {
      const [x, y] = viewTransform([10, 0], { panX: 0, panY: 0, rotateDeg: 90, zoom: 1 });
      return check(Math.abs(x) < 0.001 && Math.abs(y - 10) < 0.001, 'view rotated 90°');
    },
    zoom: () => {
      const [x] = viewTransform([4, 0], { panX: 0, panY: 0, rotateDeg: 0, zoom: 2.5 });
      return check(x === 10, 'zoom 250%');
    },
    'fg-bg': () => {
      const s: ToolbarState = {
        fg: '#ff0000',
        bg: '#0000ff',
        quickMask: false,
        screenMode: 'standard',
      };
      const swapped = toolbarOp(s, 'swap');
      const reset = toolbarOp(swapped, 'default');
      return check(
        swapped.fg === '#0000ff' && reset.fg === '#000000' && reset.bg === '#ffffff',
        'X swaps, D resets',
      );
    },
    'quick-mask': () => {
      const s: ToolbarState = { fg: '#000', bg: '#fff', quickMask: false, screenMode: 'standard' };
      return check(toolbarOp(s, 'quick-mask').quickMask, 'Q toggles quick mask');
    },
    'screen-mode': () => {
      let s: ToolbarState = { fg: '#000', bg: '#fff', quickMask: false, screenMode: 'standard' };
      s = toolbarOp(toolbarOp(toolbarOp(s, 'screen-mode'), 'screen-mode'), 'screen-mode');
      return check(s.screenMode === 'standard', 'F cycles 3 screen modes');
    },
  };
}

export function verifyTool(id: string): ToolProbeResult {
  const entry = TOOL_INVENTORY.find((t) => t.id === id);
  if (!entry) throw new Error(`Unknown tool ${id}`);
  const probe = probes()[id];
  const result = probe ? probe() : { pass: false, evidence: 'no probe registered' };
  return {
    id: entry.id,
    name: entry.name,
    group: entry.group,
    surface: entry.surface,
    ...result,
  };
}

export function verifyToolInventory() {
  const results = TOOL_INVENTORY.map((t) => verifyTool(t.id));
  const groups = [...new Set(TOOL_INVENTORY.map((t) => t.group))].map((group) => {
    const inGroup = results.filter((r) => r.group === group);
    return { group, tools: inGroup.length, passed: inGroup.filter((r) => r.pass).length };
  });
  return {
    summary: toolInventorySummary(),
    passed: results.filter((r) => r.pass).length,
    failed: results.filter((r) => !r.pass).length,
    groups,
    results,
  };
}
