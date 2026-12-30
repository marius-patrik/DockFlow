import {
  type CadHoleDepthType,
  type CadHoleFit,
  type CadThreadStandard,
  THREAD_CATALOGUE,
  THREAD_CLASSES,
} from './hole-thread';
import { round3 } from './hole-thread-round3';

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
