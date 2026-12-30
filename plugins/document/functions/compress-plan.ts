import { TEXT_WIDTH_CM } from './picture-format';
import { clamp } from './picture-format-clamp';

/** Target pixels for compressing to a print resolution; never upscales. */
export function compressPlan(input: {
  naturalWidth: number;
  naturalHeight: number;
  widthCm: number | null;
  ppi: number;
}): { width: number; height: number; scale: number } {
  const ppi = clamp(input.ppi, 36, 600, 150);
  const displayCm = input.widthCm && input.widthCm > 0 ? input.widthCm : TEXT_WIDTH_CM;
  const targetWidth = Math.round((displayCm / 2.54) * ppi);
  const scale = input.naturalWidth > 0 ? Math.min(1, targetWidth / input.naturalWidth) : 1;
  return {
    width: Math.max(1, Math.round(input.naturalWidth * scale)),
    height: Math.max(1, Math.round(input.naturalHeight * scale)),
    scale,
  };
}
