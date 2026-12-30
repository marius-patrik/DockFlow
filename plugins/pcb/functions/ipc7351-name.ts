import type { Ipc7351Options } from './footprint-checks';

/** IPC-7351-style name: FAMILY-PINS_WxLxH-PITCH-EP-DENSITY (mm, 2dp x100). */
export function ipc7351Name(options: Ipc7351Options): string {
  const dim = (value: number) => String(Math.round(value * 100)).padStart(4, '0');
  const parts = [
    `${options.family.toUpperCase()}-${options.pinCount}`,
    `${dim(options.bodyWidth)}X${dim(options.bodyLength)}${options.height ? `X${dim(options.height)}` : ''}`,
  ];
  if (options.pitch) parts.push(`P${dim(options.pitch)}`);
  if (options.exposedPad) parts.push(`EP${dim(options.exposedPad)}X${dim(options.exposedPad)}`);
  parts.push(options.density ?? 'N');
  return parts.join('-');
}
