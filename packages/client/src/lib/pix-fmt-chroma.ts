/** Chroma subsampling label from a pixel-format name. */
export function pixFmtChroma(pixFmt: string | null | undefined): string | null {
  if (!pixFmt) return null;
  const fmt = pixFmt.toLowerCase();
  if (/444|gbrp|rgb|bgr/.test(fmt)) return '4:4:4';
  if (/422|p210|yuyv|uyvy/.test(fmt)) return '4:2:2';
  if (/420|nv12|nv21|p010/.test(fmt)) return '4:2:0';
  if (/411|410/.test(fmt)) return '4:1:1';
  if (/^gray/.test(fmt)) return 'mono';
  return null;
}
