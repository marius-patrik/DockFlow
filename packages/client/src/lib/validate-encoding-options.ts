import { encoderByFfmpeg } from './encoder-by-ffmpeg';
import type { EncodingOptions } from './video-encoding';

export function validateEncodingOptions(input: {
  videoCodec: string | null;
  container: string;
  crf: number | null;
  videoBitrateKbps: number | null;
  preset: string | null;
  options: EncodingOptions;
}): { ok: boolean; errors: string[]; warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];
  const o = input.options;
  const enc = encoderByFfmpeg(input.videoCodec);
  if (input.videoCodec && input.videoCodec !== 'copy' && input.videoCodec !== 'gif' && !enc)
    errors.push(`Unknown video encoder: ${input.videoCodec}`);
  if (enc && input.preset && enc.presets.length && !enc.presets.includes(input.preset))
    errors.push(
      `Preset ${input.preset} not valid for ${enc.label} (allowed: ${enc.presets.join(', ')})`,
    );
  if (enc && o.tune && !enc.tunes.includes(o.tune))
    errors.push(
      enc.tunes.length
        ? `Tune ${o.tune} not valid for ${enc.label} (allowed: ${enc.tunes.join(', ')})`
        : `${enc.label} has no tune option`,
    );
  if (enc && o.encoderProfile && !enc.profiles.includes(o.encoderProfile))
    errors.push(
      enc.profiles.length
        ? `Profile ${o.encoderProfile} not valid for ${enc.label} (allowed: ${enc.profiles.join(', ')})`
        : `${enc.label} has no profile option`,
    );
  if (o.encoderLevel && !/^\d+(\.\d+)?$/.test(o.encoderLevel))
    errors.push(`Encoder level must look like 4.1, got ${o.encoderLevel}`);
  const mode = o.rateControl ?? (input.crf !== null ? 'crf' : 'abr');
  if (enc && o.rateControl && !enc.rateControls.includes(o.rateControl))
    errors.push(`${enc.label} does not support ${o.rateControl.toUpperCase()} rate control`);
  if ((mode === 'abr' || mode === 'cbr') && enc && !input.videoBitrateKbps)
    errors.push(`${mode.toUpperCase()} rate control needs a video bitrate`);
  if (mode === 'crf' && enc && input.crf === null && o.rateControl === 'crf')
    errors.push('CRF rate control needs a CRF value');
  if (o.maxrateKbps != null && o.maxrateKbps <= 0) errors.push('Maxrate must be positive');
  if (o.bufsizeKbps != null && o.bufsizeKbps <= 0) errors.push('Bufsize must be positive');
  if (o.maxrateKbps != null && !o.bufsizeKbps)
    warnings.push('Maxrate without bufsize: bufsize defaults to 2× maxrate');
  if (o.gopFrames != null && (o.gopFrames < 1 || o.gopFrames > 1000))
    errors.push('GOP keyframe interval must be 1–1000 frames');
  if (o.bFrames != null) {
    if (o.bFrames < 0 || o.bFrames > 16) errors.push('B-frames must be 0–16');
    if (enc && !enc.supportsBFrames && o.bFrames > 0)
      errors.push(`${enc.label} has no B-frames; set B-frames to 0`);
  }
  if (o.fragmentedMp4 && input.container !== 'mp4' && input.container !== 'mov')
    errors.push('Fragmented MP4 output needs an MP4/MOV container');
  if (input.container === 'h264' && input.videoCodec !== 'libx264' && input.videoCodec !== 'copy')
    errors.push('Raw .h264 output needs the x264 encoder (or stream copy)');
  return { ok: errors.length === 0, errors, warnings };
}
