/**
 * Image slice 34 (§49): server painting & brush engine — live
 * document painting report, seeded symmetry-stroke preview,
 * deterministic verification probes per catalogue case.
 * Pure rules live in plugins/image/functions/image-painting.ts.
 */

import {
  buildUpAlpha,
  colourDynamics,
  controlFactor,
  dabPositions,
  dualBrushAlpha,
  eraserAlpha,
  floodCoverage,
  gradientColour,
  gradientT,
  mixerStep,
  PAINTING_CASES,
  patternCoord,
  pulledString,
  type SymmetryMode,
  scatterDabs,
  seededRng,
  shapeDynamics,
  symmetryTransforms,
  textureAlpha,
  tipAlpha,
  toleranceMatch,
  transferAlpha,
} from '@dockflow/plugin-image/functions/image-painting';
import sharp from 'sharp';
import type { ImageDocument } from './image-core';

export function paintingReport(doc: ImageDocument) {
  const masked = doc.layers.filter((layer) => layer.maskPngBase64);
  return {
    width: doc.width,
    height: doc.height,
    layers: doc.layers.length,
    visibleLayers: doc.layers.filter((layer) => layer.visible).length,
    maskedLayers: masked.length,
    rasterLayers: doc.layers.filter((layer) => !layer.kind || layer.kind === 'raster').length,
    hasSelection: Boolean(doc.selection),
    paintablePixels: doc.width * doc.height,
    colourMode: doc.colorMode ?? 'rgb',
    bitDepth: doc.bitDepth ?? 8,
  };
}

