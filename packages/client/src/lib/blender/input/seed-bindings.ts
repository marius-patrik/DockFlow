import type { BlenderKeyBinding, BlenderKeymapPreset } from '../scene-types';
import { BLENDER_SEED, INDUSTRY_OVERRIDES } from './input-catalogue';

export function seedBindings(preset: BlenderKeymapPreset): BlenderKeyBinding[] {
  return BLENDER_SEED.map(([operator, label, context, chord], index) => ({
    id: `bind-${index + 1}`,
    operator,
    label,
    context,
    chord: preset === 'industryCompatible' ? (INDUSTRY_OVERRIDES[operator] ?? chord) : chord,
    enabled: true,
    builtin: true,
  }));
}
