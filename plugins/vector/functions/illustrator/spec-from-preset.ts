import type { IntentPreset, NewDocumentSpec } from './lifecycle';
import { pointsToUnit } from './points-to-unit';

export function specFromPreset(preset: IntentPreset, name = preset.name): NewDocumentSpec {
  return {
    name,
    width: pointsToUnit(preset.width, preset.unit),
    height: pointsToUnit(preset.height, preset.unit),
    unit: preset.unit,
    orientation: preset.width > preset.height ? 'landscape' : 'portrait',
    artboardCount: 1,
    columns: 0,
    spacing: 20,
    colorMode: preset.colorMode,
    rasterEffectsResolution: preset.rasterEffectsResolution,
    previewMode: 'default',
    bleed: { top: preset.bleed, right: preset.bleed, bottom: preset.bleed, left: preset.bleed },
    bleedLinked: true,
  };
}
