import type {
  CadCamBounds,
  CadCamMachine,
  CadCamMove,
  CadCamOperation,
  CadCamSetup,
  CadCamTool,
} from '../../cad-types';
import { clamp } from './clamp';
import { machine } from './machine';
import { pathLength } from './path-length';
import { samplePath } from './sample-path';
import { tool } from './tool';

export type Pt = [number, number];

export const CAM_TOOL_LIBRARY: CadCamTool[] = [
  tool('em6-flat', '6mm flat end mill', 'flat-endmill', 6, 4, 1),
  tool('em10-flat', '10mm flat end mill', 'flat-endmill', 10, 4, 2),
  tool('em3-flat', '3mm flat end mill', 'flat-endmill', 3, 2, 3),
  tool('em6-ball', '6mm ball end mill', 'ball-endmill', 6, 2, 4, { cornerRadiusMm: 3 }),
  tool('em10-bull', '10mm bull-nose end mill', 'bull-nose', 10, 4, 5, { cornerRadiusMm: 1 }),
  tool('drill5', '5mm drill', 'drill', 5, 2, 6, { angleDeg: 118 }),
  tool('drill85', '8.5mm drill', 'drill', 8.5, 2, 7, { angleDeg: 118 }),
  tool('tap-m6', 'M6 tap', 'tap', 6, 3, 8, { threadPitchMm: 1, material: 'hss' }),
  tool('tap-m10', 'M10 tap', 'tap', 10, 4, 9, { threadPitchMm: 1.5, material: 'hss' }),
  tool('chamfer90', '90° chamfer mill', 'chamfer', 10, 2, 10, { angleDeg: 90 }),
  tool('vbit60', '60° V-bit', 'v-bit', 12.7, 1, 11, { angleDeg: 60 }),
  tool('turn-cnmg', 'CNMG turning tool', 'turning', 12, 1, 12, { cornerRadiusMm: 0.8 }),
  tool('bore12', '12mm boring bar', 'boring-bar', 12, 1, 13, { cornerRadiusMm: 0.4 }),
];

export const CAM_MACHINES: [CadCamMachine, ...CadCamMachine[]] = [
  machine('mill-3axis', 'Generic 3-axis mill', 'mill', 3, [600, 400, 400], 12000, 8000, 'fanuc'),
  machine('haas-vf2', 'Haas VF-2 class mill', 'mill', 3, [762, 406, 508], 8100, 12700, 'haas'),
  machine('grbl-router', 'GRBL CNC router', 'mill', 3, [800, 800, 120], 24000, 5000, 'grbl'),
  machine('marlin-printer-mill', 'Marlin mill', 'mill', 3, [300, 300, 100], 10000, 3000, 'marlin'),
  machine(
    'mazak-millturn',
    'Mazak mill-turn',
    'mill-turn',
    5,
    [500, 500, 500],
    12000,
    10000,
    'mazak',
  ),
  machine('lathe-2axis', 'Generic 2-axis lathe', 'turn', 3, [300, 200, 200], 4000, 5000, 'fanuc'),
];

/** Cutting-data presets: surface speed + chip load per workpiece group. */
export type CamMaterialGroup =
  'aluminium' | 'brass' | 'steel' | 'stainless' | 'titanium' | 'plastic' | 'wood';

export const CAM_CUTTING_PRESETS: Record<
  CamMaterialGroup,
  { surfaceSpeedMMin: number; chipLoadMm: number; drillFeedPerRevMm: number }
> = {
  aluminium: { surfaceSpeedMMin: 300, chipLoadMm: 0.05, drillFeedPerRevMm: 0.15 },
  brass: { surfaceSpeedMMin: 180, chipLoadMm: 0.04, drillFeedPerRevMm: 0.12 },
  steel: { surfaceSpeedMMin: 120, chipLoadMm: 0.03, drillFeedPerRevMm: 0.1 },
  stainless: { surfaceSpeedMMin: 80, chipLoadMm: 0.025, drillFeedPerRevMm: 0.08 },
  titanium: { surfaceSpeedMMin: 50, chipLoadMm: 0.02, drillFeedPerRevMm: 0.06 },
  plastic: { surfaceSpeedMMin: 250, chipLoadMm: 0.06, drillFeedPerRevMm: 0.2 },
  wood: { surfaceSpeedMMin: 400, chipLoadMm: 0.1, drillFeedPerRevMm: 0.3 },
};

