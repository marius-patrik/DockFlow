import { explicitBadge } from '@dockflow/lib/explicit-badge';

/** Explicit-content filter over title/album markers (enrichment badge). */
export function filterExplicit<
  T extends {
    title: string;
    album?: string | null | undefined;
    explicitness?: string | null | undefined;
  },
>(tracks: readonly T[], enabled: boolean): T[] {
  if (!enabled) return [...tracks];
  return tracks.filter(
    (track) =>
      track.explicitness !== 'explicit' &&
      explicitBadge(track.title, track.album ?? '') !== 'explicit',
  );
}
