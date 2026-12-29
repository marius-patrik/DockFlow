import { omitUndefined } from '@dockflow/client/lib/omit-undefined';
import type { RawPreset, RawProfile, RawSettings, WhiteBalancePreset } from './image-raw';
import { luma } from './image-raw';

/** Camera Raw presets, clipping indicators and XMP sidecar settings
 * (image slice 7). Built-in presets ship as data; user presets/snapshots
 * persist on the document record. */

/** Clipping indicators + histogram summary for the develop workspace. */
export function clippingStats(data: Buffer): {
  shadowClippedPct: number;
  highlightClippedPct: number;
  meanLuminance: number;
} {
  let shadow = 0;
  let highlight = 0;
  let sum = 0;
  let count = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (!data[i + 3]) continue;
    const lum = luma(data[i]!, data[i + 1]!, data[i + 2]!);
    if (lum <= 2) shadow++;
    if (lum >= 253) highlight++;
    sum += lum;
    count++;
  }
  return {
    shadowClippedPct: count ? (shadow / count) * 100 : 0,
    highlightClippedPct: count ? (highlight / count) * 100 : 0,
    meanLuminance: count ? sum / count : 0,
  };
}

export const BUILTIN_RAW_PRESETS: RawPreset[] = [
  {
    id: 'builtin-auto',
    name: 'Auto tone',
    builtin: true,
    settings: {
      exposure: 0.3,
      contrast: 15,
      highlights: -30,
      shadows: 35,
      whites: 10,
      blacks: -10,
      vibrance: 20,
    },
  },
  {
    id: 'builtin-punch',
    name: 'Punch',
    builtin: true,
    settings: {
      profile: 'vivid',
      contrast: 25,
      clarity: 30,
      texture: 15,
      vibrance: 30,
      saturation: 5,
    },
  },
  {
    id: 'builtin-soft-portrait',
    name: 'Soft portrait',
    builtin: true,
    settings: {
      profile: 'portrait',
      contrast: -10,
      highlights: -20,
      shadows: 25,
      texture: -20,
      clarity: -15,
      vibrance: 10,
    },
  },
  {
    id: 'builtin-mono',
    name: 'Monochrome',
    builtin: true,
    settings: {
      profile: 'monochrome',
      contrast: 20,
      clarity: 25,
      effects: { grainAmount: 25, grainSize: 30 },
    },
  },
  {
    id: 'builtin-landscape',
    name: 'Landscape',
    builtin: true,
    settings: {
      profile: 'landscape',
      dehaze: 30,
      clarity: 35,
      texture: 25,
      vibrance: 35,
      highlights: -40,
      shadows: 20,
    },
  },
  {
    id: 'builtin-flat-log',
    name: 'Flat / log',
    builtin: true,
    settings: { profile: 'flat', contrast: -30, highlights: -50, shadows: 50, saturation: -20 },
  },
  {
    id: 'builtin-warm',
    name: 'Warm',
    builtin: true,
    settings: {
      whiteBalance: 'custom',
      temperature: 6800,
      tint: 8,
      vibrance: 15,
      grading: { highlights: { hue: 45, saturation: 18 }, shadows: { hue: 220, saturation: 10 } },
    },
  },
  {
    id: 'builtin-cool',
    name: 'Cool',
    builtin: true,
    settings: {
      whiteBalance: 'custom',
      temperature: 4200,
      tint: -6,
      clarity: 15,
      grading: { shadows: { hue: 215, saturation: 22 } },
    },
  },
];

/** XMP sidecar serialise/parse for the core develop settings (crs: namespace). */
export function settingsToXmp(s: RawSettings): string {
  const attrs: [string, string | number | undefined][] = [
    ['WhiteBalance', s.whiteBalance === 'custom' ? 'Custom' : s.whiteBalance],
    ['Temperature', s.temperature],
    ['Tint', s.tint],
    ['Exposure2012', s.exposure],
    ['Contrast2012', s.contrast],
    ['Highlights2012', s.highlights],
    ['Shadows2012', s.shadows],
    ['Whites2012', s.whites],
    ['Blacks2012', s.blacks],
    ['Texture', s.texture],
    ['Clarity2012', s.clarity],
    ['Dehaze', s.dehaze],
    ['Vibrance', s.vibrance],
    ['Saturation', s.saturation],
    ['Sharpness', s.detail?.sharpenAmount],
    ['LuminanceSmoothing', s.detail?.noiseLuminance],
    ['ColorNoiseReduction', s.detail?.noiseColor],
    ['LensProfileEnable', s.optics?.chromaticAberration ? 1 : undefined],
    ['PostCropVignetteAmount', s.effects?.vignetteAmount],
    ['GrainAmount', s.effects?.grainAmount],
    ['CameraProfile', s.profile],
  ];
  const body = attrs
    .filter(([, v]) => v !== undefined)
    .map(([k, v]) => `   crs:${k}="${String(v).replaceAll('"', '&quot;')}"`)
    .join('\n');
  return `<x:xmpmeta xmlns:x="adobe:ns:meta/">\n <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">\n  <rdf:Description rdf:about="" xmlns:crs="http://ns.adobe.com/camera-raw-settings/1.0/"\n${body}/>\n </rdf:RDF>\n</x:xmpmeta>\n`;
}
export function parseXmpSettings(xmp: string): RawSettings {
  const num = (key: string) => {
    const m = xmp.match(new RegExp(`crs:${key}="([+-]?[\\d.]+)"`));
    return m ? Number(m[1]) : undefined;
  };
  const wb = xmp.match(/crs:WhiteBalance="([^"]+)"/)?.[1]?.toLowerCase();
  const profile = xmp.match(/crs:CameraProfile="([^"]+)"/)?.[1]?.toLowerCase();
  return {
    whiteBalance: (wb === 'custom' ? 'custom' : wb) as WhiteBalancePreset | undefined,
    temperature: num('Temperature'),
    tint: num('Tint'),
    exposure: num('Exposure2012') ?? num('Exposure'),
    contrast: num('Contrast2012') ?? num('Contrast'),
    highlights: num('Highlights2012'),
    shadows: num('Shadows2012'),
    whites: num('Whites2012'),
    blacks: num('Blacks2012'),
    texture: num('Texture'),
    clarity: num('Clarity2012'),
    dehaze: num('Dehaze'),
    vibrance: num('Vibrance'),
    saturation: num('Saturation'),
    detail: omitUndefined({
      sharpenAmount: num('Sharpness'),
      noiseLuminance: num('LuminanceSmoothing'),
      noiseColor: num('ColorNoiseReduction'),
    }),
    effects: omitUndefined({
      vignetteAmount: num('PostCropVignetteAmount'),
      grainAmount: num('GrainAmount'),
    }),
    profile: profile as RawProfile | undefined,
  };
}