export async function paintingPreview(
  doc: ImageDocument,
  input: { symmetry: SymmetryMode; hardness: number; size: number },
) {
  const scale = Math.min(1, 512 / Math.max(doc.width, doc.height));
  const width = Math.max(16, Math.round(doc.width * scale));
  const height = Math.max(16, Math.round(doc.height * scale));
  const data = Buffer.alloc(width * height * 4, 0);
  for (let i = 0; i < width * height; i++) {
    data[i * 4] = 24;
    data[i * 4 + 1] = 26;
    data[i * 4 + 2] = 34;
    data[i * 4 + 3] = 255;
  }
  const stroke = Array.from({ length: 41 }, (_, i) => {
    const t = i / 40;
    return {
      x: width * (0.15 + 0.7 * t),
      y: height * (0.5 + 0.28 * Math.sin(t * Math.PI * 2)),
    };
  });
  const rng = seededRng(34);
  const dabs = dabPositions(stroke, input.size, 25);
  let stamped = 0;
  let painted = 0;
  for (const dab of dabs) {
    const dynamics = shapeDynamics(
      { size: input.size, sizeJitter: 0.5, angleJitter: 0.3, minDiameterPercent: 25 },
      rng,
    );
    const colour = colourDynamics(
      { r: 70, g: 160, b: 255 },
      { r: 255, g: 120, b: 200 },
      { fgBgJitter: 0.6, hueJitter: 0.15 },
      rng,
    );
    for (const point of symmetryTransforms(dab, { width, height }, input.symmetry, {
      segments: 6,
    })) {
      stamped++;
      const radius = Math.max(1, dynamics.size / 2);
      const x0 = Math.max(0, Math.floor(point.x - radius));
      const x1 = Math.min(width - 1, Math.ceil(point.x + radius));
      const y0 = Math.max(0, Math.floor(point.y - radius));
      const y1 = Math.min(height - 1, Math.ceil(point.y + radius));
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const alpha =
            tipAlpha({
              dx: x - point.x,
              dy: y - point.y,
              size: dynamics.size,
              hardness: input.hardness,
              angleDeg: dynamics.angleDeg,
            }) * 0.55;
          if (alpha <= 0) continue;
          const index = (y * width + x) * 4;
          if (data[index + 3] === 255 && data[index] === 24) painted++;
          data[index] = Math.round(colour.r * alpha + data[index]! * (1 - alpha));
          data[index + 1] = Math.round(colour.g * alpha + data[index + 1]! * (1 - alpha));
          data[index + 2] = Math.round(colour.b * alpha + data[index + 2]! * (1 - alpha));
        }
      }
    }
  }
  const png = await sharp(data, { raw: { width, height, channels: 4 } })
    .png()
    .toBuffer();
  return {
    symmetry: input.symmetry,
    hardness: input.hardness,
    size: input.size,
    width,
    height,
    dabs: dabs.length,
    stamped,
    coverage: painted / (width * height),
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

export function paintingProbe(id: string): ProbeResult {
  switch (id) {
    case 'tip-profile': {
      const centre = tipAlpha({ dx: 0, dy: 0, size: 40, hardness: 0.5 });
      const edge = tipAlpha({ dx: 15, dy: 0, size: 40, hardness: 0.5 });
      const outside = tipAlpha({ dx: 21, dy: 0, size: 40, hardness: 0.5 });
      const flat = tipAlpha({ dx: 0, dy: 11, size: 40, hardness: 1, roundness: 0.5 });
      const pencil = tipAlpha({ dx: 19, dy: 0, size: 40, hardness: 0, pencil: true });
      const wet = tipAlpha({ dx: 17, dy: 0, size: 40, hardness: 0.5, wetEdges: true });
      const dry = tipAlpha({ dx: 17, dy: 0, size: 40, hardness: 0.5 });
      return result(
        id,
        centre === 1 && near(edge, 0.5) && outside === 0 && flat === 0 && pencil === 1 && wet > dry,
        `centre ${centre}, falloff ${edge}, outside ${outside}, roundness-clipped ${flat}, wet ${wet.toFixed(2)} > dry ${dry.toFixed(2)}`,
      );
    }
    case 'dab-spacing': {
      const line = dabPositions(
        [
          { x: 0, y: 0 },
          { x: 100, y: 0 },
        ],
        20,
        25,
      );
      const corner = dabPositions(
        [
          { x: 0, y: 0 },
          { x: 12, y: 0 },
          { x: 12, y: 12 },
        ],
        20,
        50,
      );
      return result(
        id,
        line.length === 21 &&
          near(line[1]!.x, 5) &&
          near(line[20]!.x, 100) &&
          corner.length === 3 &&
          near(corner[2]!.y, 8),
        `${line.length} dabs at 5px spacing; corner carry lands y=${corner[2]!.y}`,
      );
    }
    case 'shape-dynamics': {
      const run = () => {
        const rng = seededRng(7);
        return Array.from({ length: 50 }, () =>
          shapeDynamics(
            {
              size: 40,
              sizeJitter: 1,
              angleJitter: 0.5,
              roundnessJitter: 1,
              minDiameterPercent: 25,
              minRoundnessPercent: 10,
              control: controlFactor('pressure', { pressure: 1 }),
            },
            rng,
          ),
        );
      };
      const first = run();
      const replay = run();
      const fade = controlFactor('fade', { fadeIndex: 25, fadeSteps: 25 });
      return result(
        id,
        first.every((dab) => dab.size >= 10 && dab.roundness >= 0.1) &&
          JSON.stringify(first) === JSON.stringify(replay) &&
          fade === 0,
        `50 seeded dabs respect min diameter 10 / roundness 0.1, replay identical, fade ends ${fade}`,
      );
    }
    case 'scattering': {
      const rng = seededRng(11);
      const dabs = scatterDabs(
        { x: 100, y: 100 },
        { size: 20, scatterPercent: 100, bothAxes: true, count: 8, countJitter: 0 },
        rng,
      );
      const single = scatterDabs(
        { x: 100, y: 100 },
        { size: 20, scatterPercent: 50, count: 4 },
        seededRng(3),
      );
      return result(
        id,
        dabs.length === 8 &&
          dabs.every((dab) => Math.abs(dab.x - 100) <= 20 && Math.abs(dab.y - 100) <= 20) &&
          single.every((dab) => dab.x === 100),
        `8 scattered dabs within ±20px both axes; single-axis keeps x=100`,
      );
    }
    case 'texture-dual': {
      const multiply = textureAlpha(0.8, 0.5, { mode: 'multiply', depth: 1 });
      const inverted = textureAlpha(0.8, 0.5, { mode: 'multiply', depth: 1, invert: true });
      const subtract = textureAlpha(0.8, 0, { mode: 'subtract', depth: 0.5 });
      const hardMix = textureAlpha(0.8, 0.5, { mode: 'hard-mix', depth: 1 });
      const dual = dualBrushAlpha(0.8, 0.5, 'multiply');
      return result(
        id,
        near(multiply, 0.4) &&
          near(inverted, 0.4) &&
          near(subtract, 0.3) &&
          hardMix === 1 &&
          near(dual, 0.4),
        `multiply ${multiply}, subtract ${subtract}, hard-mix ${hardMix}, dual ${dual}`,
      );
    }
    case 'colour-dynamics': {
      const exact = colourDynamics(
        { r: 200, g: 40, b: 60 },
        { r: 20, g: 80, b: 220 },
        {},
        seededRng(5),
      );
      const jittered = colourDynamics(
        { r: 200, g: 40, b: 60 },
        { r: 20, g: 80, b: 220 },
        { fgBgJitter: 1, hueJitter: 0.2, saturationJitter: 0.3 },
        seededRng(5),
      );
      const replay = colourDynamics(
        { r: 200, g: 40, b: 60 },
        { r: 20, g: 80, b: 220 },
        { fgBgJitter: 1, hueJitter: 0.2, saturationJitter: 0.3 },
        seededRng(5),
      );
      return result(
        id,
        exact.r === 200 &&
          exact.g === 40 &&
          JSON.stringify(jittered) === JSON.stringify(replay) &&
          jittered.r >= 0 &&
          jittered.r <= 255,
        `zero jitter = foreground ${JSON.stringify(exact)}; seeded jitter ${JSON.stringify(jittered)} replays`,
      );
    }
    case 'transfer-buildup': {
      const transfer = transferAlpha({ opacity: 0.8, flow: 0.5 }, seededRng(2));
      const built = buildUpAlpha(0.5, 3, 0.8);
      const capped = buildUpAlpha(0.5, 20, 0.8);
      return result(
        id,
        near(transfer.dabAlpha, 0.5) && near(built, 0.8) && near(capped, 0.8),
        `dab alpha ${transfer.dabAlpha} (flow under opacity cap), build-up 3 passes ${built}, capped ${capped}`,
      );
    }
    case 'smoothing': {
      const points = [
        { x: 0, y: 0 },
        { x: 10, y: 0 },
        { x: 20, y: 0 },
      ];
      const pulled = pulledString(points, 15);
      const caught = pulledString(points, 15, { catchUp: true });
      const zoomed = pulledString(points, 15, { zoom: 2 });
      return result(
        id,
        near(pulled[1]!.x, 0) &&
          near(pulled[2]!.x, 5) &&
          near(caught[caught.length - 1]!.x, 20) &&
          near(zoomed[1]!.x, 2.5),
        `anchor holds then trails at ${pulled[2]!.x}, catch-up ends 20, zoom 2 trails ${zoomed[1]!.x}`,
      );
    }
    case 'symmetry': {
      const canvas = { width: 200, height: 100 };
      const vertical = symmetryTransforms({ x: 30, y: 40 }, canvas, 'vertical');
      const dual = symmetryTransforms({ x: 30, y: 40 }, canvas, 'dual-axis');
      const radial = symmetryTransforms({ x: 130, y: 50 }, canvas, 'radial', { segments: 6 });
      const mandala = symmetryTransforms({ x: 130, y: 50 }, canvas, 'mandala', { segments: 6 });
      return result(
        id,
        vertical.length === 2 &&
          near(vertical[1]!.x, 170) &&
          dual.length === 4 &&
          radial.length === 6 &&
          mandala.length === 12,
        `vertical mirror x=${vertical[1]!.x}, dual ${dual.length}, radial ${radial.length}, mandala ${mandala.length} points`,
      );
    }
    case 'mixer-brush': {
      const dry = mixerStep(
        { load: 1, colour: { r: 200, g: 0, b: 0 } },
        { r: 0, g: 0, b: 200 },
        { wet: 0, mix: 0, flow: 1 },
      );
      const wet = mixerStep(
        { load: 1, colour: { r: 200, g: 0, b: 0 } },
        { r: 0, g: 0, b: 200 },
        { wet: 1, mix: 1, flow: 1 },
      );
      return result(
        id,
        near(dry.state.load, 0.8) &&
          dry.state.colour.r === 200 &&
          wet.state.colour.b === 200 &&
          near(wet.depositAlpha, 1),
        `dry load 1→${dry.state.load} colour held; wet pickup ${JSON.stringify(wet.state.colour)}`,
      );
    }
    case 'eraser-bucket': {
      const erased = eraserAlpha(1, 0.5, 1);
      const grid = [
        [100, 100, 200, 100],
        [100, 200, 200, 100],
        [100, 100, 200, 100],
      ];
      const contiguous = floodCoverage(grid, { x: 0, y: 0 }, 10, true);
      const global = floodCoverage(grid, { x: 0, y: 0 }, 10, false);
      const match = toleranceMatch({ r: 100, g: 100, b: 100 }, { r: 110, g: 95, b: 100 }, 10);
      return result(
        id,
        near(erased, 0.5) && contiguous === 5 && global === 8 && match,
        `eraser alpha ${erased}, contiguous flood ${contiguous}, global ${global}, tolerance match ${match}`,
      );
    }
    case 'gradient-pattern': {
      const from = { x: 0, y: 0 };
      const to = { x: 100, y: 0 };
      const linear = gradientT('linear', { x: 25, y: 9 }, from, to);
      const reflected = gradientT('reflected', { x: 25, y: 0 }, from, to);
      const diamond = gradientT('diamond', { x: 30, y: 40 }, from, to);
      const mid = gradientColour(
        [
          { pos: 0, colour: { r: 0, g: 0, b: 0 }, opacity: 0 },
          { pos: 1, colour: { r: 255, g: 255, b: 255 }, opacity: 1 },
        ],
        0.5,
      );
      const tile = patternCoord({ x: 130, y: -10 }, { tileWidth: 64, tileHeight: 64, scale: 1 });
      return result(
        id,
        near(linear, 0.25) &&
          near(reflected, 0.5) &&
          near(diamond, 0.7) &&
          mid.colour.r === 128 &&
          near(mid.opacity, 0.5) &&
          near(tile.x, 2) &&
          near(tile.y, 54),
        `linear ${linear}, reflected ${reflected}, diamond ${diamond}, midpoint grey ${mid.colour.r}, tile ${tile.x},${tile.y}`,
      );
    }
    default:
      throw new Error(`unknown painting case: ${id}`);
  }
}

export function verifyPainting() {
  const results = PAINTING_CASES.map((entry) => paintingProbe(entry.id));
  return {
    total: results.length,
    passed: results.filter((r) => r.pass).length,
    results,
  };
}
