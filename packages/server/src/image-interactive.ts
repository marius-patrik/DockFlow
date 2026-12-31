/**
 * Image slice 27 (§42): server interactive-surfaces engine — mixer
 * stroke + sampling mask simulated over real composite pixels,
 * announcement samples, deterministic verification probes. Pure
 * rules live in plugins/image/functions/image-interactive.ts.
 */

import type { Rgb } from '@dockflow/plugin-image/functions/image-detail';
import {
  adaptationMatrix,
  announce,
  axisKeyframes,
  brushHudDrag,
  clampAxisValues,
  cleanBrush,
  exportJobProgress,
  filterComments,
  focusOrderPlan,
  followReducer,
  INTERACTIVE_CASES,
  interpolateInstance,
  KEYBOARD_TASK_SCRIPT,
  loadBrush,
  type MixerParams,
  mixerStrokeSimulate,
  planAutosave,
  presenceSnapshot,
  progressiveTileOrder,
  REGISTERED_AXES,
  recoveryPlan,
  resolveColourGlyph,
  samplingMaskGrid,
  samplingWeightAt,
  validateKeyboardScript,
  variationSettings,
  versionRestorePlan,
} from '@dockflow/plugin-image/functions/image-interactive';
import sharp from 'sharp';
import { compositeRaw, type ImageDocument } from './image-core';

const pngOf = async (data: Buffer, width: number, height: number) =>
  (
    await sharp(data, { raw: { width, height, channels: 4 } })
      .png()
      .toBuffer()
  ).toString('base64');

/** Composite downscaled to at most 160px wide for simulation. */
async function smallComposite(doc: ImageDocument) {
  const raw = await compositeRaw(doc);
  const width = Math.min(160, raw.width);
  const { data, info } = await sharp(raw.data, {
    raw: { width: raw.width, height: raw.height, channels: 4 },
  })
    .resize(width)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}

const pixelAt = (data: Buffer, width: number, x: number, y: number): Rgb => {
  const i = (y * width + x) * 4;
  return { r: data[i]!, g: data[i + 1]!, b: data[i + 2]! };
};

/**
 * Simulate a horizontal mixer-brush stroke across the middle of the
 * composite: reservoir starts loaded with the left-edge colour,
 * deposited paint is written back into a preview.
 */
export async function mixerStroke(doc: ImageDocument, params: MixerParams & { load?: number }) {
  const small = await smallComposite(doc);
  const y = Math.floor(small.height / 2);
  const canvas: Rgb[] = [];
  for (let x = 0; x < small.width; x++) canvas.push(pixelAt(small.data, small.width, x, y));
  const start = loadBrush(canvas[0] ?? { r: 0, g: 0, b: 0 }, params.load ?? 0.8);
  const { deposited, reservoir } = mixerStrokeSimulate(start, canvas, params);
  const out = Buffer.from(small.data);
  const band = Math.max(1, Math.floor(small.height / 8));
  for (let x = 0; x < small.width; x++) {
    for (let dy = -band; dy <= band; dy++) {
      const row = y + dy;
      if (row < 0 || row >= small.height) continue;
      const i = (row * small.width + x) * 4;
      out.set([deposited[x]!.r, deposited[x]!.g, deposited[x]!.b, 255], i);
    }
  }
  return {
    params,
    reservoirBefore: start,
    reservoirAfter: reservoir,
    pngBase64: await pngOf(out, small.width, small.height),
  };
}

export async function interactiveReport(doc: ImageDocument) {
  const small = await smallComposite(doc);
  const strokes = [
    {
      x: small.width / 2,
      y: small.height / 2,
      radius: Math.max(4, small.width / 3),
      mode: 'include' as const,
    },
    { x: 0, y: 0, radius: Math.max(3, small.width / 6), mode: 'exclude' as const },
  ];
  const weights = samplingMaskGrid(strokes, small.width, small.height);
  const mask = Buffer.alloc(small.width * small.height * 4);
  weights.forEach((weight, i) => {
    const v = Math.round(weight * 255);
    mask.set([v, v, v, 255], i * 4);
  });
  const mixer = await mixerStroke(doc, { wet: 0.5, mix: 0.5, flow: 0.8 });
  return {
    width: small.width,
    height: small.height,
    sampling: {
      centreWeight: samplingWeightAt(strokes, small.width / 2, small.height / 2),
      cornerWeight: samplingWeightAt(strokes, 0, 0),
      maskPngBase64: await pngOf(mask, small.width, small.height),
    },
    mixer: {
      reservoirBefore: mixer.reservoirBefore,
      reservoirAfter: mixer.reservoirAfter,
      pngBase64: mixer.pngBase64,
    },
    // Solo document: no peers until the collaboration transport joins.
    presence: presenceSnapshot([], Date.now()),
    announcements: (['en', 'cs', 'sk'] as const).map((locale) => ({
      locale,
      tool: announce('tool', { name: 'Brush' }, locale),
      layer: announce(
        'layer',
        { name: doc.layers[0]?.name ?? 'Background', index: 1, total: doc.layers.length },
        locale,
      ),
      slider: announce('slider', { name: 'Opacity', value: 50 }, locale),
    })),
    keyboard: validateKeyboardScript(KEYBOARD_TASK_SCRIPT),
  };
}

