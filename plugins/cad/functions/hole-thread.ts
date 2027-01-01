/**
 * Hole + thread depth engine (Fusion parity §4, slice 28; contract
 * .agents/requirements/cad-hole-thread.md). Pure catalogue + resolution shared
 * by the panel, the cad.holeThread.* procedures (auto-MCP) and the
 * recompute stamping that feeds the OCCT kernel. Units are mm.
 */

import type { CadThreadSpec } from './cad-types';

export type { CadThreadSpec };
export type CadThreadStandard = CadThreadSpec['standard'];
export type CadHoleFit = 'none' | 'clearance' | 'tapped' | 'threaded';
export type CadHoleDepthType = 'distance' | 'through-all' | 'to-object';

export interface CadThreadSize {
  size: string;
  /** Major (nominal) diameter, mm. */
  nominal: number;
  /** Pitch, mm (25.4 / TPI for inch standards). */
  pitch: number;
  tapDrill: number;
  clearance: { close: number; normal: number; free: number };
}

const iso = (
  size: string,
  nominal: number,
  pitch: number,
  close: number,
  normal: number,
  free: number,
): CadThreadSize => ({
  size,
  nominal,
  pitch,
  tapDrill: nominal - pitch,
  clearance: { close, normal, free },
});

const inch = (size: string, nominalIn: number, tpi: number): CadThreadSize => {
  const nominal = nominalIn * 25.4;
  const pitch = 25.4 / tpi;
  return {
    size,
    nominal,
    pitch,
    tapDrill: nominal - pitch,
    clearance: { close: nominal * 1.05, normal: nominal * 1.1, free: nominal * 1.16 },
  };
};

const pipe = (size: string, nominal: number, tpi: number): CadThreadSize => {
  const pitch = 25.4 / tpi;
  return {
    size,
    nominal,
    pitch,
    tapDrill: nominal - pitch,
    clearance: { close: nominal * 1.03, normal: nominal * 1.06, free: nominal * 1.1 },
  };
};

export const THREAD_CATALOGUE: Record<CadThreadStandard, CadThreadSize[]> = {
  'iso-metric': [
    iso('M2', 2, 0.4, 2.2, 2.4, 2.6),
    iso('M2.5', 2.5, 0.45, 2.7, 2.9, 3.1),
    iso('M3', 3, 0.5, 3.2, 3.4, 3.6),
    iso('M4', 4, 0.7, 4.3, 4.5, 4.8),
    iso('M5', 5, 0.8, 5.3, 5.5, 5.8),
    iso('M6', 6, 1, 6.4, 6.6, 7),
    iso('M8', 8, 1.25, 8.4, 9, 10),
    iso('M10', 10, 1.5, 10.5, 11, 12),
    iso('M12', 12, 1.75, 13, 13.5, 14.5),
    iso('M16', 16, 2, 17, 17.5, 18.5),
    iso('M20', 20, 2.5, 21, 22, 23),
    iso('M24', 24, 3, 25, 26, 27),
  ],
  unc: [
    inch('#8-32', 0.164, 32),
    inch('#10-24', 0.19, 24),
    inch('1/4-20', 0.25, 20),
    inch('5/16-18', 0.3125, 18),
    inch('3/8-16', 0.375, 16),
    inch('1/2-13', 0.5, 13),
    inch('5/8-11', 0.625, 11),
    inch('3/4-10', 0.75, 10),
  ],
  unf: [
    inch('#10-32', 0.19, 32),
    inch('1/4-28', 0.25, 28),
    inch('5/16-24', 0.3125, 24),
    inch('3/8-24', 0.375, 24),
    inch('1/2-20', 0.5, 20),
    inch('5/8-18', 0.625, 18),
    inch('3/4-16', 0.75, 16),
  ],
  bsp: [
    pipe('G1/8', 9.728, 28),
    pipe('G1/4', 13.157, 19),
    pipe('G3/8', 16.662, 19),
    pipe('G1/2', 20.955, 14),
    pipe('G3/4', 26.441, 14),
    pipe('G1', 33.249, 11),
  ],
  npt: [
    pipe('1/8 NPT', 10.287, 27),
    pipe('1/4 NPT', 13.616, 18),
    pipe('3/8 NPT', 17.055, 18),
    pipe('1/2 NPT', 21.336, 14),
    pipe('3/4 NPT', 26.67, 14),
    pipe('1 NPT', 33.401, 11.5),
  ],
};

