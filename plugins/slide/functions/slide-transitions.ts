import type { SlideDeck, SlideTransition, TransitionKind } from './slide-model';

/**
 * Slide §6 Transitions engine (slice 16). Pure: catalogue, option
 * pruning, CSS plan, sound catalogue, deck ops, Morph pairing,
 * PPTX element mapping. Contract: .agents/notes/requirements/slide-transitions.md.
 */

export type TransitionCategory = 'none' | 'subtle' | 'exciting';

export type TransitionOption =
  | 'direction'
  | 'directionDiag'
  | 'orientation'
  | 'inOut'
  | 'shape'
  | 'throughBlack'
  | 'pattern'
  | 'spokes'
  | 'contentScope';

export interface TransitionInfo {
  kind: TransitionKind;
  label: string;
  category: TransitionCategory;
  options: TransitionOption[];
  /** Heavy kinds degrade to fade under reduced motion. */
  heavy: boolean;
  /** DrawingML transition element (without p: prefix). */
  pptx: string;
}

const T = (
  kind: TransitionKind,
  label: string,
  category: TransitionCategory,
  pptx: string,
  options: TransitionOption[] = [],
  heavy = false,
): TransitionInfo => ({ kind, label, category, pptx, options, heavy });

export const TRANSITION_CATALOGUE: TransitionInfo[] = [
  T('none', 'None', 'none', ''),
  T('fade', 'Fade', 'subtle', 'fade', ['throughBlack']),
  T('push', 'Push', 'subtle', 'push', ['direction']),
  T('wipe', 'Wipe', 'subtle', 'wipe', ['directionDiag']),
  T('split', 'Split', 'subtle', 'split', ['orientation', 'inOut']),
  T('reveal', 'Reveal', 'subtle', 'reveal', ['direction']),
  T('randomBars', 'Random Bars', 'subtle', 'randomBar', ['orientation']),
  T('shape', 'Shape', 'subtle', 'circle', ['shape', 'inOut']),
  T('uncover', 'Uncover', 'subtle', 'pull', ['directionDiag']),
  T('cover', 'Cover', 'subtle', 'cover', ['directionDiag']),
  T('flashOnce', 'Flash Once', 'subtle', 'cut', ['throughBlack']),
  T('appear', 'Appear', 'subtle', 'fade'),
  T('cut', 'Cut', 'subtle', 'cut', ['throughBlack']),
  T('morph', 'Morph', 'exciting', 'morph', [], true),
  T('dissolve', 'Dissolve', 'exciting', 'dissolve'),
  T('checkerboard', 'Checkerboard', 'exciting', 'checker', ['direction', 'pattern']),
  T('blinds', 'Blinds', 'exciting', 'blinds', ['orientation']),
  T('clock', 'Clock', 'exciting', 'wheel', ['spokes']),
  T('ripple', 'Ripple', 'exciting', 'ripple', ['directionDiag'], true),
  T('honeycomb', 'Honeycomb', 'exciting', 'honeycomb', [], true),
  T('glitter', 'Glitter', 'exciting', 'glitter', ['directionDiag'], true),
  T('vortex', 'Vortex', 'exciting', 'vortex', ['direction'], true),
  T('shred', 'Shred', 'exciting', 'shred', ['pattern'], true),
  T('switch', 'Switch', 'exciting', 'switch', ['direction'], true),
  T('flip', 'Flip', 'exciting', 'flip', ['direction'], true),
  T('gallery', 'Gallery', 'exciting', 'gallery', ['direction'], true),
  T('cube', 'Cube', 'exciting', 'cube', ['direction'], true),
  T('doors', 'Doors', 'exciting', 'doors', ['orientation'], true),
  T('box', 'Box', 'exciting', 'box', ['inOut']),
  T('zoom', 'Zoom', 'exciting', 'zoom', ['inOut']),
  T('ferrisWheel', 'Ferris Wheel', 'exciting', 'ferris', ['direction'], true),
  T('conveyor', 'Conveyor', 'exciting', 'conveyor', ['direction'], true),
  T('rotate', 'Rotate', 'exciting', 'rotate', ['direction'], true),
  T('window', 'Window', 'exciting', 'window', ['orientation'], true),
  T('orbit', 'Orbit', 'exciting', 'orbit', ['direction'], true),
  T('pan', 'Pan', 'exciting', 'pan', ['direction'], true),
  T('dynamicContent', 'Dynamic Content', 'exciting', 'fade', ['contentScope'], true),
];

