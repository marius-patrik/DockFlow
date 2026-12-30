import type { EncodingOptions } from './video-encoding';

/** Advanced encoder argv (rate control caps, GOP, B-frames, tune,
 * profile/level). Base -crf/-b:v stay in buildConvertArgs; CBR and
 * maxrate/bufsize shaping lives here. */
export function buildEncodingArgs(input: {
  videoCodec: string | null;
  crf: number | null;
  videoBitrateKbps: number | null;
  options: EncodingOptions;
}): string[] {
  const o = input.options;
  const args: string[] = [];
  if (!input.videoCodec || input.videoCodec === 'copy' || input.videoCodec === 'gif') return args;
  const mode = o.rateControl ?? (input.crf !== null ? 'crf' : 'abr');
  const bitrate = input.videoBitrateKbps;
  if (mode === 'cbr' && bitrate) {
    args.push('-minrate', `${bitrate}k`, '-maxrate', `${bitrate}k`);
    args.push('-bufsize', `${o.bufsizeKbps ?? bitrate * 2}k`);
    if (input.videoCodec === 'libx264') args.push('-x264-params', 'nal-hrd=cbr');
  } else if (o.maxrateKbps) {
    args.push(
      '-maxrate',
      `${o.maxrateKbps}k`,
      '-bufsize',
      `${o.bufsizeKbps ?? o.maxrateKbps * 2}k`,
    );
  } else if (o.bufsizeKbps) {
    args.push('-bufsize', `${o.bufsizeKbps}k`);
  }
  if (o.gopFrames != null) args.push('-g', String(o.gopFrames), '-keyint_min', String(o.gopFrames));
  if (o.bFrames != null) args.push('-bf', String(o.bFrames));
  if (o.tune) args.push('-tune', o.tune);
  if (o.encoderProfile) args.push('-profile:v', o.encoderProfile);
  if (o.encoderLevel) args.push('-level', o.encoderLevel);
  return args;
}
