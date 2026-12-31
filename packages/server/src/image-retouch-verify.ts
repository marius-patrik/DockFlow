/**
 * Image slice 36 (§51): server retouching & repair engine — live
 * document retouch report, synthetic-scene preview, deterministic
 * verification probes per catalogue case.
 * Pure rules live in plugins/image/functions/image-retouch.ts.
 */

import {
  airbrushBuildUp,
  alignedSourcePoint,
  annulusStats,
  borderContinuityScore,
  boxBlurGrid,
  cafCandidateTransforms,
  cloneOverlay,
  cloneSourcePoint,
  contentAwareMove,
  createTexturePixel,
  despeckle,
  dodgeBurn,
  dustAndScratches,
  healingDiffusion,
  nextRemoveState,
  OUTPUT_TARGETS,
  outputTargetPlan,
  patchAdapt,
  patchDirection,
  pickBestCandidate,
  proximityMatch,
  RETOUCH_CASES,
  type RetouchRgb,
  redEyeFix,
  redEyeScore,
  reduceNoise,
  retouchLuminance,
  SAMPLING_AREA_MODES,
  sampleLayers,
  smudgeStep,
  sponge,
  unsharpGrid,
} from '@dockflow/plugin-image/functions/image-retouch';
import sharp from 'sharp';
import type { ImageDocument } from './image-core';

export function retouchReport(doc: ImageDocument) {
  const byKind: Record<string, number> = {};
  for (const layer of doc.layers) {
    const kind = layer.kind ?? 'raster';
    byKind[kind] = (byKind[kind] ?? 0) + 1;
  }
  return {
    width: doc.width,
    height: doc.height,
    layers: doc.layers.length,
    layerKinds: byKind,
    maskedLayers: doc.layers.filter((layer) => layer.maskPngBase64).length,
    clippedLayers: doc.layers.filter((layer) => layer.clipped).length,
    adjustmentLayers: doc.layers.filter((layer) => layer.kind === 'adjustment').length,
    colourMode: doc.colorMode ?? 'rgb',
    bitDepth: doc.bitDepth ?? 8,
  };
}

export type PreviewRetouchTool = 'spot-heal' | 'clone' | 'dodge' | 'burn' | 'sponge' | 'dust';

/**
 * Server-rendered synthetic scene (skin-tone gradient + dark blemish
 * spots) with the chosen retouch tool applied to the right half so
 * before/after compare in one PNG.
 */