export const THREAD_CLASSES: Record<CadThreadStandard, string[]> = {
  'iso-metric': ['4H', '5H', '6H', '7H', '8H', '4g', '6e', '6f', '6g', '6h', '8g'],
  unc: ['1B', '2B', '3B', '1A', '2A', '3A'],
  unf: ['1B', '2B', '3B', '1A', '2A', '3A'],
  bsp: ['A', 'B'],
  npt: ['standard'],
};

const round3 = (v: number) => Math.round(v * 1000) / 1000 + 0;

export interface ResolvedThread {
  spec: Required<Pick<CadThreadSpec, 'standard' | 'size'>> & CadThreadSpec;
  nominal: number;
  pitch: number;
  /** Internal-thread minor diameter (basic profile). */
  minor: number;
  tapDrill: number;
  clearance: { close: number; normal: number; free: number };
  tapered: boolean;
  warnings: string[];
}

/** Junk-tolerant thread lookup; unknown size falls back to the
 * standard's first size with a warning, never throws. */
export function resolveThread(spec: Partial<CadThreadSpec> | undefined): ResolvedThread {
  const warnings: string[] = [];
  const standard: CadThreadStandard =
    spec?.standard && spec.standard in THREAD_CATALOGUE ? spec.standard : 'iso-metric';
  if (spec?.standard && spec.standard !== standard) {
    warnings.push(`unknown thread standard ${String(spec.standard)}, using iso-metric`);
  }
  const sizes = THREAD_CATALOGUE[standard];
  const wanted = typeof spec?.size === 'string' ? spec.size.trim() : '';
  const found =
    sizes.find((s) => s.size.toLowerCase() === wanted.toLowerCase()) ??
    sizes.find(
      (s) => s.size.toLowerCase().replace(/\s+/g, '') === wanted.toLowerCase().replace(/\s+/g, ''),
    );
  if (!found && wanted)
    warnings.push(`unknown ${standard} size ${wanted}, using ${sizes[0]?.size}`);
  const entry = found ?? sizes[0];
  if (!entry) throw new Error('empty thread catalogue');
  const cls = spec?.class?.trim();
  if (cls && !THREAD_CLASSES[standard].includes(cls)) {
    warnings.push(
      `class ${cls} is not a ${standard} class (${THREAD_CLASSES[standard].join(', ')})`,
    );
  }
  return {
    spec: {
      standard,
      size: entry.size,
      class: cls || undefined,
      handedness: spec?.handedness === 'left' ? 'left' : 'right',
      modelled: spec?.modelled === true,
    },
    nominal: entry.nominal,
    pitch: round3(entry.pitch),
    minor: round3(entry.nominal - 1.0825 * entry.pitch),
    tapDrill: round3(entry.tapDrill),
    clearance: {
      close: round3(entry.clearance.close),
      normal: round3(entry.clearance.normal),
      free: round3(entry.clearance.free),
    },
    tapered: standard === 'npt',
    warnings,
  };
}

/** Drawing callout, e.g. `M6×1.0-6H`, `1/4-20 UNC-2B LH`, `G1/4`, `1/4-18 NPT`. */
export function threadCallout(
  spec: Partial<CadThreadSpec> | undefined,
  opts?: { depth?: number | undefined; internal?: boolean | undefined },
): string {
  const r = resolveThread(spec);
  const { standard, size } = r.spec;
  const cls =
    r.spec.class ??
    (standard === 'iso-metric'
      ? opts?.internal === false
        ? '6g'
        : '6H'
      : standard === 'unc' || standard === 'unf'
        ? opts?.internal === false
          ? '2A'
          : '2B'
        : undefined);
  let base: string;
  if (standard === 'iso-metric')
    base = `${size}×${r.pitch.toFixed(r.pitch < 1 ? 2 : 1)}${cls ? `-${cls}` : ''}`;
  else if (standard === 'unc' || standard === 'unf')
    base = `${size} ${standard.toUpperCase()}${cls ? `-${cls}` : ''}`;
  else base = size;
  if (r.spec.handedness === 'left') base += ' LH';
  if (opts?.depth && opts.depth > 0) base += ` ↧${round3(opts.depth)}`;
  return base;
}

