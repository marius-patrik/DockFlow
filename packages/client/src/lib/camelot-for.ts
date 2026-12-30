import { CAMELOT_MAJOR, CAMELOT_MINOR } from './music-analysis';

export function camelotFor(pitchClass: number, mode: 'major' | 'minor'): string {
  return (mode === 'major' ? CAMELOT_MAJOR : CAMELOT_MINOR)[pitchClass] ?? '';
}
