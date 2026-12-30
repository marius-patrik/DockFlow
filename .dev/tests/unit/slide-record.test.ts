import { describe, expect, test } from 'bun:test';
import { addRecordStroke } from '../../../packages/client/src/lib/add-record-stroke';
import { captionsFromTranscript } from '../../../packages/client/src/lib/captions-from-transcript';
import { captionsToWebVtt } from '../../../packages/client/src/lib/captions-to-web-vtt';
import { clearNarration } from '../../../packages/client/src/lib/clear-narration';
import { clearRecordTiming } from '../../../packages/client/src/lib/clear-record-timing';
import { editCaption } from '../../../packages/client/src/lib/edit-caption';
import { exportVideoPlan } from '../../../packages/client/src/lib/export-video-plan';
import { recordCatalogue } from '../../../packages/client/src/lib/record-catalogue';
import { recordSessionStep } from '../../../packages/client/src/lib/record-session-step';
import { recordSummary } from '../../../packages/client/src/lib/record-summary';
import { setCaptions } from '../../../packages/client/src/lib/set-captions';
import { setNarration } from '../../../packages/client/src/lib/set-narration';
import { teleprompterLines } from '../../../packages/client/src/lib/teleprompter-lines';
import {
  blankDeck,
  blankSlide,
  slideDeckSchema,
} from '../../../plugins/slide/functions/slide-model';

function deck2() {
  const deck = blankDeck();
  return slideDeckSchema.parse({ ...deck, slides: [deck.slides[0], blankSlide('Two')] });
}

describe('slide record engine', () => {
  test('old decks parse with recording defaults', () => {
    const deck = slideDeckSchema.parse({ slides: [{ id: 'a', shapes: [] }] });
    expect(deck.slides[0]!.recording.narrationDataUrl).toBe('');
    expect(deck.recordSettings.quality).toBe('1080p');
  });

  test('narration retake replaces and writes timing; clear slide/all', () => {
    let deck = deck2();
    deck = setNarration(deck, 0, {
      dataUrl: 'data:audio/webm;base64,AA',
      mime: 'audio/webm',
      durationMs: 4200,
    });
    expect(deck.slides[0]!.transition.advanceAfterMs).toBe(4200);
    deck = setNarration(deck, 0, {
      dataUrl: 'data:audio/webm;base64,BB',
      mime: 'audio/webm',
      durationMs: 3000,
    });
    expect(deck.slides[0]!.recording.narrationDataUrl).toContain('BB');
    deck = setNarration(deck, 1, { dataUrl: 'data:x', mime: 'audio/webm', durationMs: 2000 });
    deck = clearNarration(deck, 0);
    expect(deck.slides[0]!.recording.narrationDataUrl).toBe('');
    expect(deck.slides[1]!.recording.narrationDataUrl).not.toBe('');
    deck = clearNarration(deck);
    expect(deck.slides[1]!.recording.narrationDurationMs).toBe(0);
    deck = clearRecordTiming(deck);
    expect(deck.slides[0]!.transition.advanceAfterMs).toBe(0);
  });

  test('ink strokes clamp, cap and clear', () => {
    let deck = deck2();
    deck = addRecordStroke(deck, 0, {
      tool: 'laser',
      color: '#f00',
      points: [
        { x: -1, y: 0.5, tMs: 0 },
        { x: 2, y: 0.6, tMs: 100 },
      ],
    });
    expect(deck.slides[0]!.recording.strokes[0]!.points[0]!.x).toBe(0);
    expect(deck.slides[0]!.recording.strokes[0]!.points[1]!.x).toBe(1);
    deck = addRecordStroke(deck, 0, {
      tool: 'pen',
      color: '#000',
      points: [{ x: 0, y: 0, tMs: 0 }],
    });
    expect(deck.slides[0]!.recording.strokes).toHaveLength(1);
  });

  test('captions from transcript, edit, webvtt', () => {
    const cues = captionsFromTranscript('Hello there. This is slide one! Questions?', 6000);
    expect(cues).toHaveLength(3);
    expect(cues[0]!.startMs).toBe(0);
    expect(cues[2]!.endMs).toBeLessThanOrEqual(6000);
    let deck = setCaptions(deck2(), 0, cues);
    deck = editCaption(deck, 0, 1, 'Edited cue');
    expect(deck.slides[0]!.recording.captions[1]!.text).toBe('Edited cue');
    const vtt = captionsToWebVtt(deck.slides[0]!.recording.captions, 1000);
    expect(vtt.startsWith('WEBVTT')).toBe(true);
    expect(vtt).toContain('00:00:01.000 -->');
    expect(captionsFromTranscript('   ')).toEqual([]);
  });

  test('teleprompter and session machine', () => {
    expect(teleprompterLines('One. Two!\nThree')).toEqual(['One.', 'Two!', 'Three']);
    let s = recordSessionStep({ state: 'idle', slideIndex: 0, elapsedMs: 0 }, 'start', 3, 1);
    expect(s).toEqual({ state: 'recording', slideIndex: 1, elapsedMs: 0 });
    s = recordSessionStep(s, 'pause', 3);
    expect(s.state).toBe('paused');
    s = recordSessionStep(s, 'advance', 3);
    expect(s.slideIndex).toBe(2);
    s = recordSessionStep(s, 'advance', 3);
    expect(s.slideIndex).toBe(2);
    s = recordSessionStep(s, 'stop', 3);
    expect(s.state).toBe('idle');
  });

  test('export plan durations, resolution, cameo, summary', () => {
    let deck = deck2();
    deck = setNarration(deck, 0, { dataUrl: 'data:x', mime: 'audio/webm', durationMs: 4000 });
    deck = {
      ...deck,
      recordSettings: { ...deck.recordSettings, quality: '720p', secondsPerSlide: 5 },
      slides: deck.slides.map((s, i) =>
        i === 0 ? { ...s, recording: { ...s.recording, cameo: true } } : s,
      ),
    };
    const plan = exportVideoPlan(deck);
    expect(plan.height).toBe(720);
    expect(plan.width).toBe(1280);
    expect(plan.slides[0]!.durationMs).toBe(4000);
    expect(plan.slides[1]!.durationMs).toBe(5000);
    expect(plan.totalMs).toBe(9000);
    expect(plan.cameo.enabled).toBe(true);
    expect(plan.cameo.x + plan.cameo.w).toBeLessThanOrEqual(plan.width);
    expect(recordSummary(deck)).toContain('1/2 narrated');
    expect(recordCatalogue().qualities).toContain('480p');
  });
});
