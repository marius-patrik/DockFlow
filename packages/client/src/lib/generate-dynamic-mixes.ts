import {
  DYNAMIC_MIX_KINDS,
  type DynamicMix,
  type MixHistoryLike,
  type MixOptions,
  type MixTrackLike,
} from '@dockflow/plugin-music/functions/music-dynamic-mixes';
import { generateDynamicMix } from './generate-dynamic-mix';

export function generateDynamicMixes(
  tracks: readonly MixTrackLike[],
  history: readonly MixHistoryLike[],
  options: MixOptions = {},
): DynamicMix[] {
  return DYNAMIC_MIX_KINDS.map((kind) => generateDynamicMix(kind, tracks, history, options));
}
