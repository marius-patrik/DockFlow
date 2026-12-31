/** ffmpeg input args that recover from broadcast-TS timestamp jumps. */
export function timestampRecoveryArgs(discontinuitySec: number): string[] {
  if (!(discontinuitySec > 0.5)) return [];
  return [
    '-fflags',
    '+genpts+igndts',
    '-avoid_negative_ts',
    'make_zero',
    '-max_interleave_delta',
    '0',
  ];
}
