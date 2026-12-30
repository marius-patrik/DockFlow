import type { BoardStackup } from './board-setup';
import type { TrackSegmentImpedance } from './track-impedance';
import { positive } from './track-impedance-positive';
import { trackImpedanceReadout } from './track-impedance-readout';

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
