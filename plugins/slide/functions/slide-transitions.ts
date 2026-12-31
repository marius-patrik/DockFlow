import {
  type SlideDeck,
  type SlideTransition,
  slideTransitionSchema,
  type TransitionKind,
} from '@dockflow/plugin-slide/functions/slide-model';

/**
 * Slide §6 Transitions engine (slice 16). Pure: catalogue, option
 * pruning, CSS plan, sound catalogue, deck ops, Morph pairing,
 * PPTX element mapping. Contract: .agents/requirements/slide-transitions.md.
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

export const transitionInfo = (kind: TransitionKind): TransitionInfo =>
  (TRANSITION_CATALOGUE.find((t) => t.kind === kind) ?? TRANSITION_CATALOGUE[0])!;

export function transitionsCatalogue() {
  return {
    transitions: TRANSITION_CATALOGUE,
    sounds: TRANSITION_SOUNDS,
    subtle: TRANSITION_CATALOGUE.filter((t) => t.category === 'subtle').map((t) => t.kind),
    exciting: TRANSITION_CATALOGUE.filter((t) => t.category === 'exciting').map((t) => t.kind),
  };
}

/** Junk-tolerant normalize: unknown kind → none, options pruned to
 * the kind's spec (defaults restored for options it does not take). */
export function normalizeTransition(raw: unknown): SlideTransition {
  const parsed = slideTransitionSchema.safeParse(raw ?? {});
  const base = parsed.success ? parsed.data : slideTransitionSchema.parse({});
  const info = transitionInfo(base.kind);
  const has = (o: TransitionOption) => info.options.includes(o);
  const defaults = slideTransitionSchema.parse({});
  return {
    ...base,
    durationMs: Math.min(60_000, Math.max(0, Math.round(base.durationMs) || 0)),
    advanceAfterMs: Math.min(3_600_000, Math.max(0, Math.round(base.advanceAfterMs) || 0)),
    direction: has('direction') || has('directionDiag') ? base.direction : defaults.direction,
    orientation: has('orientation') ? base.orientation : defaults.orientation,
    inOut: has('inOut') ? base.inOut : defaults.inOut,
    shape: has('shape') ? base.shape : defaults.shape,
    throughBlack: has('throughBlack') ? base.throughBlack : false,
    pattern: has('pattern') ? base.pattern : defaults.pattern,
    spokes: has('spokes') ? base.spokes : defaults.spokes,
    contentScope: has('contentScope') ? base.contentScope : defaults.contentScope,
    sound:
      base.sound === 'custom' && base.soundDataUrl
        ? 'custom'
        : TRANSITION_SOUNDS.some((s) => s.id === base.sound)
          ? base.sound
          : 'none',
    soundDataUrl: base.sound === 'custom' ? base.soundDataUrl : '',
    soundLoop: base.sound !== 'none' ? base.soundLoop : false,
  };
}

export const blankTransition = (): SlideTransition => slideTransitionSchema.parse({});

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

