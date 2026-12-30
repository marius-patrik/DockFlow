import { buildEncodingArgs } from './build-encoding-args';
import { buildOverlayFilterComplex } from './build-overlay-filter-complex';
import type { ConvertOptions, ConvertProfile } from './video-convert';
import { escDrawText } from './video-convert-esc-draw-text';
import { escFilterPath } from './video-convert-esc-filter-path';

/** Build ffmpeg argv (without binary) for one convert/extract job.
 * pass: 1|2 for two-pass (videoBitrate required then). */
export function buildConvertArgs(input: {
  inputPath: string;
  outputPath: string;
  profile: ConvertProfile;
  options?: ConvertOptions | undefined;
  pass?: 1 | 2;
  passLogPrefix?: string;
}): string[] {
  const { profile: p, options: o = {} } = input;
  const args: string[] = [
    '-hide_banner',
    '-loglevel',
    'error',
    '-nostats',
    '-progress',
    'pipe:2',
    '-y',
  ];
  const losslessTrim = p.videoCodec === 'copy' && (o.startSec != null || o.endSec != null);
  if (o.startSec != null && o.startSec > 0) args.push('-ss', String(o.startSec));
  args.push('-i', input.inputPath);
  if (o.logo) args.push('-loop', '1', '-i', o.logo.path);
  if (o.endSec != null && o.endSec > (o.startSec ?? 0))
    args.push('-t', String(o.endSec - (o.startSec ?? 0)));

  const burn = o.burnSubtitle ?? null;
  const filters: string[] = [];
  if (o.crop) filters.push(`crop=${o.crop.w}:${o.crop.h}:${o.crop.x}:${o.crop.y}`);
  const height = o.scaleHeight ?? p.maxHeight;
  if (height && p.videoCodec && p.videoCodec !== 'copy')
    filters.push(`scale=-2:min(${height}\\,ih)`);
  if (o.padHeight && p.videoCodec && p.videoCodec !== 'copy')
    filters.push(`pad=iw:${o.padHeight}:(ow-iw)/2:(oh-ih)/2`);
  if (p.fps) filters.push(`fps=${p.fps}`);
  if (o.watermarkText)
    filters.push(
      `drawtext=text='${escDrawText(o.watermarkText)}':x=w-tw-16:y=h-th-16:fontsize=28:fontcolor=white@0.85:box=1:boxcolor=black@0.4:boxborderw=8`,
    );

  if (p.videoCodec) {
    if (burn !== null && p.videoCodec !== 'copy')
      filters.push(`subtitles='${escFilterPath(input.inputPath)}':si=${burn}`);
    const overlay =
      p.videoCodec !== 'copy' && (o.burnBitmapSubtitle != null || o.logo)
        ? buildOverlayFilterComplex({
            baseFilters: filters,
            bitmapSubtitleStream: o.burnBitmapSubtitle ?? null,
            logo: o.logo
              ? { position: o.logo.position, opacity: o.logo.opacity, scalePct: o.logo.scalePct }
              : null,
          })
        : null;
    if (overlay) {
      args.push('-filter_complex', overlay, '-map', '[vout]');
    } else {
      args.push('-map', '0:v:0');
      if (filters.length && p.videoCodec !== 'copy') args.push('-vf', filters.join(','));
    }
    args.push('-c:v', p.videoCodec);
    if (p.videoCodec !== 'copy' && p.videoCodec !== 'gif') {
      if (input.pass) {
        args.push('-pass', String(input.pass));
        if (input.passLogPrefix) args.push('-passlogfile', input.passLogPrefix);
        if (p.videoBitrateKbps) args.push('-b:v', `${p.videoBitrateKbps}k`);
      } else if (p.crf !== null) {
        args.push('-crf', String(p.crf));
        if (p.videoBitrateKbps !== null) args.push('-b:v', `${p.videoBitrateKbps}k`);
      } else if (p.videoBitrateKbps) args.push('-b:v', `${p.videoBitrateKbps}k`);
      if (p.preset) args.push('-preset', p.preset);
      args.push(
        ...buildEncodingArgs({
          videoCodec: p.videoCodec,
          crf: p.crf,
          videoBitrateKbps: p.videoBitrateKbps,
          options: o,
        }),
      );
      if (p.videoCodec === 'libx265') args.push('-tag:v', 'hvc1');
    }
    if (p.videoCodec === 'gif') args.push('-loop', '0');
  } else {
    args.push('-vn');
  }

  if (p.audioCodec && p.container !== 'h264') {
    args.push('-map', o.audioStream != null ? `0:${o.audioStream}` : '0:a:0?');
    args.push('-c:a', p.audioCodec);
    if (p.audioCodec !== 'copy' && p.audioCodec !== 'flac' && p.audioBitrateKbps)
      args.push('-b:a', `${p.audioBitrateKbps}k`);
    if (o.loudnessNormalize && p.audioCodec !== 'copy')
      args.push('-af', 'loudnorm=I=-16:TP=-1.5:LRA=11');
  } else if (p.videoCodec) {
    args.push('-an');
  }

  if (o.subtitleStream != null && burn === null && p.videoCodec && p.container !== 'h264') {
    args.push('-map', `0:${o.subtitleStream}`);
    args.push(
      '-c:s',
      p.container === 'mp4' ? 'mov_text' : p.container === 'webm' ? 'webvtt' : 'copy',
    );
  }
  if (p.container === 'h264') args.push('-f', 'h264');
  else if (o.keepMetadata === false) args.push('-map_metadata', '-1');
  else args.push('-map_metadata', '0', '-map_chapters', '0');
  if (o.fragmentedMp4 && input.pass !== 1)
    args.push('-movflags', '+frag_keyframe+empty_moov+default_base_moof');
  else if (p.faststart && input.pass !== 1) args.push('-movflags', '+faststart');
  if (losslessTrim) args.push('-avoid_negative_ts', 'make_zero');
  if (input.pass === 1) args.push('-f', 'null', '/dev/null');
  else args.push(input.outputPath);
  return args;
}
