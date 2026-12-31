import type { Cue } from '../video-more';
import { assStamp } from './ass-stamp';

export function cuesToAss(cues: Cue[], title = 'Dockflow subtitles'): string {
  const header = [
    '[Script Info]',
    `Title: ${title}`,
    'ScriptType: v4.00+',
    'PlayResX: 1920',
    'PlayResY: 1080',
    '',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    'Style: Default,Arial,54,&H00FFFFFF,&H0000FFFF,&H00000000,&H64000000,0,0,0,0,100,100,0,0,1,2,1,2,40,40,40,1',
    '',
    '[Events]',
    'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
  ].join('\n');
  const lines = cues.map(
    (cue) =>
      `Dialogue: 0,${assStamp(cue.startSec)},${assStamp(cue.endSec)},Default,,0,0,0,,${cue.text.replace(/\n/g, '\\N')}`,
  );
  return `${header}\n${lines.join('\n')}\n`;
}