interface Probe {
  id: string;
  title: string;
  pass: boolean;
  evidence: string;
}

export function verifyInteractive(): { passed: number; total: number; results: Probe[] } {
  const results: Probe[] = [];
  const add = (id: string, pass: boolean, evidence: string) =>
    results.push({ id, title: id, pass, evidence });

  const clamped = clampAxisValues(REGISTERED_AXES, { wght: 2000, bogus: 1 });
  const mid = interpolateInstance(REGISTERED_AXES, { wght: 100 }, { wght: 900 }, 0.5);
  const frames = axisKeyframes(REGISTERED_AXES, { wght: 100 }, { wght: 900 }, 5);
  add(
    'variable-font-axes',
    clamped.wght === 900 &&
      !('bogus' in clamped) &&
      mid.wght === 500 &&
      frames.length === 5 &&
      frames[0]!.wght === 100 &&
      frames[4]!.wght === 900 &&
      variationSettings({ wght: 700, wdth: 100 }) === '"wdth" 100, "wght" 700',
    `clamp wght→${clamped.wght}, instance midpoint ${mid.wght}, ${frames.length} eased keyframes`,
  );

  const glyph = resolveColourGlyph(
    [
      { glyphId: 1, paletteIndex: 0 },
      { glyphId: 2, paletteIndex: 0xffff },
      { glyphId: 3, paletteIndex: 99 },
    ],
    [{ r: 255, g: 0, b: 0 }],
    { r: 0, g: 0, b: 255 },
  );
  add(
    'colour-font-glyphs',
    glyph[0]!.colour.r === 255 && glyph[1]!.usesForeground && glyph[2]!.usesForeground,
    'palette colour + foreground fallback for 0xFFFF and out-of-range',
  );

  const stroke = mixerStrokeSimulate(
    loadBrush({ r: 255, g: 0, b: 0 }, 1),
    Array.from({ length: 20 }, () => ({ r: 0, g: 0, b: 255 })),
    { wet: 0.8, mix: 0.5, flow: 1 },
  );
  add(
    'mixer-brush',
    stroke.deposited[0]!.r > 0 && stroke.reservoir.colour.b > 0 && cleanBrush().load === 0,
    `reservoir picked up canvas blue (b=${stroke.reservoir.colour.b}), load ${stroke.reservoir.load.toFixed(2)}`,
  );

  const strokes = [
    { x: 50, y: 50, radius: 30, mode: 'include' as const },
    { x: 50, y: 50, radius: 10, mode: 'exclude' as const },
  ];
  const matrix = adaptationMatrix({ rotationDeg: 90, scale: 2, mirror: false });
  add(
    'content-aware-sampling',
    samplingWeightAt(strokes, 50, 50) === 0 &&
      samplingWeightAt(strokes, 70, 50) > 0 &&
      samplingWeightAt(strokes, 0, 0) === 0 &&
      Math.abs(matrix[0]) < 1e-9 &&
      Math.abs(matrix[1] - 2) < 1e-9,
    'exclude hole at centre, include ring samples, 90°×2 adaptation matrix',
  );

  const hud = brushHudDrag({ size: 50, hardness: 0.5 }, { x: 30, y: -40 });
  add(
    'brush-hud-live',
    hud.size === 80 && Math.abs(hud.hardness - 0.7) < 1e-9,
    `drag → size ${hud.size}, hardness ${hud.hardness.toFixed(2)}`,
  );

  const now = 1_000_000;
  const presence = presenceSnapshot(
    [
      {
        id: 'a',
        name: 'Alex',
        colour: '#f00',
        selection: { x: 0, y: 0, width: 10, height: 10 },
        lockLayerId: 'layer-1',
        lockExpiresAt: now + 1000,
      },
      { id: 'b', name: 'Bob', colour: '#00f', lockLayerId: 'layer-2', lockExpiresAt: now - 1 },
    ],
    now,
  );
  const followed = followReducer(followReducer({ mode: 'off' }, { kind: 'follow', peerId: 'a' }), {
    kind: 'local-edit',
  });
  add(
    'co-edit-presence',
    presence.locks['layer-1'] === 'Alex' &&
      !presence.locks['layer-2'] &&
      presence.selections.length === 1 &&
      followed.mode === 'detached',
    'unexpired lock held, expired lock dropped, follow detaches on local edit',
  );

  const comments = filterComments(
    [
      { id: '1', author: 'me', resolved: false, mentions: [] },
      { id: '2', author: 'ann', resolved: true, mentions: ['me'] },
      { id: '3', author: 'ann', resolved: false, mentions: ['me'] },
    ],
    'mentions',
    'me',
  );
  add(
    'comment-filters',
    comments.visible.length === 2 && comments.counts.unresolved === 2 && comments.counts.mine === 1,
    `mentions ${comments.visible.length}, unresolved ${comments.counts.unresolved}`,
  );

  const restore = versionRestorePlan(['v1', 'v2', 'v3'], 'v1');
  add(
    'version-restore-compare',
    restore.ok && restore.newVersionIndex === 3 && restore.historyPreserved === 3,
    'restore appends v4, history preserved',
  );

  const locales = (['en', 'cs', 'sk'] as const).map(
    (locale) =>
      `${announce('tool', { name: 'Brush' }, locale)}; ${announce('layer', { name: 'Sky', index: 2, total: 5 }, locale)}`,
  );
  add(
    'screen-reader-announcements',
    locales.every((text) => text.includes('Sky') && text.includes('2')) &&
      new Set(locales).size === 3,
    locales.join(' · '),
  );

  const keyboard = validateKeyboardScript(KEYBOARD_TASK_SCRIPT);
  add(
    'keyboard-only-task',
    keyboard.ok && keyboard.steps === 6,
    `${keyboard.steps} steps, no pointer-only step`,
  );

  const focus = focusOrderPlan(
    [
      { id: 'name' },
      { id: 'disabled', disabled: true },
      { id: 'ok' },
      { id: 'hidden', hidden: true },
    ],
    'ok',
  );
  add(
    'dialog-focus-order',
    focus.order.join(',') === 'name,ok' &&
      focus.initial === 'ok' &&
      focus.trap &&
      focus.returnFocus,
    `order ${focus.order.join(' → ')}, initial ${focus.initial}`,
  );

  const autosave = planAutosave([0, 100, 200, 300, 400, 5000], 1000, 2000);
  const progress = [0, 500, 1000].map((t) => exportJobProgress(0, 1000, t).percent);
  add(
    'autosave-export-session',
    autosave.savesAtMs.length === 2 &&
      progress.join(',') === '0,50,100' &&
      exportJobProgress(0, 1000, 1000).toast !== null,
    `burst coalesced to saves at ${autosave.savesAtMs.join(', ')}ms, export 0→50→100%`,
  );

  const recovery = recoveryPlan(['op-1', 'op-2'], 3);
  add(
    'restart-recovery',
    recovery.replayOrder.join(',') === 'op-1,op-2' && recovery.backoffMs === 4000,
    `replay ${recovery.replayOrder.length} ops, backoff ${recovery.backoffMs}ms`,
  );

  const tiles = progressiveTileOrder(5, 5, { x: 2, y: 2 });
  add(
    'progressive-tiles',
    tiles.tiles[0]!.x === 2 && tiles.tiles[0]!.y === 2 && tiles.tiles.length === 25,
    `centre tile first, ${tiles.tiles.length} tiles, mip passes ${tiles.mipPasses.join('→')}`,
  );

  const titles = new Map(INTERACTIVE_CASES.map((item) => [item.id, item.title]));
  return {
    passed: results.filter((result) => result.pass).length,
    total: results.length,
    results: results.map((result) => ({ ...result, title: titles.get(result.id) ?? result.id })),
  };
}

export function interactiveProbe(id: string) {
  const found = INTERACTIVE_CASES.find((item) => item.id === id);
  if (!found) throw new Error(`Unknown interactive case: ${id}`);
  const verified = verifyInteractive();
  return verified.results.find((result) => result.id === id)!;
}
