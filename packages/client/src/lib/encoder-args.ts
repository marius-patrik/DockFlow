import { EXPORT_FORMAT_SPECS, type MusicExportFormat } from './music-creation';

/** Encoder argv fragment for a format at an optional bitrate. */
export function encoderArgs(format: MusicExportFormat, bitrateKbps?: number | null): string[] {
  const spec = EXPORT_FORMAT_SPECS[format];
  const args = ['-c:a', spec.codec];
  if (!spec.lossless) {
    const kbps = Math.min(
      512,
      Math.max(32, Math.round(bitrateKbps ?? spec.defaultBitrateKbps ?? 256)),
    );
    args.push('-b:a', `${kbps}k`);
  }
  if (format === 'm4a') args.push('-movflags', '+faststart');
  return args;
}
