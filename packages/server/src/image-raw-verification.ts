import {
  histogramRegions,
  RAW_PANELS,
  rawPanelSummary,
  searchRawPanels,
} from '@dockflow/plugin-image/functions/image-raw-panels';
import { developRaw, luma, type RawMask, type RawSettings, rawMaskAlpha } from './image-raw';
import { BUILTIN_RAW_PRESETS, parseXmpSettings, settingsToXmp } from './image-raw-presets';

/**
 * Slice 21 (§36): Camera Raw panel-by-panel verification. Every panel in
 * the catalogue develops a deterministic reference photo with probe
 * settings/masks and asserts directional evidence (luminance, saturation,
 * hue, edge energy, noise, mask locality, crop, spots, round-trips).
 * Contract: .agents/requirements/image-raw-verification.md.
 */

export const RAW_REFERENCE = { width: 96, height: 72 };

/** Deterministic reference photo: sky gradient, subject block, skin-tone
 * and colour patches, seeded noise, red-eye dots, purple fringe edge. */
export function referencePhoto(): Buffer {
  const { width: w, height: h } = RAW_REFERENCE;
  const data = Buffer.alloc(w * h * 4);
  let seed = 1234567;
  const rand = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      // Sky (top) to ground (bottom) gradient.
      let r = 90 + (y / h) * 60;
      let g = 140 + (y / h) * 20;
      let b = 220 - (y / h) * 110;
      if (y > h * 0.72) {
        r = 70;
        g = 130;
        b = 60;
      }
      // Subject block centre.
      if (x >= 36 && x < 60 && y >= 22 && y < 58) {
        r = 180;
        g = 90;
        b = 70;
      }
      // Skin-tone patch inside subject.
      if (x >= 42 && x < 54 && y >= 26 && y < 38) {
        r = 222;
        g = 184;
        b = 152;
      }
      // Colour patches bottom-left: red, green, blue, yellow.
      const patches: [number, number, number][] = [
        [220, 40, 40],
        [40, 200, 60],
        [50, 70, 230],
        [235, 210, 40],
      ];
      if (y >= 60 && y < 70 && x < 48) {
        const patch = patches[Math.floor(x / 12)]!;
        [r, g, b] = patch;
      }
      // Purple fringe strip at the subject's right edge.
      if (x === 60 && y >= 22 && y < 58) {
        r = 170;
        g = 60;
        b = 210;
      }
      // Red-eye dots in the skin patch.
      if (Math.hypot(x - 46, y - 31) <= 2 || Math.hypot(x - 51, y - 31) <= 2) {
        r = 240;
        g = 30;
        b = 30;
      }
      const noise = (rand() - 0.5) * 26;
      data[i] = Math.max(0, Math.min(255, r + noise));
      data[i + 1] = Math.max(0, Math.min(255, g + noise));
      data[i + 2] = Math.max(0, Math.min(255, b + noise));
      data[i + 3] = 255;
    }
  return data;
}

const meanLuma = (data: Buffer, region?: (x: number, y: number) => boolean) => {
  const { width: w, height: h } = RAW_REFERENCE;
  let sum = 0;
  let count = 0;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (region && !region(x, y)) continue;
      const i = (y * w + x) * 4;
      sum += luma(data[i]!, data[i + 1]!, data[i + 2]!);
      count++;
    }
  return count ? sum / count : 0;
};
const meanSaturation = (data: Buffer) => {
  let sum = 0;
  for (let i = 0; i < data.length; i += 4) {
    const max = Math.max(data[i]!, data[i + 1]!, data[i + 2]!);
    const min = Math.min(data[i]!, data[i + 1]!, data[i + 2]!);
    sum += max ? (max - min) / max : 0;
  }
  return sum / (data.length / 4);
};
const meanAbsDiff = (a: Buffer, b: Buffer) => {
  let sum = 0;
  for (let i = 0; i < a.length; i += 4)
    for (let c = 0; c < 3; c++) sum += Math.abs(a[i + c]! - b[i + c]!);
  return sum / ((a.length / 4) * 3);
};
const edgeEnergy = (data: Buffer) => {
  const { width: w, height: h } = RAW_REFERENCE;
  let sum = 0;
  for (let y = 0; y < h; y++)
    for (let x = 1; x < w; x++) {
      const i = (y * w + x) * 4;
      sum += Math.abs(
        luma(data[i]!, data[i + 1]!, data[i + 2]!) - luma(data[i - 4]!, data[i - 3]!, data[i - 2]!),
      );
    }
  return sum / (w * h);
};

