/** Image slice 26 (§41) detail rules — see .agents/plans/image-detail-verification.md. */
import { clampDetail as clamp, type Rgb } from '@dockflow/lib/image/image-detail/catalogue';

/* ---------------- Colour ---------------- */

export interface PaletteEntry extends Rgb {
  count: number;
}

export function sortPalette(
  palette: PaletteEntry[],
  mode: 'hue' | 'luminance' | 'popularity',
): PaletteEntry[] {
  const hue = (c: Rgb) => {
    const r = c.r / 255;
    const g = c.g / 255;
    const b = c.b / 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    if (max === min) return 360; // achromatic sorts last
    const d = max - min;
    const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return (h * 60 + 360) % 360;
  };
  const lum = (c: Rgb) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
  return [...palette].sort((a, b) =>
    mode === 'hue'
      ? hue(a) - hue(b) || lum(b) - lum(a)
      : mode === 'luminance'
        ? lum(b) - lum(a)
        : b.count - a.count,
  );
}

/** Adobe Colour Table: 256 RGB triples, optional count + transparent index. */
export function paletteToAct(palette: Rgb[], transparentIndex?: number): Uint8Array {
  const entries = palette.slice(0, 256);
  const trailer = transparentIndex !== undefined || entries.length < 256;
  const bytes = new Uint8Array(768 + (trailer ? 4 : 0));
  entries.forEach((c, i) => {
    bytes.set([c.r & 255, c.g & 255, c.b & 255], i * 3);
  });
  if (trailer) {
    bytes[768] = (entries.length >> 8) & 255;
    bytes[769] = entries.length & 255;
    const t = transparentIndex ?? 0xffff;
    bytes[770] = (t >> 8) & 255;
    bytes[771] = t & 255;
  }
  return bytes;
}

export function actToPalette(bytes: Uint8Array) {
  if (bytes.length < 768) throw new Error(`.act table needs 768 bytes, got ${bytes.length}`);
  const count = bytes.length >= 772 ? (bytes[768]! << 8) | bytes[769]! : 256;
  const transparentRaw = bytes.length >= 772 ? (bytes[770]! << 8) | bytes[771]! : 0xffff;
  const palette: Rgb[] = [];
  for (let i = 0; i < Math.min(count, 256); i++)
    palette.push({ r: bytes[i * 3]!, g: bytes[i * 3 + 1]!, b: bytes[i * 3 + 2]! });
  return { palette, transparentIndex: transparentRaw === 0xffff ? null : transparentRaw };
}

export interface DuotoneInkSpec {
  color: Rgb;
  curve: { x: number; y: number }[];
}

export const DUOTONE_PRESETS: Record<string, DuotoneInkSpec[]> = {
  monotone: [
    {
      color: { r: 20, g: 20, b: 20 },
      curve: [
        { x: 0, y: 0 },
        { x: 1, y: 1 },
      ],
    },
  ],
  duotone: [
    {
      color: { r: 20, g: 20, b: 20 },
      curve: [
        { x: 0, y: 0 },
        { x: 0.5, y: 0.42 },
        { x: 1, y: 1 },
      ],
    },
    {
      color: { r: 196, g: 132, b: 74 },
      curve: [
        { x: 0, y: 0 },
        { x: 0.5, y: 0.55 },
        { x: 1, y: 0.85 },
      ],
    },
  ],
  tritone: [
    {
      color: { r: 20, g: 20, b: 20 },
      curve: [
        { x: 0, y: 0 },
        { x: 1, y: 1 },
      ],
    },
    {
      color: { r: 90, g: 110, b: 160 },
      curve: [
        { x: 0, y: 0 },
        { x: 0.5, y: 0.5 },
        { x: 1, y: 0.7 },
      ],
    },
    {
      color: { r: 220, g: 190, b: 140 },
      curve: [
        { x: 0, y: 0 },
        { x: 0.5, y: 0.35 },
        { x: 1, y: 0.6 },
      ],
    },
  ],
  quadtone: [
    {
      color: { r: 20, g: 20, b: 20 },
      curve: [
        { x: 0, y: 0 },
        { x: 1, y: 1 },
      ],
    },
    {
      color: { r: 70, g: 90, b: 140 },
      curve: [
        { x: 0, y: 0 },
        { x: 0.5, y: 0.45 },
        { x: 1, y: 0.75 },
      ],
    },
    {
      color: { r: 170, g: 120, b: 80 },
      curve: [
        { x: 0, y: 0 },
        { x: 0.5, y: 0.4 },
        { x: 1, y: 0.65 },
      ],
    },
    {
      color: { r: 235, g: 215, b: 180 },
      curve: [
        { x: 0, y: 0 },
        { x: 0.5, y: 0.3 },
        { x: 1, y: 0.5 },
      ],
    },
  ],
};

