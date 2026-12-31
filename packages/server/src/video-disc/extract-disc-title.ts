import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { buildAudioTrackArgs } from '@dockflow/client/lib/build-audio-track-args';
import { buildDiscExtractArgs } from '@dockflow/client/lib/build-disc-extract-args';
import { dvdTitlePlan } from '@dockflow/client/lib/dvd-title-plan';
import { parseCueSheet } from '@dockflow/client/lib/video-disc-parse-cue-sheet';
import { TRPCError } from '@trpc/server';
import { resolveWorkspacePath } from '../resolve-workspace-path';
import { FFMPEG, FFPROBE } from './disc-source-types';
import { extractDvdTitle } from './extract-dvd-title';
import { extractPlaylist } from './extract-playlist';
import { loadDiscNavigation } from './load-disc-navigation';
import { run } from './run';
import { runFfmpegOrThrow } from './run-ffmpeg-or-throw';
import { slug } from './slug';

export async function extractDiscTitle(
  abs: string,
  titleId: string,
  angle = 1,
): Promise<{ outputPath: string; title: string; angle: number }> {
  const nav = await loadDiscNavigation(abs);
  const { inspection } = nav.source;
  const title = inspection.titles.find((t) => t.id === titleId);
  if (!title) throw new TRPCError({ code: 'NOT_FOUND', message: `Unknown title ${titleId}` });
  if (!title.playable)
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: `${title.label} is structure only; play a stream/title instead`,
    });
  const usedAngle = Math.min(Math.max(1, Math.floor(angle) || 1), title.angleCount ?? 1);
  const playlistNav = nav.playlists.find((p) => p.titleId === titleId);
  const dvdPlan =
    inspection.kind === 'dvd' && nav.dvd
      ? dvdTitlePlan(
          nav.dvd.vmg,
          nav.dvd.vtsByNumber,
          Number(titleId.replace('title-', '')),
          usedAngle,
        )
      : null;
  const navigationExtraction = Boolean(playlistNav || (dvdPlan && dvdPlan.cells.length > 0));
  const outRel = `video-output/disc/${slug(inspection.label)}-${title.id}${navigationExtraction ? `-angle${usedAngle}` : ''}.${title.kind === 'audio-track' ? 'flac' : 'mkv'}`;
  const out = resolveWorkspacePath(outRel);
  await mkdir(path.dirname(out.abs), { recursive: true });
  if (await Bun.file(out.abs).exists())
    return { outputPath: outRel, title: title.label, angle: usedAngle };

  if (playlistNav) {
    await extractPlaylist(nav, playlistNav, usedAngle, out.abs);
    return { outputPath: outRel, title: title.label, angle: usedAngle };
  }
  if (dvdPlan && dvdPlan.cells.length > 0) {
    await extractDvdTitle(nav, title.files, dvdPlan, out.abs);
    return { outputPath: outRel, title: title.label, angle: usedAngle };
  }

  let args: string[];
  if (inspection.source === 'cue') {
    const sheet = parseCueSheet(await Bun.file(abs).text());
    const index = sheet.tracks.findIndex((t) => `track-${t.number}` === titleId);
    const track = sheet.tracks[index]!;
    const audioAbs = path.resolve(path.dirname(abs), sheet.file ?? '');
    if (!audioAbs.startsWith(path.dirname(abs) + path.sep))
      throw new TRPCError({ code: 'FORBIDDEN', message: 'CUE audio file escapes the disc folder' });
    let total: number | null = null;
    const probe = await run(
      [FFPROBE, '-v', 'quiet', '-show_entries', 'format=duration', '-of', 'csv=p=0', audioAbs],
      30_000,
    );
    if (probe.code === 0) total = Number(probe.stdout.trim()) || null;
    args = buildAudioTrackArgs(
      FFMPEG,
      audioAbs,
      track.startSec,
      sheet.tracks[index + 1]?.startSec ?? total,
      out.abs,
    );
  } else {
    const absFiles: string[] = [];
    for (const rel of title.files) absFiles.push(await nav.source.materialize(rel));
    args = buildDiscExtractArgs(FFMPEG, absFiles, out.abs);
  }
  await runFfmpegOrThrow(args, 'Title extraction');
  return { outputPath: outRel, title: title.label, angle: usedAngle };
}
