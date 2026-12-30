import { DYNAMIC_MIX_KINDS } from '@dockflow/plugin-music/functions/music-dynamic-mixes';

export function dynamicMixCatalogue() {
  return DYNAMIC_MIX_KINDS.map((kind) => ({
    kind,
    period:
      kind === 'daily' || kind === 'onRepeat'
        ? 'daily'
        : kind === 'weekly' || kind === 'discover' || kind === 'releaseRadar' || kind === 'blend'
          ? 'weekly'
          : 'on-demand',
    needs:
      kind === 'blend'
        ? 'second taste profile (blendArtists)'
        : kind === 'releaseRadar'
          ? 'followedArtists'
          : kind === 'smartShuffle'
            ? 'seedTrackId (optional)'
            : kind === 'mood'
              ? 'mood (focus|workout|chill)'
              : kind === 'timeCapsule'
                ? 'decade (optional)'
                : 'library + history',
  }));
}
