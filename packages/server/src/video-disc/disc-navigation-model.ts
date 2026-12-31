import { mplsChapters } from '@dockflow/client/lib/mpls-chapters';
import { mplsPlaybackPlan } from '@dockflow/client/lib/mpls-playback-plan';
import { loadDiscNavigation } from './load-disc-navigation';

/** Full parsed navigation model for agents (no extraction). */
export async function discNavigationModel(abs: string) {
  const { source, playlists, dvd } = await loadDiscNavigation(abs);
  const { inspection } = source;
  return {
    kind: inspection.kind,
    label: inspection.label,
    source: inspection.source,
    region: inspection.region,
    menus: inspection.menus,
    encryption: inspection.encryption,
    titles: inspection.titles,
    playlists: playlists.map(({ titleId, file, playlist }) => ({
      titleId,
      file,
      version: playlist.version,
      playbackType: playlist.playbackType,
      totalDurationSec: playlist.totalDurationSec,
      angleCount: playlist.angleCount,
      segments: mplsPlaybackPlan(playlist, 1),
      playItems: playlist.playItems,
      subPaths: playlist.subPaths,
      marks: playlist.marks,
      chapters: mplsChapters(playlist),
    })),
    dvd: dvd
      ? {
          regionMask: dvd.vmg.regionMask,
          allowedRegions: dvd.vmg.allowedRegions,
          titleSetCount: dvd.vmg.titleSetCount,
          titles: dvd.vmg.titles.map((entry) => {
            const plan = dvd.plans.get(entry.titleNumber);
            const vts = dvd.vtsByNumber.get(entry.vtsNumber);
            return {
              ...entry,
              durationSec: plan?.durationSec ?? null,
              angleCount: plan?.angleCount ?? entry.angleCount,
              chapters: plan?.chapters ?? [],
              cells: plan?.cells ?? [],
              video: vts?.video ?? null,
              audioStreams: vts?.audioStreams ?? [],
              subpictureStreams: vts?.subpictureStreams ?? [],
            };
          }),
        }
      : null,
  };
}
