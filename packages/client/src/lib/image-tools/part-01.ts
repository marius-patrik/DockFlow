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

export const e = (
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

export const px = (img: ProbeImage, x: number, y: number): [number, number, number, number] => {
  const i = (y * img.width + x) * 4;
  return [img.data[i] ?? 0, img.data[i + 1] ?? 0, img.data[i + 2] ?? 0, img.data[i + 3] ?? 0];
};
export const setPx = (
  img: ProbeImage,
  x: number,
  y: number,
  c: [number, number, number, number],
) => {
  if (x < 0 || y < 0 || x >= img.width || y >= img.height) return;
  img.data.set(c, (y * img.width + x) * 4);
};
export const clone = (img: ProbeImage): ProbeImage => ({
  ...img,
  data: new Uint8ClampedArray(img.data),
});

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
        const [xi, yi] = points[i] ?? [0, 0];
        const [xj, yj] = points[j] ?? [0, 0];
        if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
      }
      if (inside) mask[y * w + x] = 255;
    }
  return mask;
}

export const colourDist = (a: number[], b: number[]) =>
  Math.hypot((a[0] ?? 0) - (b[0] ?? 0), (a[1] ?? 0) - (b[1] ?? 0), (a[2] ?? 0) - (b[2] ?? 0));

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

export const maskCount = (m: Mask) => m.reduce((n, v) => n + (v ? 1 : 0), 0);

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
      const prev = anchors[Math.max(0, i - 1)]!;
      const next = anchors[Math.min(anchors.length - 1, i + 1)]!;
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
  return {
    ...state,
    screenMode: order[(order.indexOf(state.screenMode) + 1) % order.length] ?? 'full-screen',
  };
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

export type Probe = () => { pass: boolean; evidence: string };
export const ok = (evidence: string): { pass: boolean; evidence: string } => ({
  pass: true,
  evidence,
});
export const check = (cond: boolean, evidence: string) => ({ pass: cond, evidence });
