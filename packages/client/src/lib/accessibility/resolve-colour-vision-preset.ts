/**
 * Colour-vision palette preset (`appearance.colourVisionSafe`, UX §7).
 * The setting was a boolean (red-green palette on/off) before the
 * blue-yellow (tritanopia) preset existed, so a stored `true` still
 * resolves to the red-green palette it always meant and `false` to
 * off; junk resolves to off rather than stamping an unknown palette.
 */
export type ColourVisionPreset = 'off' | 'red-green' | 'blue-yellow';

export function resolveColourVisionPreset(value: unknown): ColourVisionPreset {
  if (value === true || value === 'red-green') return 'red-green';
  if (value === 'blue-yellow') return 'blue-yellow';
  return 'off';
}