function keyframesFor(t: SlideTransition): string {
  const [dx, dy] = DIR_VECTOR[t.direction];
  const pct = (v: number) => `${v * 100}%`;
  const horiz = t.orientation === 'horizontal';
  switch (t.kind) {
    case 'fade':
    case 'dissolve':
    case 'dynamicContent':
      return t.throughBlack
        ? 'from{opacity:0;filter:brightness(0)}50%{opacity:.5;filter:brightness(0)}to{opacity:1;filter:none}'
        : 'from{opacity:0}to{opacity:1}';
    case 'appear':
    case 'cut':
    case 'flashOnce':
      return t.throughBlack
        ? '0%{opacity:0}45%{opacity:0}55%{opacity:1}to{opacity:1}'
        : 'from{opacity:0}to{opacity:1}';
    case 'push':
    case 'reveal':
    case 'pan':
    case 'conveyor':
    case 'gallery':
      return `from{transform:translate(${pct(dx)},${pct(dy)});opacity:.6}to{transform:none;opacity:1}`;
    case 'cover':
    case 'uncover':
      return `from{transform:translate(${pct(dx * 0.5)},${pct(dy * 0.5)});clip-path:inset(${dy > 0 ? '100% 0 0 0' : dy < 0 ? '0 0 100% 0' : dx > 0 ? '0 0 0 100%' : '0 100% 0 0'})}to{transform:none;clip-path:inset(0 0 0 0)}`;
    case 'wipe':
    case 'glitter':
    case 'ripple':
      return `from{clip-path:inset(${dy > 0 ? '100% 0 0 0' : dy < 0 ? '0 0 100% 0' : dx > 0 ? '0 0 0 100%' : '0 100% 0 0'});opacity:.7}to{clip-path:inset(0 0 0 0);opacity:1}`;
    case 'split':
      return horiz
        ? t.inOut === 'out'
          ? 'from{clip-path:inset(50% 0 50% 0)}to{clip-path:inset(0 0 0 0)}'
          : 'from{clip-path:inset(0 0 0 0);opacity:.4}to{clip-path:inset(0 0 0 0);opacity:1}'
        : 'from{clip-path:inset(0 50% 0 50%)}to{clip-path:inset(0 0 0 0)}';
    case 'randomBars':
    case 'blinds':
    case 'checkerboard':
    case 'honeycomb':
    case 'shred':
      return horiz
        ? 'from{clip-path:inset(0 0 100% 0);filter:contrast(1.4)}to{clip-path:inset(0 0 0 0);filter:none}'
        : 'from{clip-path:inset(0 100% 0 0);filter:contrast(1.4)}to{clip-path:inset(0 0 0 0);filter:none}';
    case 'shape':
    case 'box':
    case 'window':
      return t.shape === 'diamond'
        ? 'from{clip-path:polygon(50% 50%,50% 50%,50% 50%,50% 50%)}to{clip-path:polygon(50% -50%,150% 50%,50% 150%,-50% 50%)}'
        : t.shape === 'plus'
          ? 'from{clip-path:inset(45% 45% 45% 45%)}to{clip-path:inset(0 0 0 0)}'
          : 'from{clip-path:circle(0% at 50% 50%)}to{clip-path:circle(75% at 50% 50%)}';
    case 'clock':
      return `from{clip-path:polygon(50% 50%,50% 0,50% 0)}to{clip-path:polygon(50% 50%,50% 0,150% 0,150% 150%,-50% 150%,-50% -50%,50% -50%)}`;
    case 'zoom':
      return t.inOut === 'in'
        ? 'from{transform:scale(1.6);opacity:0}to{transform:scale(1);opacity:1}'
        : 'from{transform:scale(.6);opacity:0}to{transform:scale(1);opacity:1}';
    case 'flip':
    case 'cube':
    case 'doors':
    case 'switch':
      return `from{transform:perspective(1200px) rotateY(${dx >= 0 ? -70 : 70}deg);opacity:.3}to{transform:none;opacity:1}`;
    case 'rotate':
    case 'vortex':
    case 'ferrisWheel':
    case 'orbit':
      return `from{transform:rotate(${dx >= 0 ? -24 : 24}deg) scale(.8);opacity:0}to{transform:none;opacity:1}`;
    case 'morph':
      return 'from{opacity:.4;transform:scale(.98)}to{opacity:1;transform:none}';
    default:
      return 'from{opacity:0}to{opacity:1}';
  }
}

