import { normalizePictureFormat } from './normalize-picture-format';
import type { PictureFormat } from './picture-format';

/** Word size-dialog maths: locked aspect derives the other side. */
export function resizePicture(
  format: PictureFormat,
  patch: { widthCm?: number | null; heightCm?: number | null },
  naturalAspect: number,
): PictureFormat {
  const next = normalizePictureFormat({ ...format, ...patch });
  if (!next.lockAspect || !(naturalAspect > 0)) return next;
  if (patch.widthCm != null && patch.heightCm == null && next.widthCm) {
    next.heightCm = Math.round((next.widthCm / naturalAspect) * 100) / 100;
  } else if (patch.heightCm != null && patch.widthCm == null && next.heightCm) {
    next.widthCm = Math.round(next.heightCm * naturalAspect * 100) / 100;
  }
  return next;
}