export function duotoneInkAmount(curve: { x: number; y: number }[], tone: number): number {
  const pts = [...curve].sort((a, b) => a.x - b.x);
  if (!pts.length) return tone;
  if (tone <= pts[0]!.x) return pts[0]!.y;
  for (let i = 1; i < pts.length; i++) {
    if (tone <= pts[i]!.x) {
      const span = pts[i]!.x - pts[i - 1]!.x || 1;
      const t = (tone - pts[i - 1]!.x) / span;
      return pts[i - 1]!.y + (pts[i]!.y - pts[i - 1]!.y) * t;
    }
  }
  return pts[pts.length - 1]!.y;
}

export function duotoneColor(inks: DuotoneInkSpec[], tone: number): Rgb {
  // Paper white, inks multiply in order (overprint).
  let [r, g, b] = [255, 255, 255];
  for (const ink of inks) {
    const amount = clamp(duotoneInkAmount(ink.curve, tone), 0, 1);
    r *= 1 - amount * (1 - ink.color.r / 255);
    g *= 1 - amount * (1 - ink.color.g / 255);
    b *= 1 - amount * (1 - ink.color.b / 255);
  }
  return { r: Math.round(r), g: Math.round(g), b: Math.round(b) };
}

export function serializeAdoPreset(name: string, inks: DuotoneInkSpec[]): string {
  return JSON.stringify({ format: 'dockflow-ado', version: 1, name, inks }, null, 2);
}

export function parseAdoPreset(text: string): { name: string; inks: DuotoneInkSpec[] } {
  const parsed = JSON.parse(text) as { format?: string; name?: string; inks?: DuotoneInkSpec[] };
  if (parsed.format !== 'dockflow-ado' || !Array.isArray(parsed.inks) || !parsed.inks.length)
    throw new Error('Not a Dockflow duotone (.ado) preset');
  return { name: parsed.name ?? 'Duotone', inks: parsed.inks.slice(0, 4) };
}

export function dotGain(value: number, gainPct: number): number {
  // Midtone-weighted gain: strongest at 50%, none at paper/solid.
  const v = clamp(value, 0, 1);
  return clamp(v + (gainPct / 100) * 4 * v * (1 - v) * 0.5, 0, 1);
}

export interface InkSetup {
  name: string;
  inks: { name: string; color: Rgb; dotGainPct: number }[];
  separation: 'gcr' | 'ucr';
  blackGeneration: number;
  totalInkLimitPct: number;
}

export function serializeInkSetup(setup: InkSetup): string {
  return JSON.stringify({ format: 'dockflow-ink-setup', version: 1, ...setup }, null, 2);
}

export function parseInkSetup(text: string): InkSetup {
  const parsed = JSON.parse(text) as InkSetup & { format?: string };
  if (parsed.format !== 'dockflow-ink-setup' || !Array.isArray(parsed.inks))
    throw new Error('Not a Dockflow ink setup');
  return parsed;
}

export function hdrHistogram(values: number[], bins = 32) {
  const counts = new Array<number>(bins).fill(0);
  let negative = 0;
  let overRange = 0;
  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;
  for (const v of values) {
    if (!Number.isFinite(v)) {
      if (v > 0) overRange++;
      if (v < 0) negative++;
      continue;
    }
    min = Math.min(min, v);
    max = Math.max(max, v);
    if (v < 0) negative++;
    if (v > 1) overRange++;
    // Log2 scale from 2^-8 to 2^4 stops.
    const stops = clamp(Math.log2(Math.max(v, 2 ** -8)), -8, 4);
    const bin = clamp(Math.floor(((stops + 8) / 12) * bins), 0, bins - 1);
    counts[bin]!++;
  }
  return {
    bins: counts,
    negative,
    overRange,
    min: Number.isFinite(min) ? min : 0,
    max: Number.isFinite(max) ? max : 0,
    total: values.length,
  };
}

export function exposurePreview(value: number, exposureEv: number): number {
  // Negative float stays black; infinite highlights clip to white.
  if (!Number.isFinite(value)) return value > 0 ? 255 : 0;
  return Math.round(clamp(value * 2 ** exposureEv, 0, 1) * 255);
}

