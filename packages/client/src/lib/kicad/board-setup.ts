import { DEFAULT_LAYERS } from './board';
import { copper } from './board-setup-copper';

const dielectric = (
  name: string,
  thicknessMm: number,
  material = 'FR4',
  epsilonR = 4.5,
): StackupEntry => ({
  kind: 'dielectric',
  name,
  material,
  thicknessMm,
  epsilonR,
  lossTangent: 0.02,
});

const mask = (name: string): StackupEntry => ({
  kind: 'mask',
  name,
  material: 'Solder mask',
  thicknessMm: 0.01,
  epsilonR: 3.5,
});

function stackupOf(entries: StackupEntry[], finish = 'HASL'): BoardStackup {
  return {
    entries,
    copperFinish: finish,
    maskColour: 'Green',
    silkColour: 'White',
    edgePlating: false,
    castellated: false,
  };
}

export type CopperLayerType = 'signal' | 'power' | 'mixed' | 'jumper';

export type LengthUnit = 'mm' | 'mil' | 'inch';

export interface StackupEntry {
  kind: 'copper' | 'dielectric' | 'mask' | 'silk' | 'paste';
  name: string;
  material?: string | undefined;
  thicknessMm: number;
  epsilonR?: number | undefined;
  lossTangent?: number | undefined;
  colour?: string | undefined;
}

export interface BoardStackup {
  entries: StackupEntry[];
  copperFinish: string;
  maskColour: string;
  silkColour: string;
  edgePlating: boolean;
  castellated: boolean;
}

export interface NetClass {
  name: string;
  clearance: number;
  trackWidth: number;
  viaDiameter: number;
  viaDrill: number;
  diffPairWidth: number;
  diffPairGap: number;
  colour?: string | undefined;
  /** Slice 36 net-class visibility; absent = visible. */
  visible?: boolean | undefined;
  priority: number;
  patterns: string[];
  members: string[];
}

export interface GlobalConstraints {
  minClearance: number;
  minTrackWidth: number;
  minViaDiameter: number;
  minViaDrill: number;
  minAnnularRing: number;
  holeToHole: number;
  copperToEdge: number;
  silkClearance: number;
  minTextHeight: number;
  minTextThickness: number;
  maxDiffPairSkewMm: number;
}

export interface BoardDesignSetup {
  copperLayers: number;
  layerTypes: Record<string, CopperLayerType>;
  userLayerNames: Record<string, string>;
  disabledTechnicalLayers: string[];
  stackup: BoardStackup;
  netClasses: NetClass[];
  constraints: GlobalConstraints;
  predefinedTrackWidths: number[];
  predefinedViaSizes: Array<{ diameter: number; drill: number }>;
  predefinedDiffPairs: Array<{ width: number; gap: number }>;
  units: LengthUnit;
  origin: [number, number];
  auxOrigin: [number, number];
  gridOrigin: [number, number];
  /** Slice 33 appearance/grid data; absent = defaults (board-appearance). */
  appearance?: BoardAppearance | undefined;
  layerPresets?: LayerPreset[] | undefined;
  grid?: BoardGrid | undefined;
  /** Slice 35 `.kicad_dru` custom design rules text; absent = none. */
  customRules?: string | undefined;
  /** Slice 36 teardrop/tuning/via-protection settings; absent = defaults. */
  designRules?: DesignRuleSettings | undefined;
}

export interface TeardropShape {
  enabled: boolean;
  pads: boolean;
  vias: boolean;
  /** Teardrop length as a multiple of the pad/via radius. */
  lengthRatio: number;
  /** Teardrop width at the pad as a multiple of the pad/via diameter. */
  widthRatio: number;
  maxLengthMm: number;
  curved: boolean;
}

export interface TuningProfile {
  name: string;
  netClasses: string[];
  defaultDelayPsPerMm: number;
  layerDelayPsPerMm: Record<string, number>;
}

export interface ViaProtectionSide {
  tenting: boolean;
  covering: boolean;
  plugging: boolean;
  filling: boolean;
}