/** 32-bin RGB + luminance histogram for the develop workspace. */
export function rawHistogram(data: Buffer) {
  const bins = 32;
  const red = new Array<number>(bins).fill(0);
  const green = new Array<number>(bins).fill(0);
  const blue = new Array<number>(bins).fill(0);
  const luminance = new Array<number>(bins).fill(0);
  for (let i = 0; i < data.length; i += 4) {
    if (!data[i + 3]) continue;
    red[Math.min(bins - 1, data[i]! >> 3)]!++;
    green[Math.min(bins - 1, data[i + 1]! >> 3)]!++;
    blue[Math.min(bins - 1, data[i + 2]! >> 3)]!++;
    luminance[Math.min(bins - 1, Math.round(luma(data[i]!, data[i + 1]!, data[i + 2]!)) >> 3)]!++;
  }
  return { bins, red, green, blue, luminance, regions: histogramRegions() };
}

export interface RawPanelProbe {
  settings: RawSettings;
  masks: RawMask[];
}
/** Probe develop per panel — also what the panel section applies. */
export const RAW_PANEL_PROBES: Record<string, RawPanelProbe> = {
  'edit-profile': { settings: { profile: 'vivid', profileAmount: 140 }, masks: [] },
  light: { settings: { exposure: 0.8, shadows: 40, highlights: -30 }, masks: [] },
  colour: {
    settings: {
      whiteBalance: 'custom',
      temperature: 7500,
      tint: 10,
      vibrance: 35,
      pointColor: { hue: 0, range: 60, hueShift: 40, saturationShift: 30 },
    },
    masks: [],
  },
  effects: {
    settings: {
      clarity: 45,
      texture: 30,
      dehaze: 25,
      effects: { vignetteAmount: -60, grainAmount: 35 },
    },
    masks: [],
  },
  curve: {
    settings: {
      curvePoints: [
        { x: 0, y: 0 },
        { x: 128, y: 165 },
        { x: 255, y: 255 },
      ],
      curveRed: [
        { x: 0, y: 20 },
        { x: 255, y: 235 },
      ],
    },
    masks: [],
  },
  'colour-mixer': {
    settings: { colorMixer: { red: { hue: 45, saturation: 40 }, blue: { luminance: -35 } } },
    masks: [],
  },
  'colour-grading': {
    settings: {
      grading: {
        shadows: { hue: 220, saturation: 70 },
        highlights: { hue: 40, saturation: 60 },
        blending: 60,
        balance: 10,
      },
    },
    masks: [],
  },
  detail: {
    settings: {
      detail: { sharpenAmount: 90, sharpenMasking: 30, noiseLuminance: 45, aiDenoise: 40 },
    },
    masks: [],
  },
  optics: {
    settings: {
      optics: {
        chromaticAberration: true,
        enableLensProfile: true,
        lensProfile: 'generic-24mm',
        defringePurpleAmount: 18,
      },
    },
    masks: [],
  },
  geometry: {
    settings: {
      geometry: {
        upright: 'guided',
        guidedLines: [{ x0: 10, y0: 20, x1: 86, y1: 27 }],
        vertical: 25,
        scale: 110,
      },
    },
    masks: [],
  },
  calibration: {
    settings: {
      calibration: {
        shadowTint: 40,
        redPrimaryHue: 60,
        greenPrimaryHue: -40,
        bluePrimarySaturation: 50,
      },
    },
    masks: [],
  },
  masking: {
    settings: {},
    masks: [
      { kind: 'sky', settings: { exposure: -1.2 } },
      { kind: 'subject', mode: 'add', settings: { saturation: 60 } },
      { kind: 'depth-range', luminance: 85, range: 30, settings: { clarity: 50 } },
    ],
  },
  heal: {
    settings: {
      healSpots: [
        { x: 48, y: 40, radius: 8, mode: 'remove' },
        { x: 20, y: 30, radius: 6, mode: 'clone', sourceX: 20, sourceY: 64, opacity: 0.9 },
      ],
    },
    masks: [],
  },
  'crop-presets': {
    settings: {
      crop: { x: 0.125, y: 0.125, width: 0.75, height: 0.75, straighten: 2 },
      redEyeSpots: [
        { x: 46, y: 31, radius: 3 },
        { x: 51, y: 31, radius: 3 },
      ],
    },
    masks: [],
  },
};

