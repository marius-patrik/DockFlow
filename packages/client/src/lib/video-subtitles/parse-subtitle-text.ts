import type { Cue } from '../video-more';
import { parseAss } from './parse-ass';
import { parseMicroDvd } from './parse-micro-dvd';
import { parseMpl2 } from './parse-mpl2';
import { parseSbv } from './parse-sbv';
import { parseSrtVtt } from './parse-srt-vtt';
import { parseSubViewer } from './parse-sub-viewer';
import { parseTtml } from './parse-ttml';
import type { SubtitleFormat } from './part-01';

/** Parse any supported external subtitle format into sorted cues. */
export function parseSubtitleText(
  content: string,
  format: SubtitleFormat,
  options: { fps?: number } = {},
): Cue[] {
  const cues =
    format === 'ass'
      ? parseAss(content)
      : format === 'sub'
        ? // SubViewer shares the .sub extension; its timing lines decide.
          /^\d+:\d{2}:\d{2}\.\d+,\d+:\d{2}:\d{2}/m.test(content)
          ? parseSubViewer(content)
          : parseMicroDvd(content, options.fps ?? 25)
        : format === 'sbv'
          ? parseSbv(content)
          : format === 'ttml'
            ? parseTtml(content)
            : format === 'mpl2'
              ? parseMpl2(content)
              : parseSrtVtt(content);
  return cues.filter((cue) => cue.endSec > cue.startSec).sort((a, b) => a.startSec - b.startSec);
}