export interface DesignRuleSettings {
  teardrops: TeardropShape & {
    perNetClass: Record<string, Partial<TeardropShape>>;
    /** `REF.pad` → on/off, beats per-class and global. */
    perPad: Record<string, boolean>;
    /** Via uuid → on/off, beats per-class and global. */
    perVia: Record<string, boolean>;
  };
  tuningProfiles: TuningProfile[];
  viaProtection: {
    front: ViaProtectionSide;
    back: ViaProtectionSide;
    perNetClass: Record<
      string,
      { front?: Partial<ViaProtectionSide>; back?: Partial<ViaProtectionSide> }
    >;
  };
}

export interface BoardAppearance {
  themeId: string;
  customColours: Record<string, string>;
  opacity: Record<string, number>;
  highContrast: boolean;
  soloLayer: string | null;
  favourites: string[];
}

export interface LayerPreset {
  name: string;
  visible: string[];
}

export interface BoardGrid {
  presetId: string;
  xMm: number;
  yMm: number;
  magnetic: { pads: boolean; trackEnds: boolean; graphics: boolean; origin: boolean };
}

export const TECHNICAL_LAYERS = DEFAULT_LAYERS.filter((layer) => !layer.name.endsWith('.Cu')).map(
  (layer) => layer.name,
);

export interface StackupPreset {
  id: string;
  name: string;
  copperLayers: number;
  stackup: BoardStackup;
}

export const STACKUP_PRESETS: StackupPreset[] = [
  {
    id: '2l-1.6',
    name: '2-layer 1.6mm FR4',
    copperLayers: 2,
    stackup: stackupOf([
      mask('F.Mask'),
      copper('F.Cu'),
      dielectric('Core', 1.51),
      copper('B.Cu'),
      mask('B.Mask'),
    ]),
  },
  {
    id: '2l-0.8',
    name: '2-layer 0.8mm FR4',
    copperLayers: 2,
    stackup: stackupOf([
      mask('F.Mask'),
      copper('F.Cu'),
      dielectric('Core', 0.71),
      copper('B.Cu'),
      mask('B.Mask'),
    ]),
  },
  {
    id: '4l-1.6',
    name: '4-layer 1.6mm impedance (JLC-style)',
    copperLayers: 4,
    stackup: stackupOf(
      [
        mask('F.Mask'),
        copper('F.Cu'),
        dielectric('Prepreg', 0.21, 'PP-2116', 4.2),
        copper('In1.Cu'),
        dielectric('Core', 1.02),
        copper('In2.Cu'),
        dielectric('Prepreg', 0.21, 'PP-2116', 4.2),
        copper('B.Cu'),
        mask('B.Mask'),
      ],
      'ENIG',
    ),
  },
  {
    id: '6l-1.6',
    name: '6-layer 1.6mm impedance',
    copperLayers: 6,
    stackup: stackupOf(
      [
        mask('F.Mask'),
        copper('F.Cu'),
        dielectric('Prepreg', 0.12, 'PP-1067', 4.1),
        copper('In1.Cu'),
        dielectric('Core', 0.465),
        copper('In2.Cu'),
        dielectric('Prepreg', 0.2, 'PP-2116', 4.2),
        copper('In3.Cu'),
        dielectric('Core', 0.465),
        copper('In4.Cu'),
        dielectric('Prepreg', 0.12, 'PP-1067', 4.1),
        copper('B.Cu'),
        mask('B.Mask'),
      ],
      'ENIG',
    ),
  },
];

export interface DiffPair {
  base: string;
  positive: string;
  negative: string;
  positiveLengthMm: number;
  negativeLengthMm: number;
  skewMm: number;
}

export interface BoardStatistics {
  footprints: number;
  pads: number;
  tracks: number;
  vias: number;
  zones: number;
  nets: number;
  drillCount: number;
  drillSizesMm: number[];
  outlineAreaMm2: number | null;
  copperLayers: number;
  trackLengthMm: number;
  unrouted: number;
  connectivityPercent: number;
}
