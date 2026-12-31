import { describe, expect, test } from 'bun:test';
import { buildConvertArgs } from '../../../packages/client/src/lib/build-convert-args';
import { buildExtractArgs } from '../../../packages/client/src/lib/build-extract-args';
import { concatListContent } from '../../../packages/client/src/lib/concat-list-content';
import { outputNameFor } from '../../../packages/client/src/lib/output-name-for';
import { parseProgressSec } from '../../../packages/client/src/lib/parse-progress-sec';
import { profileById } from '../../../packages/client/src/lib/profile-by-id';
import { validateSoutUrl } from '../../../packages/client/src/lib/validate-sout-url';

describe('video convert profiles/args', () => {
  test('mp4 h264 trim + faststart + loudnorm', () => {
    const args = buildConvertArgs({
      inputPath: '/x/in.mkv',
      outputPath: '/x/out.mp4',
      profile: profileById('mp4-h264')!,
      options: { startSec: 5, endSec: 15, loudnessNormalize: true },
    });
    expect(args).toContain('-ss');
    expect(args[args.indexOf('-t') + 1]).toBe('10');
    expect(args.join(' ')).toContain('libx264');
    expect(args.join(' ')).toContain('+faststart');
    expect(args.join(' ')).toContain('loudnorm');
  });
  test('remux copy lossless trim', () => {
    const args = buildConvertArgs({
      inputPath: 'a.mkv',
      outputPath: 'b.mkv',
      profile: profileById('remux-mkv')!,
      options: { startSec: 2 },
    });
    expect(args.join(' ')).toContain('-c:v copy');
    expect(args.join(' ')).toContain('make_zero');
  });
  test('audio-only and gif', () => {
    expect(
      buildConvertArgs({ inputPath: 'a', outputPath: 'b.mp3', profile: profileById('mp3')! }).join(
        ' ',
      ),
    ).toContain('-vn');
    const gif = buildConvertArgs({
      inputPath: 'a',
      outputPath: 'b.gif',
      profile: profileById('gif')!,
    });
    expect(gif.join(' ')).toContain('fps=12');
    expect(gif.join(' ')).toContain('-an');
  });
  test('two-pass pass1 null', () => {
    const p = { ...profileById('mp4-h264')!, videoBitrateKbps: 4000 };
    const args = buildConvertArgs({
      inputPath: 'a',
      outputPath: 'b.mp4',
      profile: p,
      pass: 1,
      passLogPrefix: '/tmp/p',
    });
    expect(args.slice(-3)).toEqual(['-f', 'null', '/dev/null']);
  });
  test('extract + concat + names + progress + sout', () => {
    expect(
      buildExtractArgs({
        inputPath: 'a',
        outputPath: 'f%04d.jpg',
        kind: 'frames',
        everySec: 5,
      }).join(' '),
    ).toContain('fps=1/5');
    expect(concatListContent(["/a'b.mkv"])).toContain("file '/a'\\''b.mkv'");
    expect(outputNameFor('My Movie!.mkv', profileById('mp4-h264')!)).toBe('My Movie_.mp4');
    expect(parseProgressSec('out_time_ms=2500000')).toBe(2.5);
    expect(validateSoutUrl('rtmp://example.com/live/key').ok).toBe(true);
    expect(validateSoutUrl('http://example.com/x').ok).toBe(false);
    expect(validateSoutUrl('srt://host:9000').ok).toBe(true);
  });
});
