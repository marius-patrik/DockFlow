/**
 * Image slice 38 (§53): server filters engine — live document
 * availability report, composite preview, deterministic probes.
 * Pure rules live in plugins/image/functions/image-filters.ts.
 */

import { FILTER_CATALOGUE } from '@dockflow/plugin-image/functions/image-filter-catalogue';
import {
  addNoise,
  averageFilter,
  blurFilter,
  blurMoreFilter,
  boxBlur,
  cloudsFilter,
  colourHalftone,
  convolve,
  crystallizeFilter,
  cutoutFilter,
  diffStats,
  diffuseFilter,
  dustScratches,
  embossFilter,
  FILTERS_CASES,
  fibersFilter,
  filmGrainFilter,
  filterAvailability,
  findEdges,
  gaussianBlur,
  highPass,
  hsbSplit,
  lensFlare,
  makeImage,
  maximumFilter,
  medianFilter,
  minimumFilter,
  mixFiltered,
  mosaicFilter,
  motionBlur,
  offsetFilter,
  pinchFilter,
  pointillizeFilter,
  polarCoordinates,
  type RgbaImage,
  radialBlur,
  repeatLastFilter,
  rippleFilter,
  sharpenEdges,
  sharpenFilter,
  sharpenMoreFilter,
  shearFilter,
  smartFilterStackOps,
  solarizeFilter,
  spherizeFilter,
  surfaceBlur,
  tilesFilter,
  traceContour,
  twirlFilter,
  unsharpMask,
  waveFilter,
  windFilter,
  zigzagFilter,
} from '@dockflow/plugin-image/functions/image-filters';
import sharp from 'sharp';
import { compositeRaw, type ImageDocument } from './image-core';

export function filtersReport(doc: ImageDocument) {
  const mode = (doc.colorMode ?? 'rgb') as Parameters<typeof filterAvailability>[0];
  const depth = (doc.bitDepth ?? 8) as 8 | 16 | 32;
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
    colourMode: mode,
    bitDepth: depth,
    availability: filterAvailability(mode, depth),
    catalogueFilters: FILTER_CATALOGUE.length,
    galleryFilters: FILTER_CATALOGUE.filter((entry) =>
      ['Artistic', 'Brush Strokes', 'Sketch', 'Texture'].includes(entry.group),
    ).length,
  };
}

export type PreviewFilter =
  | 'gaussian-blur'
  | 'motion-blur'
  | 'sharpen'
  | 'emboss'
  | 'find-edges'
  | 'mosaic'
  | 'add-noise'
  | 'clouds'
  | 'solarize'
  | 'twirl';

export async function filtersPreview(
  doc: ImageDocument,
  input: { filter: PreviewFilter; amount: number },
) {
  const raw = await compositeRaw(doc);
  const base: RgbaImage = {
    width: raw.width,
    height: raw.height,
    data: new Uint8ClampedArray(raw.data),
  };
  const amount = Math.max(0, Math.min(100, input.amount));
  const filtered = applyPreviewFilter(base, input.filter, amount);
  const png = await sharp(Buffer.from(filtered.data), {
    raw: { width: filtered.width, height: filtered.height, channels: 4 },
  })
    .png()
    .toBuffer();
  return {
    filter: input.filter,
    amount,
    width: filtered.width,
    height: filtered.height,
    ...diffStats(base, filtered),
    previewPngBase64: png.toString('base64'),
  };
}

function applyPreviewFilter(img: RgbaImage, filter: PreviewFilter, amount: number): RgbaImage {
  switch (filter) {
    case 'gaussian-blur':
      return gaussianBlur(img, Math.max(1, amount / 10));
    case 'motion-blur':
      return motionBlur(img, 0, Math.max(1, amount / 5));
    case 'sharpen':
      return mixFiltered(img, sharpenFilter(img), 'normal', amount / 100);
    case 'emboss':
      return embossFilter(img, 135, amount);
    case 'find-edges':
      return findEdges(img);
    case 'mosaic':
      return mosaicFilter(img, Math.max(2, amount / 2));
    case 'add-noise':
      return addNoise(img, amount, 'gaussian', false, 38);
    case 'clouds':
      return cloudsFilter(img, [0, 0, 0], [255, 255, 255], 38, true);
    case 'solarize':
      return solarizeFilter(img, 255 - amount * 2);
    case 'twirl':
      return twirlFilter(img, amount * 3);
  }
}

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

/** Synthetic scene: dark field, bright centre block, gradient strip. */
function scene(size = 32): RgbaImage {
  const img = makeImage(size, size, 40);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      if (x >= size / 4 && x < (size * 3) / 4 && y >= size / 4 && y < (size * 3) / 4) {
        img.data[i] = 220;
        img.data[i + 1] = 180;
        img.data[i + 2] = 120;
      }
      if (y >= size - 4) img.data[i] = Math.round((x / size) * 255);
    }
  return img;
}

