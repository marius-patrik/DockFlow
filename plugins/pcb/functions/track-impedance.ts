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

export interface ReferenceSide {
  referenceLayer: string;
  dielectricMm: number;
  epsilonR: number;
}

export interface TrackSegmentImpedance extends TrackImpedanceReadout {
  lengthMm: number;
  delayPs: number;
}
export { trackImpedanceReadout } from './track-impedance-readout';
export { trackSegmentsImpedanceReadout } from './track-segments-impedance-readout';
