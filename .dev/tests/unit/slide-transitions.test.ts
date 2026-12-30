import { describe, expect, test } from 'bun:test';
import { applyTransition } from '../../../packages/client/src/lib/apply-transition';
import { applyTransitionToSection } from '../../../packages/client/src/lib/apply-transition-to-section';
import { blankTransition } from '../../../packages/client/src/lib/blank-transition';
import { morphPairing } from '../../../packages/client/src/lib/morph-pairing';
import { normalizeTransition } from '../../../packages/client/src/lib/normalize-transition';
import { paintTransition } from '../../../packages/client/src/lib/paint-transition';
import { removeTransition } from '../../../packages/client/src/lib/remove-transition';
import { blankDeck } from '../../../packages/client/src/lib/slide-model';
import { transitionPlan } from '../../../packages/client/src/lib/transition-plan';
import { transitionSummary } from '../../../packages/client/src/lib/transition-summary';
import { transitionsCatalogue } from '../../../packages/client/src/lib/transitions-catalogue';

describe('slide transitions', () => {
  test('catalogue covers subtle + exciting PowerPoint kinds', () => {
    const c = transitionsCatalogue();
    expect(c.subtle).toHaveLength(12);
    expect(c.exciting).toHaveLength(24);
    expect(c.exciting).toContain('morph');
    expect(c.exciting).toContain('dynamicContent');
    expect(c.sounds.map((sound) => sound.id)).toEqual([
      'none',
      'applause',
      'arrow',
      'bomb',
      'breeze',
      'camera',
      'cashRegister',
      'chime',
      'click',
      'coin',
      'drumRoll',
      'explosion',
      'hammer',
      'laser',
      'push',
      'sweep',
      'typewriter',
      'whoosh',
      'wind',
    ]);
  });

  test('normalize prunes options a kind does not take', () => {
    const t = normalizeTransition({
      kind: 'fade',
      direction: 'bottom',
      spokes: 8,
      throughBlack: true,
      sound: 'bogus',
    });
    expect(t.direction).toBe('left');
    expect(t.spokes).toBe(1);
    expect(t.throughBlack).toBe(true);
    expect(t.sound).toBe('none');
    expect(normalizeTransition({ kind: 'nope' }).kind).toBe('none');
    expect(normalizeTransition(null).kind).toBe('none');
    const custom = normalizeTransition({ kind: 'push', sound: 'custom', soundDataUrl: 'data:x' });
    expect(custom.sound).toBe('custom');
    expect(normalizeTransition({ kind: 'push', sound: 'custom' }).sound).toBe('none');
  });

  test('plan is direction-aware and reduced-motion degrades heavy kinds', () => {
    const push = transitionPlan({ ...blankTransition(), kind: 'push', direction: 'bottom' });
    expect(push.animation).toBe('slide-tr-push');
    expect(push.keyframes).toContain('translate(0%,100%)');
    const cube = { ...blankTransition(), kind: 'cube' as const, durationMs: 2000 };
    const degraded = transitionPlan(cube, { reducedMotion: true });
    expect(degraded.degraded).toBe(true);
    expect(degraded.effectiveKind).toBe('fade');
    expect(degraded.durationMs).toBeLessThanOrEqual(300);
    expect(transitionPlan(blankTransition()).animation).toBe('');
    expect(transitionPlan({ ...blankTransition(), kind: 'cut', durationMs: 700 }).durationMs).toBe(
      1,
    );
  });

  test('deck ops: apply, section, paint, remove, morph pairing', () => {
    let deck = blankDeck();
    const base = deck.slides[0]!;
    deck = {
      ...deck,
      slides: [0, 1, 2].map((i) => ({ ...base, id: `s${i}`, section: i < 2 ? 'Intro' : 'Body' })),
    };
    const fade = { ...blankTransition(), kind: 'fade' as const, durationMs: 900 };
    deck = applyTransitionToSection(deck, 0, fade);
    expect(deck.slides[0]!.transition.kind).toBe('fade');
    expect(deck.slides[1]!.transition.kind).toBe('fade');
    if (deck.slides[2]) expect(deck.slides[2].transition.kind).toBe('none');
    deck = paintTransition(deck, 0, deck.slides.length - 1);
    expect(deck.slides.at(-1)?.transition.durationMs).toBe(900);
    deck = removeTransition(deck, 0);
    expect(deck.slides[0]!.transition.kind).toBe('none');
    deck = applyTransition(deck, 0, { ...blankTransition(), kind: 'morph' });
    expect(morphPairing(deck)).toEqual([
      { index: 0, paired: false, note: 'First slide has no Morph partner; plays as fade' },
    ]);
    expect(transitionSummary(fade)).toContain('Fade');
  });
});
