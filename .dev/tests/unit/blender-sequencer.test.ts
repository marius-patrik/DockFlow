import { describe, expect, test } from 'bun:test';
import { defaultStrip } from '../../../packages/client/src/lib/blender/default-strip';
import { evaluateSequencer } from '../../../packages/client/src/lib/blender/evaluate-sequencer';
import { normalizeSequencer } from '../../../packages/client/src/lib/blender/normalize-sequencer';
import { defaultSceneDocument } from '../../../packages/client/src/lib/blender/scene-types';
import { SEQUENCER_CATALOGUE } from '../../../packages/client/src/lib/blender/sequencer';
import { applySequencerOperator } from '../../../packages/client/src/lib/blender/sequencer-operators';
import { sequencerPlan } from '../../../packages/client/src/lib/blender/sequencer-plan';
import { snapFrame } from '../../../packages/client/src/lib/blender/snap-frame';
import { sourceFrameAt } from '../../../packages/client/src/lib/blender/source-frame-at';

describe('blender video sequencer', () => {
  test('normalize repairs junk and defaults strips', () => {
    const document = defaultSceneDocument();
    document.sequencer = {
      fps: 99999,
      frameStart: 10,
      frameEnd: 2,
      strips: [{ id: 'a', type: 'bogus', channel: -3, durationFrames: 0, speed: 0 }],
    } as never;
    const sequencer = normalizeSequencer(document);
    expect(sequencer.fps).toBe(240);
    expect(sequencer.frameEnd).toBe(10);
    expect(sequencer.strips[0]?.type).toBe('colour');
    expect(sequencer.strips[0]?.channel).toBe(1);
    expect(sequencer.strips[0]?.durationFrames).toBe(1);

    const fresh = defaultSceneDocument();
    const defaults = normalizeSequencer(fresh);
    expect(defaults.strips.map((s) => s.type)).toEqual(['colour', 'text', 'sound']);
    expect(SEQUENCER_CATALOGUE.stripTypes).toContain('meta');
    expect(SEQUENCER_CATALOGUE.operators.length).toBe(30);
  });

  test('source mapping: speed, reverse, freeze, retiming', () => {
    const strip = defaultStrip('movie', {
      startFrame: 10,
      durationFrames: 100,
      sourceStartFrame: 5,
      sourceDurationFrames: 100,
      speed: 2,
    });
    expect(sourceFrameAt(strip, 10)).toBe(5);
    expect(sourceFrameAt(strip, 20)).toBe(25);
    strip.reverse = true;
    strip.speed = 1;
    expect(sourceFrameAt(strip, 10)).toBe(104);
    strip.freezeFrame = 42;
    expect(sourceFrameAt(strip, 50)).toBe(42);
    strip.freezeFrame = -1;
    strip.reverse = false;
    strip.retimingKeys = [
      { frame: 0, sourceFrame: 5 },
      { frame: 10, sourceFrame: 25 },
    ];
    expect(sourceFrameAt(strip, 15)).toBe(15);
  });

  test('evaluation blends, fades, audio keys, text and scopes', () => {
    const document = defaultSceneDocument();
    const sequencer = normalizeSequencer(document);
    const colour = sequencer.strips[0];
    const text = sequencer.strips[1];
    const sound = sequencer.strips[2];
    if (!colour || !text || !sound) throw new Error('defaults missing');
    colour.color = [1, 0, 0, 1];
    colour.fadeInFrames = 10;
    text.text.body = 'Hello';
    sound.sound.volumeKeys = [
      { frame: 1, value: 0 },
      { frame: 11, value: 1 },
    ];
    sound.sound.pan = 0.5;
    const evaluation = evaluateSequencer(document, 6);
    expect(evaluation.activeStrips.length).toBe(3);
    expect(evaluation.texts[0]?.body).toBe('Hello');
    expect(evaluation.audio[0]?.volume).toBeCloseTo(0.5, 5);
    expect(evaluation.audio[0]?.pan).toBe(0.5);
    expect(evaluation.meanColor[0]).toBeGreaterThan(0.5);
    expect(evaluation.scopes.histogram.reduce((a, b) => a + b, 0)).toBe(3);
    expect(evaluation.scopes.luma).toBeGreaterThan(0);
  });

  test('modifiers and effect warnings', () => {
    const document = defaultSceneDocument();
    normalizeSequencer(document);
    applySequencerOperator(document, 'addModifier', { modifierType: 'brightContrast' });
    const strip = document.sequencer?.strips[0];
    const modifier = strip?.modifiers[0];
    if (modifier) modifier.params = { brightness: 0.2, contrast: 0 };
    const before = evaluateSequencer(document, 24).meanColor[0];
    expect(before).toBeGreaterThan(0.15);
    const result = applySequencerOperator(document, 'addEffect', { effectType: 'wipe' });
    expect(result.evaluation.warnings.some((w) => w.includes('no inputs'))).toBe(false);
    const orphan = defaultStrip('effect', { name: 'Orphan' });
    document.sequencer?.strips.push(orphan);
    expect(evaluateSequencer(document, 24).warnings.some((w) => w.includes('Orphan'))).toBe(true);
  });

  test('operators: split, slip, slide, transition, meta, clipboard', () => {
    const document = defaultSceneDocument();
    normalizeSequencer(document);
    const split = applySequencerOperator(document, 'splitStrip', { frame: 24 });
    expect(split.message).toContain('Soft cut');
    expect(document.sequencer?.strips.length).toBe(4);
    expect(() => applySequencerOperator(document, 'splitStrip', { frame: 9999 })).toThrow();
    applySequencerOperator(document, 'slipStrip', { amount: 5 });
    applySequencerOperator(document, 'slideStrip', { amount: 2 });
    applySequencerOperator(document, 'addTransition', { amount: 8 });
    applySequencerOperator(document, 'copyStrip');
    const pasted = applySequencerOperator(document, 'pasteStrip', { frame: 200 });
    expect(pasted.message).toContain('200');
    applySequencerOperator(document, 'selectStrip', {
      stripId: document.sequencer?.strips[0]?.id,
    });
    const meta = applySequencerOperator(document, 'groupMeta');
    expect(meta.message).toContain('Grouped');
    const ungrouped = applySequencerOperator(document, 'ungroupMeta');
    expect(ungrouped.message).toContain('Ungrouped');
  });

  test('plan, conflicts, markers, snap, multicam, preview range', () => {
    const document = defaultSceneDocument();
    const sequencer = normalizeSequencer(document);
    sequencer.strips.push(
      defaultStrip('movie', { id: 'm1', name: 'Cam A', channel: 5, durationFrames: 48 }),
      defaultStrip('movie', {
        id: 'm2',
        name: 'Cam B',
        channel: 5,
        startFrame: 24,
        durationFrames: 48,
      }),
    );
    const plan = sequencerPlan(document);
    expect(plan.frameCount).toBe(96);
    expect(plan.durationSeconds).toBe(4);
    expect(plan.conflicts.some((c) => c.includes('Cam A'))).toBe(true);
    applySequencerOperator(document, 'addMarker', { frame: 50, name: 'Cut' });
    expect(snapFrame(document, 52)).toBe(50);
    applySequencerOperator(document, 'setPreviewRange', { frame: 10, amount: 33 });
    expect(sequencerPlan(document).frameCount).toBe(24);
    applySequencerOperator(document, 'multicamSelect', { stripId: 'm2' });
    const camA = document.sequencer?.strips.find((s) => s.id === 'm1');
    const camB = document.sequencer?.strips.find((s) => s.id === 'm2');
    expect(camA?.muted).toBe(true);
    expect(camB?.muted).toBe(false);
  });
});