export function transitionPlan(
  raw: SlideTransition,
  opts: { reducedMotion?: boolean } = {},
): TransitionPlan {
  const t = normalizeTransition(raw);
  if (t.kind === 'none' || t.durationMs <= 0) {
    return { animation: '', keyframes: '', durationMs: 0, degraded: false, effectiveKind: 'none' };
  }
  const info = transitionInfo(t.kind);
  if (opts.reducedMotion && info.heavy) {
    const fade = { ...t, kind: 'fade' as TransitionKind, throughBlack: false };
    return {
      animation: 'slide-tr-fade',
      keyframes: `@keyframes slide-tr-fade{${keyframesFor(fade)}}`,
      durationMs: Math.min(t.durationMs, 300),
      degraded: true,
      effectiveKind: 'fade',
    };
  }
  const name = `slide-tr-${t.kind}`;
  return {
    animation: name,
    keyframes: `@keyframes ${name}{${keyframesFor(t)}}`,
    durationMs: t.kind === 'cut' || t.kind === 'appear' ? Math.min(t.durationMs, 1) : t.durationMs,
    degraded: false,
    effectiveKind: t.kind,
  };
}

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

export const transitionSound = (id: string): TransitionSound | undefined =>
  TRANSITION_SOUNDS.find((s) => s.id === id);

/* ---------------- Deck ops ---------------- */

export const clampIndex = (deck: SlideDeck, i: number) =>
  Math.min(deck.slides.length - 1, Math.max(0, Math.trunc(i) || 0));

export function applyTransition(
  deck: SlideDeck,
  slideIndex: number,
  transition: SlideTransition,
): SlideDeck {
  const i = clampIndex(deck, slideIndex);
  const t = normalizeTransition(transition);
  return { ...deck, slides: deck.slides.map((s, j) => (j === i ? { ...s, transition: t } : s)) };
}

export function removeTransition(deck: SlideDeck, slideIndex: number): SlideDeck {
  return applyTransition(deck, slideIndex, blankTransition());
}

export function applyTransitionToAll(deck: SlideDeck, transition: SlideTransition): SlideDeck {
  const t = normalizeTransition(transition);
  return { ...deck, slides: deck.slides.map((s) => ({ ...s, transition: t })) };
}

/** Apply to every slide sharing the target slide's section name
 * (unnamed section = just that slide). */
export function applyTransitionToSection(
  deck: SlideDeck,
  slideIndex: number,
  transition: SlideTransition,
): SlideDeck {
  const i = clampIndex(deck, slideIndex);
  const section = deck.slides[i]?.section ?? '';
  const t = normalizeTransition(transition);
  return {
    ...deck,
    slides: deck.slides.map((s, j) =>
      section && s.section === section
        ? { ...s, transition: t }
        : j === i
          ? { ...s, transition: t }
          : s,
    ),
  };
}

/** Transition painter: copy effect + timing from one slide to another. */
export function paintTransition(deck: SlideDeck, fromIndex: number, toIndex: number): SlideDeck {
  const from = deck.slides[clampIndex(deck, fromIndex)];
  if (!from) return deck;
  return applyTransition(deck, toIndex, from.transition);
}

/** Morph pairing: a Morph slide pairs with the previous slide;
 * the first slide (or first after a section break with no partner
 * content) is reported unpaired. */
export function morphPairing(deck: SlideDeck): { index: number; paired: boolean; note: string }[] {
  return deck.slides.flatMap((s, i) =>
    s.transition.kind === 'morph'
      ? [
          {
            index: i,
            paired: i > 0,
            note:
              i > 0
                ? `Morphs from slide ${i} to slide ${i + 1}`
                : 'First slide has no Morph partner; plays as fade',
          },
        ]
      : [],
  );
}

export function transitionSummary(t: SlideTransition): string {
  const n = normalizeTransition(t);
  if (n.kind === 'none') return 'None';
  const info = transitionInfo(n.kind);
  const bits = [info.label];
  if (info.options.includes('direction') || info.options.includes('directionDiag')) {
    bits.push(`from ${n.direction}`);
  }
  if (info.options.includes('orientation')) bits.push(n.orientation);
  if (info.options.includes('inOut')) bits.push(n.inOut);
  if (info.options.includes('shape')) bits.push(n.shape);
  if (n.throughBlack) bits.push('through black');
  bits.push(`${(n.durationMs / 1000).toFixed(2)}s`);
  if (n.sound !== 'none') bits.push(`sound: ${n.sound}`);
  return bits.join(' · ');
}
