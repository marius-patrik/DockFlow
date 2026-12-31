import type { CadStoryboard } from './render-types';

export function defaultStoryboard(
  id = 'storyboard-1',
  name = 'Storyboard',
  kind: CadStoryboard['kind'] = 'presentation',
): CadStoryboard {
  return { id, name, kind, durationSec: 6, fps: 24, trailLines: true, actions: [] };
}
