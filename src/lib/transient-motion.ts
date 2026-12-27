/**
 * Entrance/exit motion choice per transient layer (STYLING-ENGINE §H).
 * Each layer picks a token; `applySettings` stamps it as an html data
 * attribute and index.css owns the keyframes, so profiles carry the
 * choice as layout-layer data like every other appearance enum.
 */
export type TransientMotion = 'fade-zoom' | 'fade' | 'slide' | 'none';

export const TRANSIENT_MOTIONS: readonly TransientMotion[] = ['fade-zoom', 'fade', 'slide', 'none'];

/** Resolve an untrusted setting value; junk falls back to the layer default. */
export function resolveTransientMotion(value: unknown, fallback: TransientMotion): TransientMotion {
  return TRANSIENT_MOTIONS.includes(value as TransientMotion)
    ? (value as TransientMotion)
    : fallback;
}

/** Dock attention animation on launch (macOS-style bounce by default in
 * the macOS profile; stock Dockflow stays still). */
export type DockAttention = 'none' | 'bounce' | 'pulse';

export function resolveDockAttention(value: unknown): DockAttention {
  return value === 'bounce' || value === 'pulse' ? value : 'none';
}

/** Editor cursor shapes Monaco accepts. */
export type EditorCursorStyle =
  'line' | 'block' | 'underline' | 'line-thin' | 'block-outline' | 'underline-thin';

export function resolveEditorCursorStyle(value: unknown): EditorCursorStyle {
  return value === 'block' ||
    value === 'underline' ||
    value === 'line-thin' ||
    value === 'block-outline' ||
    value === 'underline-thin'
    ? value
    : 'line';
}

/** Editor cursor blink styles Monaco accepts. Reduced motion still wins
 * in useMonacoOptions (solid), whatever this resolves to. */
export type EditorCursorBlinking = 'smooth' | 'blink' | 'phase' | 'expand' | 'solid';

export function resolveEditorCursorBlinking(value: unknown): EditorCursorBlinking {
  return value === 'blink' || value === 'phase' || value === 'expand' || value === 'solid'
    ? value
    : 'smooth';
}
