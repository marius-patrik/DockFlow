import type { Cue } from '../video-more';
import type { CueIssue } from './part-01';

export function validateCues(cues: Cue[]): CueIssue[] {
  const issues: CueIssue[] = [];
  cues.forEach((cue, index) => {
    if (!cue.text.trim()) issues.push({ index, message: 'empty text' });
    if (cue.endSec <= cue.startSec) issues.push({ index, message: 'ends before it starts' });
    if (cue.endSec - cue.startSec > 10) issues.push({ index, message: 'longer than 10s' });
    const previous = cues[index - 1];
    if (previous && cue.startSec < previous.endSec)
      issues.push({ index, message: 'overlaps previous cue' });
    if (cue.text.split('\n').some((line) => line.length > 42))
      issues.push({ index, message: 'line longer than 42 characters' });
  });
  return issues;
}
