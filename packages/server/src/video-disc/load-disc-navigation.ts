import path from 'node:path';
import { dvdTitlePlan } from '@dockflow/client/lib/dvd-title-plan';
import { formatDiscTime } from '@dockflow/client/lib/format-disc-time';
import { mplsChapters } from '@dockflow/client/lib/mpls-chapters';
import { mplsPlaybackPlan } from '@dockflow/client/lib/mpls-playback-plan';
import { parseDvdVmgIfo } from '@dockflow/client/lib/parse-dvd-vmg-ifo';
import { parseDvdVtsIfo } from '@dockflow/client/lib/parse-dvd-vts-ifo';
import { parseMpls } from '@dockflow/client/lib/parse-mpls';
import type { DvdTitlePlan, DvdVts } from '@dockflow/client/lib/video-disc-navigation';
import { type DiscNavigation, type DvdNav, type PlaylistNav } from './disc-source-types';
import { loadDiscSource } from './load-disc-source';
import { upperPath } from './upper-path';

export async function loadDiscNavigation(abs: string): Promise<DiscNavigation> {
  const source = await loadDiscSource(abs);
  const { inspection } = source;
  const playlists: PlaylistNav[] = [];
  let dvd: DvdNav | null = null;

  if (inspection.kind === 'bluray') {
    const entryByUpper = new Map(source.entries.map((e) => [upperPath(e.path), e]));
    let longest: { titleId: string; bytes: number } | null = null;
    for (const title of inspection.titles.filter((t) => t.kind === 'bluray-playlist')) {
      const file = title.files[0]!;
      const bytes = await source.read(file);
      const playlist = bytes ? parseMpls(bytes) : null;
      if (!playlist || playlist.playItems.length === 0) {
        title.detail = 'Playlist structure could not be parsed; play a stream instead.';
        continue;
      }
      playlists.push({ titleId: title.id, file, playlist });
      const plan = mplsPlaybackPlan(playlist, 1);
      const clipFiles = [...new Set(plan.map((s) => s.clipFile))];
      title.playable = true;
      title.files = clipFiles.map((f) => entryByUpper.get(upperPath(f))?.path ?? f);
      title.durationSec = playlist.totalDurationSec;
      title.angleCount = playlist.angleCount;
      title.chapters = mplsChapters(playlist);
      title.label = `Playlist ${path.basename(file)} · ${formatDiscTime(playlist.totalDurationSec)}`;
      title.detail =
        `${plan.length} segments in playlist order: ` +
        plan.map((s) => `${s.clip} (${formatDiscTime(s.durationSec)})`).join(' → ') +
        (playlist.angleCount > 1 ? ` · ${playlist.angleCount} angles` : '') +
        (playlist.subPaths.length > 0 ? ` · ${playlist.subPaths.length} subpath(s)` : '');
      const bytesTotal = title.files.reduce(
        (sum, f) => sum + (entryByUpper.get(upperPath(f))?.sizeBytes ?? 0),
        0,
      );
      title.sizeBytes = bytesTotal;
      if (!longest || bytesTotal > longest.bytes)
        longest = { titleId: title.id, bytes: bytesTotal };
    }
    if (longest) {
      const largestStream = Math.max(
        0,
        ...inspection.titles.filter((t) => t.kind === 'bluray-stream').map((t) => t.sizeBytes),
      );
      if (longest.bytes >= largestStream) {
        for (const title of inspection.titles) title.mainFeature = title.id === longest.titleId;
      }
    }
    if (playlists.length > 0)
      inspection.menus = {
        ...inspection.menus,
        status: `${inspection.menus.status} ${playlists.length} playlist(s) parsed: playback order, chapters and angles are available and playlists play directly.`,
      };
  }

  if (inspection.kind === 'dvd') {
    const vmgBytes = await source.read('VIDEO_TS/VIDEO_TS.IFO');
    const vmg = vmgBytes ? parseDvdVmgIfo(vmgBytes) : null;
    if (vmg && vmg.titles.length > 0) {
      const vtsByNumber = new Map<number, DvdVts>();
      for (const vtsNumber of new Set(vmg.titles.map((t) => t.vtsNumber))) {
        const padded = String(vtsNumber).padStart(2, '0');
        const bytes = await source.read(`VIDEO_TS/VTS_${padded}_0.IFO`);
        const vts = bytes ? parseDvdVtsIfo(bytes) : null;
        if (vts) vtsByNumber.set(vtsNumber, vts);
      }
      const plans = new Map<number, DvdTitlePlan>();
      const entryByUpper = new Map(source.entries.map((e) => [upperPath(e.path), e]));
      const titles = vmg.titles.map((entry) => {
        const plan = dvdTitlePlan(vmg, vtsByNumber, entry.titleNumber, 1);
        if (plan) plans.set(entry.titleNumber, plan);
        const padded = String(entry.vtsNumber).padStart(2, '0');
        const files = source.entries
          .filter((e) => new RegExp(`^VIDEO_TS/VTS_${padded}_[1-9]\\.VOB$`, 'i').test(e.path))
          .sort((a, b) => a.path.localeCompare(b.path))
          .map((e) => e.path);
        const vts = vtsByNumber.get(entry.vtsNumber);
        const detail = vts
          ? [
              `${vts.video.standard} ${vts.video.aspect}`,
              ...vts.audioStreams.map((s) => s.label),
              ...vts.subpictureStreams.map((s) => `subs ${s.label}`),
            ].join(' · ')
          : undefined;
        return {
          id: `title-${entry.titleNumber}`,
          kind: 'dvd-title' as const,
          label: plan
            ? `Title ${entry.titleNumber} · ${formatDiscTime(plan.durationSec)}`
            : `Title ${entry.titleNumber}`,
          files,
          sizeBytes: files.reduce(
            (sum, f) => sum + (entryByUpper.get(upperPath(f))?.sizeBytes ?? 0),
            0,
          ),
          mainFeature: false,
          playable: files.length > 0,
          durationSec: plan?.durationSec,
          angleCount: plan?.angleCount ?? entry.angleCount,
          chapters: plan?.chapters,
          detail,
        };
      });
      const longest = titles.reduce<(typeof titles)[number] | null>(
        (best, t) => (!best || (t.durationSec ?? 0) > (best.durationSec ?? 0) ? t : best),
        null,
      );
      if (longest) longest.mainFeature = true;
      inspection.titles = titles;
      inspection.region =
        vmg.allowedRegions.length === 8
          ? 'Region-free disc (IFO region mask 0x00). Dockflow does not enforce region coding on unencrypted titles.'
          : `IFO region mask allows region(s) ${vmg.allowedRegions.join(', ')} only. Dockflow reports this and does not enforce region coding on unencrypted titles.`;
      inspection.menus = {
        ...inspection.menus,
        status:
          'DVD menus (IFO navigation programs) are listed, not executed; titles, chapters, angles, audio/subtitle streams and region are read from the IFO tables and titles play directly.',
      };
      dvd = { vmg, vtsByNumber, plans };
    }
  }

  return { source, playlists, dvd };
}
