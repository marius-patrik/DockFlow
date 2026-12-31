import { type BoardDesignSetup, STACKUP_PRESETS, type StackupPreset } from './board-setup';
import { defaultNetClass } from './default-net-class';

export function defaultBoardDesignSetup(): BoardDesignSetup {
  const preset = STACKUP_PRESETS[0] as StackupPreset;
  return {
    copperLayers: 2,
    layerTypes: {},
    userLayerNames: {},
    disabledTechnicalLayers: [],
    stackup: structuredClone(preset.stackup),
    netClasses: [defaultNetClass()],
    constraints: {
      minClearance: 0.15,
      minTrackWidth: 0.15,
      minViaDiameter: 0.45,
      minViaDrill: 0.2,
      minAnnularRing: 0.1,
      holeToHole: 0.25,
      copperToEdge: 0.3,
      silkClearance: 0.15,
      minTextHeight: 0.8,
      minTextThickness: 0.12,
      maxDiffPairSkewMm: 0.5,
    },
    predefinedTrackWidths: [0.15, 0.2, 0.25, 0.3, 0.5, 0.75, 1, 1.5, 2],
    predefinedViaSizes: [
      { diameter: 0.45, drill: 0.2 },
      { diameter: 0.6, drill: 0.3 },
      { diameter: 0.8, drill: 0.4 },
      { diameter: 1, drill: 0.5 },
    ],
    predefinedDiffPairs: [
      { width: 0.15, gap: 0.15 },
      { width: 0.2, gap: 0.2 },
      { width: 0.25, gap: 0.2 },
    ],
    units: 'mm',
    origin: [0, 0],
    auxOrigin: [0, 0],
    gridOrigin: [0, 0],
  };
}
