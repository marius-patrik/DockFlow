import type {
  DynamicMix,
  DynamicMixKind,
  Scored,
} from '@dockflow/plugin-music/functions/music-dynamic-mixes';
import { foldLibraryText } from './fold-library-text';

export function finish(
  kind: DynamicMixKind,
  title: string,
  subtitle: string,
  seed: string,
  generatedFor: string,
  picked: Scored[],
  external: DynamicMix['external'] = [],
): DynamicMix {
  return {
    kind,
    title,
    subtitle,
    seed,
    generatedFor,
    trackIds: picked.map((row) => row.track.id),
    external,
    reasons: Object.fromEntries(picked.map((row) => [row.track.id, row.reason])),
    stats: {
      tracks: picked.length,
      artists: new Set(picked.map((row) => foldLibraryText(row.track.artist))).size,
      durationMs: picked.reduce((sum, row) => sum + (row.track.durationMs ?? 0), 0),
      external: external.length,
    },
  };
}