export type ProofPreset =
  | 'working-cmyk'
  | 'legacy-macintosh-rgb'
  | 'legacy-windows-rgb'
  | 'monitor-rgb'
  | 'internet-srgb'
  | 'protanopia'
  | 'deuteranopia'
  | 'tritanopia'
  | 'achromatopsia';

export const PROOF_PRESETS: { id: ProofPreset; label: string }[] = [
  { id: 'working-cmyk', label: 'Working CMYK' },
  { id: 'legacy-macintosh-rgb', label: 'Legacy Macintosh RGB (gamma 1.8)' },
  { id: 'legacy-windows-rgb', label: 'Legacy Windows RGB (gamma 2.2)' },
  { id: 'monitor-rgb', label: 'Monitor RGB' },
  { id: 'internet-srgb', label: 'Internet Standard sRGB' },
  { id: 'protanopia', label: 'Colour blindness — Protanopia' },
  { id: 'deuteranopia', label: 'Colour blindness — Deuteranopia' },
  { id: 'tritanopia', label: 'Colour blindness — Tritanopia' },
  { id: 'achromatopsia', label: 'Colour blindness — Achromatopsia' },
];

// Machado-style simulation matrices at severity 1.0 (row-major RGB).
const COLOUR_BLIND_MATRICES: Partial<Record<ProofPreset, number[]>> = {
  protanopia: [
    0.152286, 1.052583, -0.204868, 0.114503, 0.786281, 0.099216, -0.003882, -0.048116, 1.051998,
  ],
  deuteranopia: [
    0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.01182, 0.04294, 0.968881,
  ],
  tritanopia: [
    1.255528, -0.076749, -0.178779, -0.078411, 0.930809, 0.147602, 0.004733, 0.691367, 0.3039,
  ],
  achromatopsia: [0.299, 0.587, 0.114, 0.299, 0.587, 0.114, 0.299, 0.587, 0.114],
};

export function proofColor(color: Rgb, preset: ProofPreset): Rgb {
  const matrix = COLOUR_BLIND_MATRICES[preset];
  if (matrix) {
    const apply = (row: number) =>
      Math.round(
        clamp(
          matrix[row * 3]! * color.r +
            matrix[row * 3 + 1]! * color.g +
            matrix[row * 3 + 2]! * color.b,
          0,
          255,
        ),
      );
    return { r: apply(0), g: apply(1), b: apply(2) };
  }
  if (preset === 'legacy-macintosh-rgb' || preset === 'legacy-windows-rgb') {
    const gamma = preset === 'legacy-macintosh-rgb' ? 1.8 / 2.2 : 2.2 / 1.8;
    const map = (v: number) => Math.round(255 * (v / 255) ** gamma);
    return { r: map(color.r), g: map(color.g), b: map(color.b) };
  }
  if (preset === 'working-cmyk') {
    // Device CMYK round-trip desaturates out-of-gamut colour.
    const k = 1 - Math.max(color.r, color.g, color.b) / 255;
    const channel = (v: number) => {
      const c = k >= 1 ? 0 : (1 - v / 255 - k) / (1 - k);
      return Math.round(255 * (1 - Math.min(1, c)) * (1 - k));
    };
    return { r: channel(color.r), g: channel(color.g), b: channel(color.b) };
  }
  return { ...color };
}

export type ProfileAction = 'assign' | 'convert' | 'ask' | 'preserve';

export function profilePolicy(
  mode: 'rgb' | 'cmyk' | 'gray',
  embeddedProfile: string | null,
  workingProfile: string,
  rules: Record<'rgb' | 'cmyk' | 'gray', ProfileAction>,
  exceptions: Record<string, ProfileAction> = {},
) {
  if (!embeddedProfile)
    return {
      action: 'assign' as ProfileAction,
      profile: workingProfile,
      reason: 'No embedded profile; assign working space.',
    };
  if (embeddedProfile === workingProfile)
    return {
      action: 'preserve' as ProfileAction,
      profile: embeddedProfile,
      reason: 'Embedded profile matches working space.',
    };
  const remembered = exceptions[embeddedProfile];
  const action = remembered ?? rules[mode];
  return {
    action,
    profile: action === 'assign' || action === 'preserve' ? embeddedProfile : workingProfile,
    reason: remembered
      ? `Remembered exception for ${embeddedProfile}.`
      : `${mode.toUpperCase()} policy: ${action} on open.`,
  };
}
