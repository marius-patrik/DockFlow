import { describe, expect, test } from 'bun:test';
import { breakMediaLink } from '../../../packages/client/src/lib/break-media-link';
import { captionAt } from '../../../packages/client/src/lib/caption-at';
import { classifyMediaSource } from '../../../packages/client/src/lib/classify-media-source';
import { makeMediaShape } from '../../../packages/client/src/lib/make-media-shape';
import { mediaInventory } from '../../../packages/client/src/lib/media-inventory';
import { parseWebVtt } from '../../../packages/client/src/lib/parse-web-vtt';
import { playbackPlan } from '../../../packages/client/src/lib/playback-plan';
import { searchStockVideos } from '../../../packages/client/src/lib/search-stock-videos';
import { blankDeck, slideDeckSchema } from '../../../packages/client/src/lib/slide-model';
import { svgToShapes } from '../../../packages/client/src/lib/svg-to-shapes';
import { validateTrim } from '../../../packages/client/src/lib/validate-trim';

describe('slide media', () => {
  test('classifies youtube/vimeo/direct and refuses unsafe', () => {
    expect(classifyMediaSource('https://www.youtube.com/watch?v=dQw4w9WgXcQ').embedUrl).toContain(
      'youtube-nocookie.com/embed/dQw4w9WgXcQ',
    );
    expect(classifyMediaSource('https://vimeo.com/123456').kind).toBe('vimeo');
    expect(classifyMediaSource('https://x.test/clip.mp4').playable).toBe(true);
    expect(classifyMediaSource('https://x.test/clip.wmv').playable).toBe(false);
    expect(classifyMediaSource('javascript:alert(1)').kind).toBe('unsafe');
    expect(classifyMediaSource('https://x.test/song.mp3').kind).toBe('directAudio');
  });

  test('trim/fade/playback plan', () => {
    const deck = blankDeck();
    const shape = {
      ...makeMediaShape('video', 'https://x.test/a.mp4', deck),
      mediaDurationSec: 60,
      mediaTrimStartSec: 5,
      mediaTrimEndSec: 25,
      mediaFadeInSec: 2,
      mediaLoop: true,
      mediaStart: 'automatically' as const,
    };
    expect(validateTrim(shape).effectiveDurationSec).toBe(20);
    expect(validateTrim({ ...shape, mediaTrimStartSec: 90 }).valid).toBe(false);
    const plan = playbackPlan(shape);
    expect(plan.autoplay).toBe(true);
    expect(plan.loop).toBe(true);
  });

  test('webvtt parse + cue at', () => {
    const cues = parseWebVtt(
      'WEBVTT\n\n00:00.000 --> 00:02.500\nHello <b>there</b>\n\n00:03.000 --> 00:04.000\nWorld\n',
    );
    expect(cues).toHaveLength(2);
    expect(captionAt(cues, 1)?.text).toBe('Hello there');
    expect(captionAt(cues, 2.7)).toBeNull();
  });

  test('inventory, break link, stock search, svg convert', () => {
    const deck = blankDeck();
    const video = makeMediaShape('video', 'data:video/mp4;base64,AAAA', deck, 'Clip');
    const withMedia = slideDeckSchema.parse({
      ...deck,
      slides: [{ ...deck.slides[0], shapes: [video, makeMediaShape('cameo', '', deck)] }],
    });
    const inv = mediaInventory(withMedia);
    expect(inv.items).toHaveLength(2);
    expect(inv.totalEmbeddedBytes).toBeGreaterThan(0);
    expect(breakMediaLink(video).mediaSource).toBe('');
    expect(searchStockVideos('nat').map((s) => s.category)).toContain('Nature');
    const shapes = svgToShapes(
      '<svg><rect x="10" y="10" width="100" height="50" fill="#ff0000"/><circle cx="50" cy="50" r="20"/><text x="5" y="5">Hi</text></svg>',
      deck,
    );
    expect(shapes.map((s) => s.kind)).toEqual(['rect', 'ellipse', 'text']);
  });
});
