/**
 * Per-track impedance readout (PLAN row 66, kicad.md §5 placement/routing):
 * maps a routed track's layer + width onto the board stackup and reuses the
 * §8 calculators — outer copper over one reference plane is microstrip (or
 * grounded coplanar waveguide when a coplanar gap is given), inner copper
 * between two reference planes is stripline with thickness-weighted epsilon.
 * Pure functions; the panel and `kicad.routing.*` procedures share them.
 * A stackup that cannot support the estimate refuses by name (unknown
 * layer, missing epsilon_r, no reference plane) instead of guessing.
 */
import type { BoardStackup, StackupEntry } from './board-setup';
import { coplanarWaveguide, microstrip, stripline } from './calculators';

export interface TrackImpedanceReadout {
  model: 'microstrip' | 'stripline' | 'coplanar-waveguide';
  layer: string;
  widthMm: number;
  impedanceOhm: number;
  propagationDelayPsPerMm: number;
  effectiveDielectric: number | null;
  copperThicknessUm: number;
  referenceLayers: string[];
  /** Microstrip/coplanar dielectric height, or stripline plane spacing. */
  dielectricMm: number;
  epsilonR: number;
  assumptions: string[];
}

interface ReferenceSide {
  referenceLayer: string;
  dielectricMm: number;
  epsilonR: number;
}

const positive = (name: string, value: number) => {
  if (!Number.isFinite(value) || value <= 0) throw new RangeError(`${name} must be > 0`);
  return value;
};

/** Walk from a copper entry to the next copper, summing dielectric only. */
function referenceSide(
  entries: StackupEntry[],
  from: number,
  step: 1 | -1,
): ReferenceSide | null {
  let dielectricMm = 0;
  let weightedEpsilon = 0;
  for (let i = from + step; i >= 0 && i < entries.length; i += step) {
    const entry = entries[i];
    if (!entry) return null;
    if (entry.kind === 'copper') {
      if (dielectricMm <= 0) return null;
      return {
        referenceLayer: entry.name,
        dielectricMm,
        epsilonR: weightedEpsilon / dielectricMm,
      };
    }
    if (entry.kind !== 'dielectric') return null;
    if (entry.epsilonR === undefined || !(entry.epsilonR > 0))
      throw new RangeError(
        `Stackup dielectric ${entry.name} has no epsilon_r; impedance readout refused`,
      );
    positive(`Stackup dielectric ${entry.name} thicknessMm`, entry.thicknessMm);
    dielectricMm += entry.thicknessMm;
    weightedEpsilon += entry.epsilonR * entry.thicknessMm;
  }
  return null;
}

