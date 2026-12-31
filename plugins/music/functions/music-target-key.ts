import type { MusicFocusTarget } from './music-shell';

export function musicTargetKey(target: MusicFocusTarget): string {
  return `music-${target.kind}:${target.id}`;
}
