import { MONO_FONT_OPTIONS } from './mono-font-options';

/** Picker state for a font-family setting value (UX checklist §5):
 *  empty follows the theme, an exact curated stack selects that font,
 *  anything else is a custom stack the user typed. `previewFamily`
 *  is what the preview line renders in — the chosen stack, or the
 *  generic mono stack while following the theme. */
export interface FontPickerState {
  kind: 'theme' | 'curated' | 'custom';
  /** Select value: '' for theme, the stack for curated, 'custom'. */
  selected: string;
  previewFamily: string;
}

export function resolveFontPicker(value: unknown): FontPickerState {
  const stack = typeof value === 'string' ? value.trim() : '';
  if (!stack) return { kind: 'theme', selected: '', previewFamily: 'ui-monospace, monospace' };
  const curated = MONO_FONT_OPTIONS.find((option) => option.stack === stack);
  if (curated) return { kind: 'curated', selected: curated.stack, previewFamily: curated.stack };
  return { kind: 'custom', selected: 'custom', previewFamily: stack };
}
