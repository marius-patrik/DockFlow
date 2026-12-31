import type { FrameFilterOptions } from './video-streaming';

/**
 * ffmpeg filter chain for cadence correction: field-order override
 * (setfield + parity), double-rate bob (mode=1 sends one frame per
 * field), detelecine + decimation for pulldown removal.
 */
export function frameFilterChain(options: FrameFilterOptions): string[] {
  const filters: string[] = [];
  const parity =
    options.fieldOrderOverride === 'tff' ? 0 : options.fieldOrderOverride === 'bff' ? 1 : -1;
  if (options.fieldOrderOverride !== 'auto') {
    filters.push(`setfield=${options.fieldOrderOverride}`);
  }
  const mode = options.deinterlaceMode;
  if (mode === 'yadif' || mode === 'bwdif' || mode === 'w3fdif') {
    filters.push(
      `${mode}=mode=${options.doubleRate ? 'send_field' : 'send_frame'}:parity=${parity}:deint=all`,
    );
  } else if (mode !== 'off' && mode !== 'detelecine') {
    filters.push(mode);
  }
  if (options.detelecine || mode === 'detelecine') filters.push('detelecine');
  if (options.decimate) filters.push('mpdecimate', 'setpts=N/FRAME_RATE/TB');
  return filters;
}
