import { describe, expect, test } from 'bun:test';
import {
  addAnimation,
  animationPane,
  animationsCatalogue,
  animationTags,
  animationTimingSummary,
  animationUnits,
  changeAnimation,
  clickStepCount,
  copyAnimationsToSlide,
  editMotionPath,
  effectiveAnimations,
  motionPathLengthIn,
  motionPathSvg,
  normalizeAnimationEntry,
  paintAnimations,
  patchAnimation,
  removeAllAnimations,
  removeAnimation,
  reorderAnimation,
  shapePlayback,
  validateTrigger,
} from '../../../plugins/slide/functions/slide-animations';
import { blankDeck, slideShapeSchema } from '../../../plugins/slide/functions/slide-model';

function shape(id: string, text = 'Hello brave world') {
  return slideShapeSchema.parse({ id, kind: 'text', x: 1, y: 1, w: 4, h: 1, text });
}

function slideWith() {
  const deck = blankDeck();
  const slide = { ...deck.slides[0], shapes: [shape('a'), shape('b', 'Second')] } as NonNullable<
    (typeof deck.slides)[number]
  >;
  return { deck: { ...deck, slides: [slide, { ...slide, id: 's2' }] }, slide };
}

describe('slide animations', () => {
  test('catalogue covers entrance/emphasis/exit/path PowerPoint sets', () => {
    const c = animationsCatalogue();
    expect(c.counts.entrance).toBeGreaterThanOrEqual(44);
    expect(c.counts.emphasis).toBeGreaterThanOrEqual(24);
    expect(c.counts.exit).toBe(c.counts.entrance);
    expect(c.counts.path).toBeGreaterThanOrEqual(20);
    const ids = c.effects.map((e) => `${e.category}:${e.id}`);
    expect(new Set(ids).size).toBe(ids.length);
    expect(c.effects.some((e) => e.id === 'movie-credits')).toBe(true);
    expect(c.effects.some((e) => e.id === 'brush-on-underline')).toBe(true);
    expect(c.effects.some((e) => e.id === 'path-heart')).toBe(true);
  });

  test('normalize prunes direction and junk', () => {
    const e = normalizeAnimationEntry({
      category: 'entrance',
      effect: 'fade',
      direction: 'left',
      sound: 'bogus',
    });
    expect(e.direction).toBe('none');
    expect(e.sound).toBe('none');
    expect(normalizeAnimationEntry({ category: 'exit', effect: 'nope' }).effect).toBe('disappear');
    expect(
      normalizeAnimationEntry({ category: 'entrance', effect: 'fly-in', direction: 'left' })
        .direction,
    ).toBe('left');
  });

  test('legacy single animation reads as one-item list', () => {
    const s = shape('x');
    s.animation = { effect: 'zoom', start: 'after-previous', durationMs: 900, delayMs: 100 };
    const list = effectiveAnimations(s);
    expect(list).toHaveLength(1);
    expect(list[0]?.effect).toBe('zoom');
    expect(list[0]?.start).toBe('after-previous');
  });

  test('add/change/remove/reorder/painter keep timing and mirror legacy', () => {
    let { slide } = slideWith();
    slide = addAnimation(slide, 'a', 'entrance', 'fly-in');
    slide = addAnimation(slide, 'a', 'emphasis', 'spin');
    slide = addAnimation(slide, 'a', 'exit', 'fade-out');
    let a = slide.shapes[0] as NonNullable<(typeof slide.shapes)[number]>;
    expect(effectiveAnimations(a)).toHaveLength(3);
    expect(a.animation.effect).toBe('fly-in');
    const spin = effectiveAnimations(a)[1] as NonNullable<
      ReturnType<typeof effectiveAnimations>[number]
    >;
    slide = patchAnimation(slide, 'a', spin.id, { durationMs: 1500, repeatCount: 2 });
    slide = changeAnimation(slide, 'a', spin.id, 'emphasis', 'pulse');
    a = slide.shapes[0] as typeof a;
    const pulse = effectiveAnimations(a)[1] as typeof spin;
    expect(pulse.effect).toBe('pulse');
    expect(pulse.durationMs).toBe(1500);
    expect(pulse.repeatCount).toBe(2);
    slide = reorderAnimation(slide, 'a', pulse.id, -1);
    a = slide.shapes[0] as typeof a;
    expect(effectiveAnimations(a)[0]?.effect).toBe('pulse');
    slide = paintAnimations(slide, 'a', 'b');
    expect(effectiveAnimations(slide.shapes[1] as typeof a)).toHaveLength(3);
    slide = removeAnimation(slide, 'a', pulse.id);
    expect(effectiveAnimations(slide.shapes[0] as typeof a)).toHaveLength(2);
    slide = removeAllAnimations(slide);
    expect(effectiveAnimations(slide.shapes[0] as typeof a)).toHaveLength(0);
    expect((slide.shapes[0] as typeof a).animation.effect).toBe('none');
  });

  test('pane groups, tags, steps, timing', () => {
    let { slide } = slideWith();
    slide = addAnimation(slide, 'a', 'entrance', 'fade');
    slide = addAnimation(slide, 'b', 'entrance', 'zoom');
    const bEntry = effectiveAnimations(slide.shapes[1] as never)[0] as { id: string };
    slide = patchAnimation(slide, 'b', bEntry.id, { start: 'with-previous' });
    slide = addAnimation(slide, 'b', 'exit', 'fade-out');
    const pane = animationPane(slide);
    expect(pane.map((r) => r.clickGroup)).toEqual([1, 1, 2]);
    expect(clickStepCount(slide)).toBe(2);
    expect(animationTags(slide)).toEqual({ a: [1], b: [1, 2] });
    expect(animationTimingSummary(slide).effectCount).toBe(3);
  });

  test('playback visibility entrance/exit/dim and keyframes', () => {
    let { slide } = slideWith();
    slide = addAnimation(slide, 'a', 'entrance', 'bounce');
    slide = addAnimation(slide, 'a', 'exit', 'fade-out');
    const a = slide.shapes[0] as NonNullable<(typeof slide.shapes)[number]>;
    expect(shapePlayback(slide, a, 0).visible).toBe(false);
    const atOne = shapePlayback(slide, a, 1);
    expect(atOne.visible).toBe(true);
    expect(atOne.animation).toContain('500ms');
    expect(atOne.keyframes).toContain('@keyframes');
    expect(shapePlayback(slide, a, 2).visible).toBe(false);
  });

  test('motion path geometry and point editing', () => {
    let { slide } = slideWith();
    slide = addAnimation(slide, 'a', 'path', 'path-circle');
    const entry = effectiveAnimations(slide.shapes[0] as never)[0] as never;
    expect(motionPathLengthIn(entry)).toBeGreaterThan(5);
    expect(motionPathSvg(entry)).toContain('Z');
    const moved = editMotionPath(entry, { op: 'move', index: 0, x: 3, y: 3 });
    expect(moved.pathPoints[0]).toEqual({ x: 3, y: 3 });
    const reversed = editMotionPath(entry, { op: 'reverse' });
    expect(reversed.pathReversed).toBe(true);
    const opened = editMotionPath(entry, { op: 'toggleClosed' });
    expect(opened.pathClosed).toBe(false);
    const removed = editMotionPath(moved, { op: 'remove', index: 0 });
    expect(removed.pathPoints.length).toBe(moved.pathPoints.length - 1);
  });

  test('units, triggers, copy to slide', () => {
    const { deck, slide } = slideWith();
    const next = addAnimation(slide, 'a', 'entrance', 'fade');
    const a = next.shapes[0] as NonNullable<(typeof next.shapes)[number]>;
    const entry = effectiveAnimations(a)[0];
    if (!entry) throw new Error('animation entry missing');
    expect(animationUnits(a, { ...entry, sequence: 'by-word' })).toEqual([
      'Hello',
      'brave',
      'world',
    ]);
    expect(animationUnits(a, { ...entry, sequence: 'by-letter' })).toHaveLength(15);
    expect(
      validateTrigger(next, { ...entry, triggerKind: 'click-shape', triggerShapeId: 'b' }),
    ).toContain('Second');
    expect(validateTrigger(next, { ...entry, triggerKind: 'bookmark' })).toContain('bookmark');
    const copied = copyAnimationsToSlide(
      { ...deck, slides: [next, deck.slides[1] as NonNullable<(typeof deck.slides)[number]>] },
      0,
      1,
      'a',
    );
    const copiedShape = copied.slides[1]?.shapes[0];
    if (!copiedShape) throw new Error('copied shape missing');
    expect(effectiveAnimations(copiedShape)).toHaveLength(1);
  });
});