export interface GenContext {
  setup: CadCamSetup;
  stock: CadCamBounds;
  machine: CadCamMachine;
  tools: CadCamTool[];
}

export class MoveBuilder {
  moves: CadCamMove[] = [];
  constructor(
    private safeZ: number,
    private feed: number,
    private plungeFeed: number,
  ) {}
  rapid(x: number, y: number, z: number) {
    this.moves.push({ type: 'rapid', x, y, z });
  }
  feedTo(x: number, y: number, z: number, feed = this.feed) {
    this.moves.push({ type: 'feed', x, y, z, feedMmMin: feed });
  }
  plunge(x: number, y: number, z: number) {
    this.moves.push({ type: 'plunge', x, y, z, feedMmMin: this.plungeFeed });
  }
  /** Rapid above, plunge (optionally ramped along +X), ready to cut. */
  enter(x: number, y: number, z: number, rampMm = 0) {
    this.rapid(x, y, this.safeZ);
    this.rapid(x, y, z + 2);
    if (rampMm > 0.5) {
      this.feedTo(x + rampMm, y, z, this.plungeFeed);
      this.feedTo(x, y, z, this.plungeFeed);
    } else this.plunge(x, y, z);
  }
  retract() {
    const last = this.moves[this.moves.length - 1];
    if (last) this.rapid(last.x, last.y, this.safeZ);
  }
  /** Cut a closed/open path at Z, with optional tab lift + trochoid. */
  cutPath(
    points: Pt[],
    z: number,
    options: {
      closed?: boolean | undefined;
      tabs?: CadCamOperation['tabs'] | undefined;
      tabBaseZ?: number | undefined;
      trochoidMm?: number | undefined;
      enterRampMm?: number | undefined;
    } = {},
  ) {
    if (points.length === 0) return;
    const closed = options.closed ?? false;
    const needsSampling = Boolean(options.tabs?.count) || Boolean(options.trochoidMm);
    if (!needsSampling) {
      this.enter(points[0]?.[0] ?? 0, points[0]?.[1] ?? 0, z, options.enterRampMm);
      for (const [x, y] of points.slice(1)) this.feedTo(x, y, z);
      if (closed) this.feedTo(points[0]?.[0] ?? 0, points[0]?.[1] ?? 0, z);
      this.retract();
      return;
    }
    const total = pathLength(points, closed);
    const step = clamp(options.trochoidMm ? options.trochoidMm / 2 : 1, 0.25, 2);
    const samples = samplePath(points, closed, step);
    const tabCentres =
      options.tabs && options.tabs.count > 0
        ? Array.from(
            { length: options.tabs.count },
            (_, i) => ((i + 0.5) / options.tabs!.count) * total,
          )
        : [];
    let first = true;
    for (const sample of samples) {
      let zz = z;
      if (options.tabs && options.tabBaseZ !== undefined) {
        const inTab = tabCentres.some((c) => {
          const d = Math.min(Math.abs(sample.s - c), total - Math.abs(sample.s - c));
          return d <= options.tabs!.widthMm / 2;
        });
        if (inTab) zz = Math.max(z, options.tabBaseZ + options.tabs.heightMm);
      }
      let [x, y] = sample.p;
      if (options.trochoidMm) {
        const amp =
          (options.trochoidMm / 2) * Math.sin((sample.s / options.trochoidMm) * Math.PI * 2);
        x += -sample.dir[1] * amp;
        y += sample.dir[0] * amp;
      }
      if (first) {
        this.enter(x, y, zz, options.enterRampMm);
        first = false;
      } else this.feedTo(x, y, zz);
    }
    if (closed && samples.length > 0) this.feedTo(samples[0]!.p[0], samples[0]!.p[1], z);
    this.retract();
  }
}