const centre = (img: RgbaImage) =>
  img.data[(Math.floor(img.height / 2) * img.width + Math.floor(img.width / 2)) * 4]!;

export function filtersProbe(id: string): ProbeResult {
  const img = scene();
  switch (id) {
    case 'blur-family': {
      const avg = averageFilter(img);
      const box = boxBlur(img, 2);
      const gauss = gaussianBlur(img, 3);
      const more = blurMoreFilter(img);
      const once = blurFilter(img);
      const pass =
        centre(avg) > 40 &&
        centre(avg) < 220 &&
        centre(box) <= centre(img) &&
        centre(gauss) <= centre(img) &&
        diffStats(img, more).meanDelta >= diffStats(img, once).meanDelta;
      return result(
        id,
        pass,
        `average centre ${centre(avg)}, box ${centre(box)}, gaussian ${centre(gauss)} vs source ${centre(img)}; Blur More delta >= Blur`,
      );
    }
    case 'blur-advanced': {
      const motion = motionBlur(img, 0, 6);
      const spin = radialBlur(img, 50, 'spin');
      const zoom = radialBlur(img, 50, 'zoom');
      const surface = surfaceBlur(img, 2, 10);
      const pass =
        diffStats(img, motion).changedPixels > 0 &&
        diffStats(img, spin).changedPixels > 0 &&
        diffStats(img, zoom).changedPixels > 0 &&
        centre(surface) === centre(img);
      return result(
        id,
        pass,
        `motion/spin/zoom change pixels; surface threshold keeps flat centre at ${centre(surface)} (lens/shape partial)`,
      );
    }
    case 'distort-family': {
      const outputs = [
        pinchFilter(img, 60),
        spherizeFilter(img, 60),
        twirlFilter(img, 90),
        rippleFilter(img, 3, 8),
        zigzagFilter(img, 3, 6),
        polarCoordinates(img, 'rect-to-polar'),
        polarCoordinates(img, 'polar-to-rect'),
        shearFilter(img, [0, 4, 8, 4, 0]),
        waveFilter(img, 2, 16, 3),
      ];
      const changed = outputs.filter((out) => diffStats(img, out).changedPixels > 0).length;
      return result(
        id,
        changed === outputs.length,
        `${changed}/${outputs.length} distort remaps change the scene (displace/glass partial)`,
      );
    }
    case 'noise-family': {
      const noisy = addNoise(img, 40, 'gaussian', true, 7);
      const noisyAgain = addNoise(img, 40, 'gaussian', true, 7);
      const uniform = addNoise(img, 40, 'uniform', false, 7);
      const median = medianFilter(noisy, 1);
      const dust = dustScratches(noisy, 1, 20);
      const pass =
        diffStats(noisy, noisyAgain).changedPixels === 0 &&
        diffStats(img, uniform).changedPixels > 0 &&
        diffStats(noisy, median).meanDelta > 0 &&
        diffStats(noisy, dust).changedPixels > 0;
      return result(
        id,
        pass,
        'seeded noise reproducible; uniform/median/dust change pixels (reduce-noise partial)',
      );
    }
    case 'pixelate-family': {
      const outputs = [
        mosaicFilter(img, 8),
        crystallizeFilter(img, 8, 3),
        pointillizeFilter(img, 8),
        colourHalftone(img, 6),
      ];
      const changed = outputs.filter((out) => diffStats(img, out).changedPixels > 0).length;
      return result(
        id,
        changed === outputs.length,
        `${changed}/${outputs.length} pixelate filters change the scene (facet/fragment/mezzotint partial)`,
      );
    }
    case 'render-family': {
      const clouds = cloudsFilter(img, [0, 0, 0], [255, 255, 255], 5);
      const cloudsAgain = cloudsFilter(img, [0, 0, 0], [255, 255, 255], 5);
      const difference = cloudsFilter(img, [0, 0, 0], [255, 255, 255], 5, true);
      const fibers = fibersFilter(img, 20, 8, 5);
      const flare = lensFlare(img, 120, 16, 16);
      const pass =
        diffStats(clouds, cloudsAgain).changedPixels === 0 &&
        diffStats(img, difference).changedPixels > 0 &&
        diffStats(img, fibers).changedPixels > 0 &&
        centre(flare) > centre(img);
      return result(
        id,
        pass,
        `clouds seeded-reproducible; difference/fibers change pixels; flare centre ${centre(img)}->${centre(flare)} (lighting/tree partial)`,
      );
    }
    case 'sharpen-family': {
      const outputs = [
        sharpenFilter(img),
        sharpenMoreFilter(img),
        sharpenEdges(img),
        unsharpMask(img, 100, 2, 0),
      ];
      const changed = outputs.filter((out) => diffStats(img, out).changedPixels > 0).length;
      const thresholded = unsharpMask(img, 100, 2, 255);
      return result(
        id,
        changed === outputs.length && diffStats(img, thresholded).changedPixels === 0,
        `${changed}/${outputs.length} sharpen filters change edges; unsharp threshold 255 is identity (smart sharpen partial)`,
      );
    }
    case 'stylize-family': {
      const outputs = [
        embossFilter(img),
        findEdges(img),
        solarizeFilter(img, 128),
        diffuseFilter(img, 9),
        tilesFilter(img, 8, 4),
        windFilter(img, 4),
        traceContour(img, 128),
      ];
      const changed = outputs.filter((out) => diffStats(img, out).changedPixels > 0).length;
      return result(
        id,
        changed === outputs.length,
        `${changed}/${outputs.length} stylize filters change the scene (extrude/oil paint partial)`,
      );
    }
    case 'other-family': {
      const custom = convolve(
        img,
        [
          [0, 0, 0, 0, 0],
          [0, -1, -1, -1, 0],
          [0, -1, 8, -1, 0],
          [0, -1, -1, -1, 0],
          [0, 0, 0, 0, 0],
        ],
        1,
        0,
      );
      const high = highPass(img, 2);
      const max = maximumFilter(img, 2);
      const min = minimumFilter(img, 2);
      const wrapped = offsetFilter(img, 8, 0, 'wrap');
      const transparent = offsetFilter(img, 8, 0, 'transparent');
      const hsb = hsbSplit(255, 0, 0);
      const pass =
        diffStats(img, custom).changedPixels > 0 &&
        centre(high) >= 100 &&
        centre(max) >= centre(img) &&
        centre(min) <= centre(img) &&
        diffStats(img, wrapped).changedPixels > 0 &&
        transparent.data[3] === 0 &&
        hsb.hue === 0 &&
        hsb.saturation === 1;
      return result(
        id,
        pass,
        `custom 5x5/high-pass/max/min/offset modes run; transparent offset alpha 0; red HSB hue ${hsb.hue} sat ${hsb.saturation}`,
      );
    }
    case 'gallery-family': {
      const groups = ['Artistic', 'Brush Strokes', 'Sketch', 'Texture'];
      const counts = groups.map(
        (group) => FILTER_CATALOGUE.filter((entry) => entry.group === group).length,
      );
      const outputs = [cutoutFilter(img, 4), filmGrainFilter(img, 20, 4), colourHalftone(img, 6)];
      const changed = outputs.filter((out) => diffStats(img, out).changedPixels > 0).length;
      return result(
        id,
        counts.every((count) => count > 0) && changed === outputs.length,
        `gallery catalogue counts ${counts.join('/')}; cutout/film-grain/halftone representatives run (rest partial)`,
      );
    }
    case 'smart-filters-fade': {
      const entry = {
        id: 'a',
        filterId: 'gaussian-blur',
        enabled: true,
        blendMode: 'normal' as const,
        opacity: 0.5,
        maskDensity: 1,
        maskFeather: 0,
        params: { radius: 3 },
      };
      const ops = smartFilterStackOps([entry]);
      const added = ops.add({ ...entry, id: 'b', filterId: 'sharpen' });
      const moved = smartFilterStackOps(added).move('b', -1);
      const toggled = smartFilterStackOps(added).toggle('a');
      const removed = smartFilterStackOps(added).remove('a');
      const faded = mixFiltered(img, gaussianBlur(img, 3), 'normal', 0.5);
      const full = mixFiltered(img, gaussianBlur(img, 3), 'normal', 1);
      const masked = mixFiltered(img, gaussianBlur(img, 3), 'multiply', 1, 0);
      const last = repeatLastFilter({ filterId: 'gaussian-blur', params: { radius: 3 } });
      const pass =
        moved[0]?.id === 'b' &&
        toggled[0]?.enabled === false &&
        removed.length === 1 &&
        diffStats(img, faded).meanDelta < diffStats(img, full).meanDelta &&
        diffStats(img, masked).changedPixels === 0 &&
        last?.params.radius === 3;
      return result(
        id,
        pass,
        'stack add/move/toggle/remove; fade 50% delta < full; mask density 0 identity; last filter params retained',
      );
    }
    case 'live-report-preview': {
      const rgb = filterAvailability('rgb', 8);
      const bitmap = filterAvailability('bitmap', 8);
      const cmyk = filterAvailability('cmyk', 8);
      const deep = filterAvailability('rgb', 32);
      const pass =
        rgb.available &&
        !bitmap.available &&
        Boolean(cmyk.reasons.render) &&
        Boolean(deep.reasons.gallery);
      return result(
        id,
        pass,
        `rgb available; bitmap blocked (${bitmap.reasons.all}); cmyk render + 32-bit gallery greyed with reasons`,
      );
    }
    default:
      throw new Error(`unknown filters case: ${id}`);
  }
}

export function verifyFilters() {
  const probes = FILTERS_CASES.map((entry) => filtersProbe(entry.id));
  return {
    total: probes.length,
    passed: probes.filter((probe) => probe.pass).length,
    probes,
  };
}