export async function retouchPreview(
  doc: ImageDocument,
  input: { tool: PreviewRetouchTool; amount: number },
) {
  const width = 256;
  const height = Math.max(
    64,
    Math.min(256, Math.round((256 * doc.height) / Math.max(1, doc.width))),
  );
  const spots = [
    { x: 170, y: Math.round(height * 0.3), radius: 9 },
    { x: 215, y: Math.round(height * 0.6), radius: 7 },
    { x: 150, y: Math.round(height * 0.75), radius: 6 },
    { x: 60, y: Math.round(height * 0.4), radius: 8 },
  ];
  const scene = (x: number, y: number): RetouchRgb => {
    const t = x / (width - 1);
    const base: RetouchRgb = { r: 190 + t * 40, g: 140 + t * 30, b: 110 + t * 20 };
    for (const spot of spots) {
      const dist = Math.hypot(x - spot.x, y - spot.y);
      if (dist < spot.radius) return { r: 90, g: 55, b: 45 };
    }
    void y;
    return base;
  };
  const grid: RetouchRgb[] = [];
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) grid.push(scene(x, y));
  const dusted =
    input.tool === 'dust'
      ? dustAndScratches(grid, width, height, 2, Math.max(1, 40 - input.amount / 4))
      : null;
  const applyTool = (rgb: RetouchRgb, x: number, y: number): RetouchRgb => {
    switch (input.tool) {
      case 'spot-heal': {
        for (const spot of spots) {
          if (Math.hypot(x - spot.x, y - spot.y) < spot.radius + 2) {
            const ring: RetouchRgb[] = [];
            for (let angle = 0; angle < 12; angle++) {
              const rx = Math.round(
                spot.x + Math.cos((angle / 12) * Math.PI * 2) * (spot.radius + 4),
              );
              const ry = Math.round(
                spot.y + Math.sin((angle / 12) * Math.PI * 2) * (spot.radius + 4),
              );
              ring.push(
                scene(Math.min(width - 1, Math.max(0, rx)), Math.min(height - 1, Math.max(0, ry))),
              );
            }
            return proximityMatch(ring);
          }
        }
        return rgb;
      }
      case 'clone':
        return scene(Math.max(0, x - Math.round(input.amount / 2)), y);
      case 'dodge':
        return dodgeBurn(rgb, {
          mode: 'dodge',
          range: 'midtones',
          exposure: input.amount,
          protectTones: true,
        });
      case 'burn':
        return dodgeBurn(rgb, {
          mode: 'burn',
          range: 'midtones',
          exposure: input.amount,
          protectTones: true,
        });
      case 'sponge':
        return sponge(rgb, { mode: 'saturate', flow: input.amount, vibrance: true });
      case 'dust':
        return dusted![y * width + x]!;
    }
  };
  const data = Buffer.alloc(width * height * 4, 255);
  let beforeSum = 0;
  let afterSum = 0;
  let samples = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const base = grid[y * width + x]!;
      const treated = x >= width / 2;
      const out = treated ? applyTool(base, x, y) : base;
      if (treated) {
        beforeSum += retouchLuminance(base);
        afterSum += retouchLuminance(out);
        samples++;
      }
      const index = (y * width + x) * 4;
      data[index] = Math.round(Math.min(255, Math.max(0, out.r)));
      data[index + 1] = Math.round(Math.min(255, Math.max(0, out.g)));
      data[index + 2] = Math.round(Math.min(255, Math.max(0, out.b)));
      data[index + 3] = 255;
    }
  }
  const png = await sharp(data, { raw: { width, height, channels: 4 } })
    .png()
    .toBuffer();
  return {
    tool: input.tool,
    amount: input.amount,
    width,
    height,
    meanBefore: samples ? beforeSum / samples : 0,
    meanAfter: samples ? afterSum / samples : 0,
    previewPngBase64: png.toString('base64'),
  };
}

const near = (a: number, b: number, eps = 1e-6) => Math.abs(a - b) <= eps;
interface ProbeResult {
  id: string;
  pass: boolean;
  evidence: string;
}
const result = (id: string, pass: boolean, evidence: string): ProbeResult => ({
  id,
  pass,
  evidence,
});

