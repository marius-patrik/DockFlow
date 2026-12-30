import type { EndAction, EndBehaviour } from './video-playback';

/** End-of-media decision; queue loop modes win over the setting. */
export function decideEndAction(input: {
  behaviour: EndBehaviour;
  loop: 'off' | 'one' | 'all';
  hasNext: boolean;
}): EndAction {
  if (input.loop === 'one') return 'restart';
  if (input.behaviour === 'loop') return 'restart';
  if (input.behaviour === 'stop') return 'stop';
  if (input.behaviour === 'library') return input.hasNext ? 'next' : 'library';
  return input.hasNext ? 'next' : 'none';
}
