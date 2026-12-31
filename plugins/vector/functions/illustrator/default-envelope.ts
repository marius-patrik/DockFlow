import type { EnvelopeSpec } from './model';

export const defaultEnvelope = (mode: EnvelopeSpec['mode'] = 'warp'): EnvelopeSpec => ({
  mode,
  style: 'arc',
  bend: 50,
  horizontal: 0,
  vertical: 0,
  rows: 1,
  columns: 1,
  meshPoints: [],
  fidelity: 100,
  preserveShape: false,
  distortAppearance: true,
  distortPattern: true,
  distortGradient: true,
});