export function retouchProbe(id: string): ProbeResult {
  switch (id) {
    case 'spot-healing': {
      const ring: RetouchRgb[] = [
        { r: 180, g: 140, b: 110 },
        { r: 200, g: 160, b: 130 },
        { r: 190, g: 150, b: 120 },
        { r: 190, g: 150, b: 120 },
      ];
      const fill = proximityMatch(ring);
      const textured = Array.from({ length: 64 }, (_, i) => createTexturePixel(ring, 42, i));
      const textureMean = annulusStats(textured).mean;
      const border: RetouchRgb[] = [{ r: 190, g: 150, b: 120 }];
      const best = pickBestCandidate(
        [[{ r: 10, g: 10, b: 10 }], [{ r: 188, g: 149, b: 121 }]],
        border,
      );
      return result(
        id,
        near(fill.r, 190) &&
          near(fill.g, 150) &&
          Math.abs(textureMean.r - 190) < 6 &&
          best === 1 &&
          borderContinuityScore([{ r: 190, g: 150, b: 120 }], border) === 0,
        `proximity fill ${fill.r}/${fill.g}/${fill.b}, texture mean r ${textureMean.r.toFixed(1)} ≈ annulus, content-aware picks border-matching candidate ${best}`,
      );
    }
    case 'healing-brush': {
      const healed = healingDiffusion(
        { r: 160, g: 120, b: 90 },
        { r: 150, g: 115, b: 88 },
        { r: 200, g: 170, b: 140 },
      );
      const aligned = alignedSourcePoint(
        { x: 10, y: 10 },
        { x: 50, y: 50 },
        { x: 70, y: 55 },
        true,
      );
      const fixed = alignedSourcePoint({ x: 10, y: 10 }, { x: 50, y: 50 }, { x: 70, y: 55 }, false);
      return result(
        id,
        healed.r === 210 &&
          healed.g === 175 &&
          aligned.x === 30 &&
          aligned.y === 15 &&
          fixed.x === 10 &&
          fixed.y === 10,
        `diffusion keeps source texture (+10/+5/+2) over destination colour → ${healed.r}/${healed.g}/${healed.b}, aligned source tracks to ${aligned.x},${aligned.y}, fixed stays ${fixed.x},${fixed.y}`,
      );
    }
    case 'patch-tool': {
      const patch = { r: 160, g: 120, b: 90 };
      const patchBlur = { r: 150, g: 115, b: 88 };
      const destBlur = { r: 200, g: 170, b: 140 };
      const transparent = patchAdapt(patch, patchBlur, destBlur, {
        structure: 50,
        colour: 50,
        transparent: true,
      });
      const opaque = patchAdapt(patch, patchBlur, destBlur, {
        structure: 0,
        colour: 0,
        transparent: false,
      });
      const adapted = patchAdapt(patch, patchBlur, destBlur, {
        structure: 100,
        colour: 100,
        transparent: false,
      });
      return result(
        id,
        transparent.r === 210 &&
          opaque.r === 160 &&
          near(adapted.r, 210) &&
          patchDirection('source').writeTo === 'selection' &&
          patchDirection('destination').writeTo === 'destination-area',
        `transparent patch = texture over destination colour (${transparent.r}), opaque unadapted = patch (${opaque.r}), full adaptation → ${adapted.r}, source/destination directions swap read/write`,
      );
    }
    case 'content-aware-move': {
      const original = { r: 100, g: 100, b: 100 };
      const holeFill = { r: 180, g: 160, b: 140 };
      const moved = { r: 220, g: 60, b: 60 };
      const destination = { r: 120, g: 120, b: 120 };
      const move = contentAwareMove(original, holeFill, moved, destination, {
        mode: 'move',
        structure: 0,
        colour: 0,
      });
      const extend = contentAwareMove(original, holeFill, moved, destination, {
        mode: 'extend',
        structure: 100,
        colour: 100,
      });
      return result(
        id,
        move.hole.r === 180 &&
          move.placed.r === 220 &&
          extend.hole.r === 100 &&
          extend.placed.r < 220 &&
          extend.placed.r > 120,
        `move fills hole ${move.hole.r} and places unadapted ${move.placed.r}; extend keeps original ${extend.hole.r}, adapted copy ${extend.placed.r}`,
      );
    }
    case 'content-aware-fill': {
      const all = cafCandidateTransforms({ rotationAdaptation: true, scale: true, mirror: true });
      const plain = cafCandidateTransforms({
        rotationAdaptation: false,
        scale: false,
        mirror: false,
      });
      return result(
        id,
        all.length === 24 &&
          plain.length === 1 &&
          SAMPLING_AREA_MODES.length === 3 &&
          OUTPUT_TARGETS.length === 3 &&
          outputTargetPlan('new-layer').createsLayer &&
          outputTargetPlan('current-layer').destructive &&
          !outputTargetPlan('duplicate-layer').destructive,
        `rotation+scale+mirror → ${all.length} candidates vs ${plain.length} plain, sampling modes ${SAMPLING_AREA_MODES.join('/')}, output current/new/duplicate plans distinct`,
      );
    }
    case 'clone-stamp': {
      const mapped = cloneSourcePoint(
        { x: 10, y: 0 },
        {
          offset: { x: 5, y: 5 },
          scale: 2,
          rotationDeg: 90,
          flipHorizontal: false,
          flipVertical: false,
        },
      );
      const flipped = cloneSourcePoint(
        { x: 10, y: 4 },
        {
          offset: { x: 0, y: 0 },
          scale: 1,
          rotationDeg: 0,
          flipHorizontal: true,
          flipVertical: false,
        },
      );
      const layers = [
        { kind: 'pixel' as const, visible: true, opacity: 1, colour: { r: 100, g: 100, b: 100 } },
        { kind: 'adjustment' as const, visible: true, opacity: 1, colour: { r: 255, g: 0, b: 0 } },
        { kind: 'pixel' as const, visible: true, opacity: 0.5, colour: { r: 200, g: 200, b: 200 } },
      ];
      const all = sampleLayers(layers, 2, 'all', true);
      const current = sampleLayers(layers, 2, 'current', true);
      const overlay = cloneOverlay(
        { r: 100, g: 100, b: 100 },
        { r: 200, g: 200, b: 200 },
        0.5,
        'normal',
      );
      return result(
        id,
        near(mapped.x, 5, 1e-9) &&
          near(mapped.y, 25, 1e-9) &&
          flipped.x === -10 &&
          near(all.r, 150) &&
          current.r === 200 &&
          overlay.r === 150,
        `scale2+rotate90+offset maps (10,0)→(${mapped.x.toFixed(0)},${mapped.y.toFixed(0)}), flip mirrors x, sample-all ignoring adjustment → ${all.r}, current → ${current.r}, overlay 50% → ${overlay.r}`,
      );
    }
    case 'red-eye': {
      const pupil = { r: 220, g: 40, b: 50 };
      const fixed = redEyeFix(pupil, { pupilSize: 100, darkenAmount: 100 });
      const skin = { r: 210, g: 160, b: 130 };
      const untouched = redEyeFix(skin, { pupilSize: 100, darkenAmount: 100 });
      const gentle = redEyeFix(pupil, { pupilSize: 0, darkenAmount: 50 });
      return result(
        id,
        redEyeScore(pupil) === 170 &&
          near(fixed.r, 45) &&
          untouched.r === 210 &&
          gentle.r > fixed.r &&
          gentle.r < 220,
        `pupil score ${redEyeScore(pupil)}, full fix r 220→${fixed.r}, skin untouched, gentle settings partial ${gentle.r.toFixed(0)}`,
      );
    }
    case 'blur-sharpen-smudge': {
      const grid: RetouchRgb[] = Array.from({ length: 9 }, (_, i) =>
        i === 4 ? { r: 255, g: 255, b: 255 } : { r: 0, g: 0, b: 0 },
      );
      const blurred = boxBlurGrid(grid, 3, 3, 1, 100);
      const sharpened = unsharpGrid(
        [
          { r: 100, g: 100, b: 100 },
          { r: 104, g: 104, b: 104 },
          { r: 100, g: 100, b: 100 },
        ],
        3,
        1,
        100,
        10,
      );
      const smudged = smudgeStep(
        { r: 200, g: 0, b: 0 },
        { r: 0, g: 0, b: 200 },
        { strength: 50, fingerPainting: true, foreground: { r: 0, g: 200, b: 0 } },
      );
      return result(
        id,
        near(blurred[4]!.r, 255 / 9, 0.01) &&
          sharpened[1]!.r === 104 &&
          smudged.pixel.r === 100 &&
          smudged.pixel.b === 100 &&
          smudged.carried.g === 100,
        `blur spreads centre 255→${blurred[4]!.r.toFixed(1)}, protect-detail holds small detail at ${sharpened[1]!.r}, smudge mixes carry/pixel and finger painting injects foreground`,
      );
    }
    case 'dodge-burn': {
      const mid = { r: 128, g: 128, b: 128 };
      const dodged = dodgeBurn(mid, {
        mode: 'dodge',
        range: 'midtones',
        exposure: 50,
        protectTones: false,
      });
      const burned = dodgeBurn(mid, {
        mode: 'burn',
        range: 'midtones',
        exposure: 50,
        protectTones: false,
      });
      const highlightInShadows = dodgeBurn(
        { r: 240, g: 240, b: 240 },
        { mode: 'dodge', range: 'shadows', exposure: 100, protectTones: false },
      );
      const saturated = { r: 200, g: 100, b: 50 };
      const unprotected = dodgeBurn(saturated, {
        mode: 'dodge',
        range: 'midtones',
        exposure: 50,
        protectTones: false,
      });
      const protectedTone = dodgeBurn(saturated, {
        mode: 'dodge',
        range: 'midtones',
        exposure: 50,
        protectTones: true,
      });
      const spread = (rgb: RetouchRgb) =>
        Math.max(rgb.r, rgb.g, rgb.b) - Math.min(rgb.r, rgb.g, rgb.b);
      return result(
        id,
        dodged.r > 128 &&
          burned.r < 128 &&
          near(highlightInShadows.r, 240, 1) &&
          spread(protectedTone) < spread(unprotected) &&
          airbrushBuildUp(0, 3, 0.5) === 0.875,
        `midtone dodge 128→${dodged.r.toFixed(0)}, burn →${burned.r.toFixed(0)}, shadows range leaves highlights, protect tones trims saturation spread ${spread(unprotected).toFixed(0)}→${spread(protectedTone).toFixed(0)}, airbrush 3 passes → 0.875`,
      );
    }
    case 'sponge': {
      const muted = { r: 150, g: 120, b: 120 };
      const vivid = { r: 230, g: 60, b: 60 };
      const spread = (rgb: RetouchRgb) =>
        Math.max(rgb.r, rgb.g, rgb.b) - Math.min(rgb.r, rgb.g, rgb.b);
      const saturated = sponge(muted, { mode: 'saturate', flow: 100, vibrance: false });
      const desaturated = sponge(vivid, { mode: 'desaturate', flow: 100, vibrance: false });
      const vibranceMuted = sponge(muted, { mode: 'saturate', flow: 100, vibrance: true });
      const vibranceVivid = sponge(vivid, { mode: 'saturate', flow: 100, vibrance: true });
      return result(
        id,
        spread(saturated) > spread(muted) &&
          spread(desaturated) < spread(vivid) &&
          spread(vibranceMuted) - spread(muted) > 0 &&
          (spread(vibranceVivid) - spread(vivid)) / spread(vivid) <
            (spread(vibranceMuted) - spread(muted)) / spread(muted),
        `saturate widens muted spread ${spread(muted)}→${spread(saturated).toFixed(0)}, desaturate narrows vivid, vibrance weights muted relatively more`,
      );
    }
    case 'dust-despeckle-noise': {
      const flat: RetouchRgb[] = Array.from({ length: 25 }, (_, i) =>
        i === 12 ? { r: 255, g: 255, b: 255 } : { r: 120, g: 120, b: 120 },
      );
      const cleaned = dustAndScratches(flat, 5, 5, 1, 10);
      const kept = dustAndScratches(flat, 5, 5, 1, 200);
      const edge: RetouchRgb[] = Array.from({ length: 9 }, (_, i) =>
        i % 3 === 0 ? { r: 0, g: 0, b: 0 } : { r: 255, g: 255, b: 255 },
      );
      const despeckledEdge = despeckle(edge, 3, 3);
      const denoised = reduceNoise(
        { r: 200, g: 200, b: 200 },
        { r: 100, g: 100, b: 100 },
        {
          strength: 100,
          detail: 0,
        },
      );
      const detailed = reduceNoise(
        { r: 200, g: 200, b: 200 },
        { r: 100, g: 100, b: 100 },
        {
          strength: 100,
          detail: 100,
        },
      );
      return result(
        id,
        cleaned[12]!.r === 120 &&
          kept[12]!.r === 255 &&
          despeckledEdge[4]!.r === 255 &&
          denoised.r === 100 &&
          detailed.r === 150,
        `dust threshold removes speck 255→${cleaned[12]!.r}, high threshold keeps it, despeckle preserves edge, reduce-noise strength/detail 200→${denoised.r}/${detailed.r}`,
      );
    }
    case 'sampling-output-targets': {
      const layers = [
        { kind: 'pixel' as const, visible: true, opacity: 1, colour: { r: 80, g: 80, b: 80 } },
        {
          kind: 'adjustment' as const,
          visible: true,
          opacity: 1,
          colour: { r: 255, g: 255, b: 255 },
        },
        { kind: 'pixel' as const, visible: false, opacity: 1, colour: { r: 0, g: 0, b: 0 } },
      ];
      const sampled = sampleLayers(layers, 0, 'all', true);
      const below = sampleLayers(layers, 0, 'current-and-below', false);
      let state = { removeAfterEachStroke: false, pendingRemoval: false, strokesCompleted: 0 };
      state = nextRemoveState(state, 'stroke-end');
      const pending = state.pendingRemoval;
      state = nextRemoveState(state, 'toggle');
      state = nextRemoveState(state, 'stroke-end');
      return result(
        id,
        sampled.r === 80 &&
          below.r === 80 &&
          pending &&
          !state.pendingRemoval &&
          state.strokesCompleted === 2,
        `sample-all ignores adjustment + hidden layers → ${sampled.r}, remove-after-stroke off leaves pending removal, on applies per stroke (${state.strokesCompleted} strokes)`,
      );
    }
    default:
      throw new Error(`unknown retouch case: ${id}`);
  }
}

export function verifyRetouch() {
  const results = RETOUCH_CASES.map((entry) => retouchProbe(entry.id));
  return {
    total: results.length,
    passed: results.filter((r) => r.pass).length,
    results,
  };
}
