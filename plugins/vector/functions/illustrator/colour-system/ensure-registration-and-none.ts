import type { VectorDocument } from '../model';

/** Registration (all plates) + None swatches, added once. */
export function ensureRegistrationAndNone(doc: VectorDocument): VectorDocument {
  const swatches = [...doc.swatches];
  if (!swatches.some((s) => s.registration))
    swatches.unshift({
      id: 'swatch-registration',
      name: 'Registration',
      color: '#000000',
      kind: 'spot',
      global: true,
      registration: true,
      colorMode: 'cmyk',
      values: [100, 100, 100, 100],
    });
  if (!swatches.some((s) => s.name === 'None' && s.kind === 'process' && !s.global))
    swatches.unshift({
      id: 'swatch-none',
      name: 'None',
      color: '#ffffff',
      kind: 'process',
      global: false,
    });
  return { ...doc, swatches };
}