/* ---------------- CSS plan ---------------- */

export interface TransitionPlan {
  /** Keyframe name, or '' for no animation. */
  animation: string;
  keyframes: string;
  durationMs: number;
  /** True when reduced motion degraded the kind. */
  degraded: boolean;
  effectiveKind: TransitionKind;
}

export const DIR_VECTOR: Record<SlideTransition['direction'], [number, number]> = {
  left: [-1, 0],
  right: [1, 0],
  top: [0, -1],
  bottom: [0, 1],
  topLeft: [-1, -1],
  topRight: [1, -1],
  bottomLeft: [-1, 1],
  bottomRight: [1, 1],
};

/* ---------------- Sounds ---------------- */

export interface TransitionSound {
  id: string;
  label: string;
  /** WebAudio synth: oscillator type, start/end Hz, seconds. */
  wave: OscillatorType;
  fromHz: number;
  toHz: number;
  seconds: number;
}

export const TRANSITION_SOUNDS: TransitionSound[] = [
  { id: 'none', label: 'No Sound', wave: 'sine', fromHz: 0, toHz: 0, seconds: 0 },
  { id: 'applause', label: 'Applause', wave: 'triangle', fromHz: 300, toHz: 900, seconds: 1.2 },
  { id: 'arrow', label: 'Arrow', wave: 'sawtooth', fromHz: 1200, toHz: 300, seconds: 0.35 },
  { id: 'bomb', label: 'Bomb', wave: 'sine', fromHz: 220, toHz: 40, seconds: 0.9 },
  { id: 'breeze', label: 'Breeze', wave: 'sine', fromHz: 500, toHz: 750, seconds: 1 },
  { id: 'camera', label: 'Camera', wave: 'square', fromHz: 2000, toHz: 1500, seconds: 0.12 },
  {
    id: 'cashRegister',
    label: 'Cash Register',
    wave: 'square',
    fromHz: 1568,
    toHz: 2093,
    seconds: 0.4,
  },
  { id: 'chime', label: 'Chime', wave: 'sine', fromHz: 1319, toHz: 1319, seconds: 0.8 },
  { id: 'click', label: 'Click', wave: 'square', fromHz: 1000, toHz: 800, seconds: 0.06 },
  { id: 'coin', label: 'Coin', wave: 'square', fromHz: 988, toHz: 1319, seconds: 0.3 },
  { id: 'drumRoll', label: 'Drum Roll', wave: 'triangle', fromHz: 180, toHz: 180, seconds: 1.4 },
  { id: 'explosion', label: 'Explosion', wave: 'sawtooth', fromHz: 160, toHz: 30, seconds: 1.1 },
  { id: 'hammer', label: 'Hammer', wave: 'triangle', fromHz: 400, toHz: 120, seconds: 0.25 },
  { id: 'laser', label: 'Laser', wave: 'sawtooth', fromHz: 1800, toHz: 200, seconds: 0.45 },
  { id: 'push', label: 'Push', wave: 'sine', fromHz: 300, toHz: 500, seconds: 0.4 },
  { id: 'sweep', label: 'Sweep', wave: 'sine', fromHz: 200, toHz: 1600, seconds: 0.7 },
  { id: 'typewriter', label: 'Typewriter', wave: 'square', fromHz: 700, toHz: 500, seconds: 0.15 },
  { id: 'whoosh', label: 'Whoosh', wave: 'triangle', fromHz: 900, toHz: 250, seconds: 0.6 },
  { id: 'wind', label: 'Wind', wave: 'sine', fromHz: 350, toHz: 600, seconds: 1.3 },
];

/* ---------------- Deck ops ---------------- */

export const clampIndex = (deck: SlideDeck, i: number) =>
  Math.min(deck.slides.length - 1, Math.max(0, Math.trunc(i) || 0));