export interface HolePlanInput {
  position: [number, number];
  diameter: number;
  depth: number;
  throughAll?: boolean | undefined;
  fit?: CadHoleFit | undefined;
  clearanceGrade?: 'close' | 'normal' | 'free' | undefined;
  thread?: CadThreadSpec | undefined;
  depthType?: CadHoleDepthType | undefined;
  targetZ?: number | undefined;
  placements?: Array<[number, number]> | undefined;
  concentric?: { centre: [number, number]; radius: number; count: number } | undefined;
}

export interface HolePlan {
  centres: Array<[number, number]>;
  /** Effective cut diameter after fit resolution. */
  diameter: number;
  depthType: CadHoleDepthType;
  callout?: string | undefined;
  thread?: ResolvedThread | undefined;
  warnings: string[];
}

/** Resolve a hole feature into centres + cut diameter + depth type. */
export function resolveHolePlan(hole: HolePlanInput): HolePlan {
  const warnings: string[] = [];
  const fit: CadHoleFit = hole.fit ?? 'none';
  let diameter = hole.diameter;
  let thread: ResolvedThread | undefined;
  if (fit !== 'none') {
    thread = resolveThread(hole.thread);
    warnings.push(...thread.warnings);
    if (fit === 'clearance') diameter = thread.clearance[hole.clearanceGrade ?? 'normal'];
    else if (fit === 'tapped') diameter = thread.tapDrill;
    else diameter = thread.minor;
  }
  if (!(diameter > 0)) {
    warnings.push('hole diameter must be positive, using 1');
    diameter = 1;
  }
  const centres: Array<[number, number]> = [hole.position];
  for (const p of hole.placements ?? []) {
    if (Array.isArray(p) && p.every((v) => Number.isFinite(v))) centres.push([p[0], p[1]]);
    else warnings.push('dropped a non-finite placement centre');
  }
  if (hole.concentric) {
    const { centre, radius, count } = hole.concentric;
    const n = Math.max(1, Math.min(64, Math.floor(count) || 1));
    if (!(radius > 0)) warnings.push('concentric radius must be positive');
    else {
      centres.length = 0;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        centres.push([
          round3(centre[0] + radius * Math.cos(a)),
          round3(centre[1] + radius * Math.sin(a)),
        ]);
      }
    }
  }
  const depthType: CadHoleDepthType =
    hole.depthType ?? (hole.throughAll ? 'through-all' : 'distance');
  if (depthType === 'to-object' && !Number.isFinite(hole.targetZ)) {
    warnings.push('to-object depth needs targetZ; falling back to distance');
  }
  return {
    centres,
    diameter: round3(diameter),
    depthType: depthType === 'to-object' && !Number.isFinite(hole.targetZ) ? 'distance' : depthType,
    callout: thread ? threadCallout(thread.spec, { depth: hole.depth }) : undefined,
    thread,
    warnings,
  };
}

export function holeThreadCatalogue() {
  return {
    standards: (Object.keys(THREAD_CATALOGUE) as CadThreadStandard[]).map((standard) => ({
      standard,
      classes: THREAD_CLASSES[standard],
      sizes: THREAD_CATALOGUE[standard].map((s) => ({
        size: s.size,
        nominal: s.nominal,
        pitch: round3(s.pitch),
        tapDrill: round3(s.tapDrill),
        clearance: s.clearance,
      })),
    })),
    fits: ['none', 'clearance', 'tapped', 'threaded'] as CadHoleFit[],
    depthTypes: ['distance', 'through-all', 'to-object'] as CadHoleDepthType[],
    placements: ['face-point', 'sketch-points', 'concentric'],
    threadModes: ['cosmetic', 'modelled'],
    status: [
      {
        feature: 'NPT taper',
        note: 'Callout carries the taper; modelled geometry uses the straight minor diameter.',
      },
      {
        feature: 'Thread class allowance',
        note: 'Class is validated and called out; modelled profile is basic-profile, no allowance offset.',
      },
      {
        feature: 'Face-point placement',
        note: 'Numeric XY on the top plane; click-to-place on arbitrary faces is pending.',
      },
    ],
  };
}
