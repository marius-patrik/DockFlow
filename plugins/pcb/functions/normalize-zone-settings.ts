import type { Zone, ZoneKeepout } from './board';
import type { NormalizedZoneSettings } from './zones';

const clamp = (value: unknown, min: number, max: number, fallback: number) => {
  const n = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  return Math.min(max, Math.max(min, n));
};

/** Junk-tolerant zone settings, KiCad defaults. */
export function normalizeZoneSettings(input: unknown): NormalizedZoneSettings {
  const raw = (input ?? {}) as Partial<Zone>;
  const keepout = (raw.keepout ?? {}) as Partial<ZoneKeepout>;
  return {
    priority: Math.round(clamp(raw.priority, -1000, 1000, 0)),
    clearance: clamp(raw.clearance, 0, 10, 0.5),
    hatch: raw.hatch === 'none' || raw.hatch === 'full' ? raw.hatch : 'edge',
    hatchPitch: clamp(raw.hatchPitch, 0.05, 10, 0.5),
    padConnection: ['solid', 'none', 'thru-hole-thermal'].includes(raw.padConnection ?? '')
      ? (raw.padConnection as Zone['padConnection'] & string)
      : 'thermal',
    minThickness: clamp(raw.minThickness, 0.01, 10, 0.25),
    filledAreasThickness: raw.filledAreasThickness === true,
    fillEnabled: raw.fillEnabled !== false,
    fillMode: raw.fillMode === 'hatched' ? 'hatched' : 'solid',
    hatchThickness: clamp(raw.hatchThickness, 0.01, 10, 0.5),
    hatchGap: clamp(raw.hatchGap, 0.01, 10, 0.5),
    hatchOrientation: clamp(raw.hatchOrientation, -180, 180, 0),
    thermalGap: clamp(raw.thermalGap, 0, 10, 0.5),
    thermalBridgeWidth: clamp(raw.thermalBridgeWidth, 0.01, 10, 0.5),
    thermalSpokes: Math.round(clamp(raw.thermalSpokes, 0, 16, 4)),
    thermalSpokeAngle: clamp(raw.thermalSpokeAngle, -180, 180, 45),
    smoothing: raw.smoothing === 'chamfer' || raw.smoothing === 'fillet' ? raw.smoothing : 'none',
    smoothingRadius: clamp(raw.smoothingRadius, 0, 50, 0),
    islandRemoval:
      raw.islandRemoval === 'never' || raw.islandRemoval === 'below-area'
        ? raw.islandRemoval
        : 'always',
    islandAreaMin: clamp(raw.islandAreaMin, 0, 100000, 0),
    keepout: {
      tracks: keepout.tracks === true,
      vias: keepout.vias === true,
      pads: keepout.pads === true,
      copperPour: keepout.copperPour === true,
      footprints: keepout.footprints === true,
    },
  };
}
