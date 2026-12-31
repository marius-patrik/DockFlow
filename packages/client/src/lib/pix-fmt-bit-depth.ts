/** Bit depth from an ffprobe pixel-format name; null when unknown. */
export function pixFmtBitDepth(pixFmt: string | null | undefined): number | null {
  if (!pixFmt) return null;
  const fmt = pixFmt.toLowerCase();
  if (/(p16|16le|16be|gray16|rgba64|bgra64|gbrp16)/.test(fmt)) return 16;
  if (/(p14|14le|14be)/.test(fmt)) return 14;
  if (/(p12|12le|12be|gbrp12)/.test(fmt)) return 12;
  if (/(p10|10le|10be|gbrp10|x2rgb10)/.test(fmt)) return 10;
  if (/(p9|9le|9be)/.test(fmt)) return 9;
  if (/^(gray|yuv|yuva|rgb|bgr|gbrp|nv|p010|p210|p410)/.test(fmt)) {
    return fmt.startsWith('p0') || fmt.startsWith('p2') || fmt.startsWith('p4') ? 10 : 8;
  }
  return null;
}