export function trackImpedanceReadout(input: {
  stackup: BoardStackup;
  layer: string;
  widthMm: number;
  coplanarGapMm?: number | undefined;
}): TrackImpedanceReadout {
  const widthMm = positive('widthMm', input.widthMm);
  const entries = input.stackup.entries;
  const index = entries.findIndex((entry) => entry.kind === 'copper' && entry.name === input.layer);
  const copper = entries[index];
  if (index < 0 || !copper)
    throw new RangeError(`Layer ${input.layer} is not a copper entry in the stackup`);
  const copperThicknessUm = positive(`${input.layer} thicknessMm`, copper.thicknessMm) * 1000;
  const above = referenceSide(entries, index, -1);
  const below = referenceSide(entries, index, 1);
  if (!above && !below)
    throw new RangeError(
      `Layer ${input.layer} has no reference copper across a dielectric; ` +
        'impedance readout refused',
    );
  if (above && below) {
    const planeSpacingMm = above.dielectricMm + copper.thicknessMm + below.dielectricMm;
    const epsilonR =
      (above.epsilonR * above.dielectricMm + below.epsilonR * below.dielectricMm) /
      (above.dielectricMm + below.dielectricMm);
    const result = stripline({
      widthMm,
      planeSpacingMm,
      thicknessUm: copperThicknessUm,
      dielectricConstant: epsilonR,
    });
    const asymmetric =
      Math.abs(above.dielectricMm - below.dielectricMm) /
        Math.max(above.dielectricMm, below.dielectricMm) >
      0.25;
    return {
      model: 'stripline',
      layer: input.layer,
      widthMm,
      impedanceOhm: result.impedanceOhm,
      propagationDelayPsPerMm: result.propagationDelayPsPerMm,
      effectiveDielectric: epsilonR,
      copperThicknessUm,
      referenceLayers: [above.referenceLayer, below.referenceLayer],
      dielectricMm: planeSpacingMm,
      epsilonR,
      assumptions: [
        'Reference planes are the nearest copper on both sides',
        ...(asymmetric
          ? ['Asymmetric dielectric heights; symmetric stripline form is an approximation']
          : []),
      ],
    };
  }
  const side = (above ?? below) as ReferenceSide;
  if (input.coplanarGapMm !== undefined) {
    const result = coplanarWaveguide({
      widthMm,
      gapMm: positive('coplanarGapMm', input.coplanarGapMm),
      heightMm: side.dielectricMm,
      dielectricConstant: side.epsilonR,
      grounded: true,
    });
    return {
      model: 'coplanar-waveguide',
      layer: input.layer,
      widthMm,
      impedanceOhm: result.impedanceOhm,
      propagationDelayPsPerMm: (Math.sqrt(result.effectiveDielectric) / 299.792458) * 1000,
      effectiveDielectric: result.effectiveDielectric,
      copperThicknessUm,
      referenceLayers: [side.referenceLayer],
      dielectricMm: side.dielectricMm,
      epsilonR: side.epsilonR,
      assumptions: ['Coplanar ground pour on the same layer, grounded to the reference plane'],
    };
  }
  const result = microstrip({
    widthMm,
    heightMm: side.dielectricMm,
    thicknessUm: copperThicknessUm,
    dielectricConstant: side.epsilonR,
  });
  return {
    model: 'microstrip',
    layer: input.layer,
    widthMm,
    impedanceOhm: result.impedanceOhm,
    propagationDelayPsPerMm: result.propagationDelayPsPerMm,
    effectiveDielectric: result.effectiveDielectric,
    copperThicknessUm,
    referenceLayers: [side.referenceLayer],
    dielectricMm: side.dielectricMm,
    epsilonR: side.epsilonR,
    assumptions: ['Nearest copper across the dielectric is the reference plane'],
  };
}

export interface TrackSegmentImpedance extends TrackImpedanceReadout {
  lengthMm: number;
  delayPs: number;
}

/** Whole-track readout: per-segment impedance plus length-weighted summary. */
export function trackSegmentsImpedanceReadout(input: {
  stackup: BoardStackup;
  segments: Array<{
    layer: string;
    widthMm: number;
    lengthMm: number;
    coplanarGapMm?: number | undefined;
  }>;
}): {
  segments: TrackSegmentImpedance[];
  totalLengthMm: number;
  totalDelayPs: number;
  lengthWeightedImpedanceOhm: number;
  minImpedanceOhm: number;
  maxImpedanceOhm: number;
} {
  if (input.segments.length === 0) throw new RangeError('segments must not be empty');
  const segments = input.segments.map((segment) => {
    const lengthMm = positive('lengthMm', segment.lengthMm);
    const readout = trackImpedanceReadout({
      stackup: input.stackup,
      layer: segment.layer,
      widthMm: segment.widthMm,
      coplanarGapMm: segment.coplanarGapMm,
    });
    return { ...readout, lengthMm, delayPs: readout.propagationDelayPsPerMm * lengthMm };
  });
  const totalLengthMm = segments.reduce((sum, segment) => sum + segment.lengthMm, 0);
  return {
    segments,
    totalLengthMm,
    totalDelayPs: segments.reduce((sum, segment) => sum + segment.delayPs, 0),
    lengthWeightedImpedanceOhm:
      segments.reduce((sum, segment) => sum + segment.impedanceOhm * segment.lengthMm, 0) /
      totalLengthMm,
    minImpedanceOhm: Math.min(...segments.map((segment) => segment.impedanceOhm)),
    maxImpedanceOhm: Math.max(...segments.map((segment) => segment.impedanceOhm)),
  };
}
