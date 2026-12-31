/**
 * Entrance/exit motion choice per transient layer (STYLING-ENGINE §H).
 * Each layer picks a token; `applySettings` stamps it as an html data
 * attribute and index.css owns the keyframes, so profiles carry the
 * choice as layout-layer data like every other appearance enum.
 */
export type TransientMotion = 'fade-zoom' | 'fade' | 'slide' | 'none';

export const TRANSIENT_MOTIONS: readonly TransientMotion[] = ['fade-zoom', 'fade', 'slide', 'none'];

/** Dock attention animation on launch (macOS-style bounce by default in
 * the macOS profile; stock Dockflow stays still). */
export type DockAttention = 'none' | 'bounce' | 'pulse';

/** Editor cursor shapes Monaco accepts. */
export type EditorCursorStyle =
  'line' | 'block' | 'underline' | 'line-thin' | 'block-outline' | 'underline-thin';

/** Editor cursor blink styles Monaco accepts. Reduced motion still wins
 * in useMonacoOptions (solid), whatever this resolves to. */
export type EditorCursorBlinking = 'smooth' | 'blink' | 'phase' | 'expand' | 'solid';
export { resolveDockAttention } from './resolve-dock-attention';
