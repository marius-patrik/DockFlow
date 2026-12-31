import { omitUndefined, type PartialUndefined } from '@dockflow/lib/omit-undefined';
import { DOCUMENT_UNITS, INTENT_PRESETS, type NewDocumentSpec } from './lifecycle';
import { clamp } from './lifecycle-clamp';
import { specFromPreset } from './spec-from-preset';

export function normalizeNewDocumentSpec(
  input: PartialUndefined<NewDocumentSpec>,
): NewDocumentSpec {
  const base = specFromPreset(INTENT_PRESETS[0], 'Untitled artwork');
  const spec = { ...base, ...omitUndefined(input) };
  spec.name = (spec.name || 'Untitled artwork').slice(0, 200);
  spec.width = clamp(spec.width, 0.01, 100000);
  spec.height = clamp(spec.height, 0.01, 100000);
  if (!DOCUMENT_UNITS.includes(spec.unit)) spec.unit = 'pt';
  spec.artboardCount = Math.round(clamp(spec.artboardCount, 1, 1000));
  spec.columns = Math.round(clamp(spec.columns, 0, 100));
  spec.spacing = clamp(spec.spacing, 0, 10000);
  spec.rasterEffectsResolution = clamp(spec.rasterEffectsResolution, 36, 1200);
  const bleed = { ...base.bleed, ...spec.bleed };
  for (const side of ['top', 'right', 'bottom', 'left'] as const)
    bleed[side] = clamp(bleed[side], 0, 2000);
  if (spec.bleedLinked) {
    const value = bleed.top;
    bleed.right = value;
    bleed.bottom = value;
    bleed.left = value;
  }
  spec.bleed = bleed;
  return spec;
}
