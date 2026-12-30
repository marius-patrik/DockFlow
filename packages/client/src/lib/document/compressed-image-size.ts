export function compressedImageSize(
  widthPx: number,
  heightPx: number,
  fromDpi: number,
  toDpi: number,
): { widthPx: number; heightPx: number } {
  if (fromDpi <= 0 || toDpi <= 0 || toDpi >= fromDpi) return { widthPx, heightPx };
  const scale = toDpi / fromDpi;
  return {
    widthPx: Math.max(1, Math.round(widthPx * scale)),
    heightPx: Math.max(1, Math.round(heightPx * scale)),
  };
}
