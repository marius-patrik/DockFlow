/** Bit depth / float facts from an ffprobe sample-format name. */
export function sampleFmtFacts(sampleFmt: string | null | undefined): {
  bitDepth: number | null;
  float: boolean;
  planar: boolean;
} {
  if (!sampleFmt) return { bitDepth: null, float: false, planar: false };
  const fmt = sampleFmt.toLowerCase();
  const planar = fmt.endsWith('p');
  if (fmt.startsWith('dbl')) return { bitDepth: 64, float: true, planar };
  if (fmt.startsWith('flt')) return { bitDepth: 32, float: true, planar };
  if (fmt.startsWith('s64')) return { bitDepth: 64, float: false, planar };
  if (fmt.startsWith('s32')) return { bitDepth: 32, float: false, planar };
  if (fmt.startsWith('s24')) return { bitDepth: 24, float: false, planar };
  if (fmt.startsWith('s16')) return { bitDepth: 16, float: false, planar };
  if (fmt.startsWith('u8') || fmt.startsWith('s8')) return { bitDepth: 8, float: false, planar };
  return { bitDepth: null, float: false, planar };
}
