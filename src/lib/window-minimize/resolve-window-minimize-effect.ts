/**
 * Window minimize motion choice (STYLING-ENGINE §H): scale shrinks
 * uniformly, genie squeezes toward the dock icon macOS-style, none
 * hides instantly. Profiles carry the choice as layout-layer data.
 */
export type WindowMinimizeEffect = 'scale' | 'genie' | 'none';

/** Resolve an untrusted setting value; junk falls back to stock scale. */
export function resolveWindowMinimizeEffect(value: unknown): WindowMinimizeEffect {
  return value === 'genie' || value === 'none' ? value : 'scale';
}
