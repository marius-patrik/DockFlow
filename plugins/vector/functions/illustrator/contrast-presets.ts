import { type ContrastPreset, PRESET_DEFS } from './accessibility';
import { contrastRatio } from './accessibility-contrast-ratio';

export function contrastPresets(): ContrastPreset[] {
  return PRESET_DEFS.map((preset) => {
    const onLight = contrastRatio(preset.selection, '#ffffff');
    const onDark = contrastRatio(preset.selection, '#1a1a1a');
    return {
      ...preset,
      onLight,
      onDark,
      passes: (onLight ?? 0) >= 3 || (onDark ?? 0) >= 3,
    };
  });
}
