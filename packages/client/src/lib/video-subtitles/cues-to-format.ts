import type { Cue } from '../video-more';
import { cuesToAss } from './cues-to-ass';
import { cuesToSrt } from './cues-to-srt';
import { cuesToVtt } from './cues-to-vtt';

export function cuesToFormat(cues: Cue[], format: 'srt' | 'vtt' | 'ass'): string {
  return format === 'vtt' ? cuesToVtt(cues) : format === 'ass' ? cuesToAss(cues) : cuesToSrt(cues);
}
