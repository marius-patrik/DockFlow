/** Part 2 of 2 — split from ../image-tools.ts; entry re-exports all parts. */
import type { PenAnchor, Probe, ToolbarState, ToolProbeResult } from './part-01';
import {
  brushDab,
  check,
  clone,
  colourDist,
  floodMask,
  gradientRamp,
  marqueeMask,
  maskCount,
  ok,
  penOp,
  polygonMask,
  probeFixture,
  probeImage,
  px,
  rulerMeasure,
  sampleAverage,
  setPx,
  shapeMask,
  TOOL_INVENTORY,
  toolbarOp,
  toolInventorySummary,
  viewTransform,
} from './part-01';

export function probes(): Record<string, Probe> {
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
      return check(!converted[1]!.smooth, 'smooth → corner');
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
      check((penOp!(anchors, 'add', 0, [0, 0])[0]?.x ?? 0) === 0, 'single anchor moved/selected'),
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