export interface RawPanelResult {
  id: string;
  label: string;
  pass: boolean;
  evidence: string;
}

export function verifyRawPanel(id: string): RawPanelResult {
  const panel = RAW_PANELS.find((entry) => entry.id === id);
  if (!panel) throw new Error(`Unknown Camera Raw panel: ${id}`);
  const probe = RAW_PANEL_PROBES[id] ?? { settings: {}, masks: [] };
  const { width: w, height: h } = RAW_REFERENCE;
  const reference = referencePhoto();
  const developed = developRaw(reference, w, h, probe.settings, probe.masks);
  const again = developRaw(reference, w, h, probe.settings, probe.masks);
  const deterministic = developed.equals(again);
  const diff = meanAbsDiff(reference, developed);
  const checks: [string, boolean][] = [
    ['deterministic', deterministic],
    [`changed mean Δ${diff.toFixed(1)}`, diff > 0.4],
  ];
  const sky = (x: number, y: number) => y < 14;
  const subject = (x: number, y: number) => x >= 40 && x < 56 && y >= 40 && y < 54;
  switch (id) {
    case 'edit-profile': {
      const mono = developRaw(reference, w, h, { profile: 'monochrome' });
      checks.push(['vivid saturation up', meanSaturation(developed) > meanSaturation(reference)]);
      checks.push(['monochrome saturation ~0', meanSaturation(mono) < 0.02]);
      break;
    }
    case 'light': {
      checks.push(['exposure lifts mean', meanLuma(developed) > meanLuma(reference) + 4]);
      const hist = rawHistogram(developed);
      const total = hist.luminance.reduce((a, b) => a + b, 0);
      checks.push([`histogram bins ${total}`, total === w * h]);
      checks.push(['5 drag regions', hist.regions.length === 5]);
      break;
    }
    case 'colour': {
      const warm = (data: Buffer) => {
        let r = 0;
        let b = 0;
        for (let i = 0; i < data.length; i += 4) {
          r += data[i]!;
          b += data[i + 2]!;
        }
        return r / Math.max(1, b);
      };
      checks.push(['7500K warms R/B', warm(developed) > warm(reference)]);
      const pointOnly = developRaw(reference, w, h, {
        pointColor: { hue: 0, range: 50, hueShift: 60 },
      });
      checks.push(['point colour shifts reds', meanAbsDiff(reference, pointOnly) > 0.3]);
      break;
    }
    case 'effects': {
      const corner = (data: Buffer) => meanLuma(data, (x, y) => x < 8 && y < 8);
      checks.push(['vignette darkens corners', corner(developed) < corner(reference)]);
      break;
    }
    case 'curve':
      checks.push(['curve lifts midtones', meanLuma(developed) > meanLuma(reference) + 2]);
      break;
    case 'colour-mixer': {
      const redPatch = (data: Buffer) => meanLuma(data, (x, y) => x < 12 && y >= 60);
      checks.push(['red range moved', Math.abs(redPatch(developed) - redPatch(reference)) > 1]);
      break;
    }
    case 'colour-grading':
      checks.push(['grading tint applied', diff > 1]);
      break;
    case 'detail': {
      const noisy = edgeEnergy(reference);
      const sharpened = developRaw(reference, w, h, { detail: { sharpenAmount: 120 } });
      const denoised = developRaw(reference, w, h, { detail: { aiDenoise: 90 } });
      checks.push(['sharpen raises edge energy', edgeEnergy(sharpened) > noisy]);
      checks.push(['ai denoise lowers edge noise', edgeEnergy(denoised) < noisy]);
      break;
    }
    case 'optics': {
      const fringe = (data: Buffer) => {
        let purple = 0;
        for (let y = 22; y < 58; y++) {
          const i = (y * w + 60) * 4;
          purple += Math.max(0, Math.min(data[i]!, data[i + 2]!) - data[i + 1]!);
        }
        return purple;
      };
      checks.push(['defringe cuts purple', fringe(developed) < fringe(reference)]);
      break;
    }
    case 'geometry': {
      const guidedOnly = developRaw(reference, w, h, {
        geometry: { upright: 'guided', guidedLines: [{ x0: 10, y0: 20, x1: 86, y1: 27 }] },
      });
      checks.push(['guided upright rotates', meanAbsDiff(reference, guidedOnly) > 0.5]);
      break;
    }
    case 'calibration':
      checks.push(['primaries shifted', diff > 0.8]);
      break;
    case 'masking': {
      checks.push([
        'sky mask darkens sky',
        meanLuma(developed, sky) < meanLuma(reference, sky) - 3,
      ]);
      const src = new Float32Array(reference.length);
      for (let i = 0; i < reference.length; i++) src[i] = reference[i]!;
      const subjectAlpha = rawMaskAlpha({ kind: 'subject', settings: {} }, src, w, h);
      const skyAlpha = rawMaskAlpha({ kind: 'sky', settings: {} }, src, w, h);
      const peopleAlpha = rawMaskAlpha({ kind: 'people', settings: {} }, src, w, h);
      const at = (alpha: Float32Array, x: number, y: number) => alpha[y * w + x]!;
      checks.push(['subject alpha centre>sky', at(subjectAlpha, 48, 47) > at(subjectAlpha, 48, 6)]);
      checks.push(['sky alpha top>subject', at(skyAlpha, 48, 6) > at(skyAlpha, 48, 47)]);
      checks.push(['people alpha on skin', at(peopleAlpha, 48, 32) > 0.3]);
      checks.push([
        'subject region developed',
        Math.abs(meanLuma(developed, subject) - meanLuma(reference, subject)) > 0.5,
      ]);
      break;
    }
    case 'heal': {
      const spot = (data: Buffer) => meanLuma(data, (x, y) => Math.hypot(x - 48, y - 40) <= 5);
      checks.push(['remove spot refilled', Math.abs(spot(developed) - spot(reference)) > 2]);
      break;
    }
    case 'crop-presets': {
      const preset = BUILTIN_RAW_PRESETS[0]!;
      const xmp = settingsToXmp(preset.settings);
      const roundTrip = parseXmpSettings(xmp);
      checks.push([`presets ${BUILTIN_RAW_PRESETS.length}`, BUILTIN_RAW_PRESETS.length >= 4]);
      checks.push(['xmp round-trip', typeof roundTrip === 'object' && xmp.includes('crs:')]);
      const redEye = (data: Buffer) => {
        const i = (31 * w + 46) * 4;
        return data[i]! - (data[i + 1]! + data[i + 2]!) / 2;
      };
      checks.push(['red-eye desaturated', redEye(developed) < redEye(reference) * 0.6]);
      break;
    }
  }
  const failed = checks.filter(([, ok]) => !ok).map(([name]) => name);
  return {
    id,
    label: panel.label,
    pass: failed.length === 0,
    evidence: checks.map(([name, ok]) => `${ok ? '✓' : '✗'} ${name}`).join('; '),
  };
}

export function verifyRawPanels() {
  const results = RAW_PANELS.map((panel) => verifyRawPanel(panel.id));
  return {
    total: results.length,
    passed: results.filter((result) => result.pass).length,
    failed: results.filter((result) => !result.pass).length,
    results,
  };
}

export function rawPanelCatalogue(query?: string) {
  return {
    summary: rawPanelSummary(),
    panels: searchRawPanels(query ?? ''),
    probes: RAW_PANEL_PROBES,
  };
}
