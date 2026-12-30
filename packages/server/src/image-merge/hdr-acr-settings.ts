import { clamp, type RawSettings } from '../image-raw';
import type { HdrOptions } from './hdr-options';

/**
 * Seed Camera Raw settings from Merge to HDR Pro toning controls
 * for the complete-in-ACR handoff: exposure/shadow/highlight/
 * vibrance/saturation carry over by name, detail (edge glow)
 * becomes clarity, and gamma folds into the point curve (sampled
 * x^(1/gamma), composed under any user toning curve) because
 * Camera Raw has no gamma slider. The float radiance master stays
 * the develop source, so every seeded value stays re-editable
 * against full HDR headroom.
 */
export function hdrAcrSettings(opts: HdrOptions): RawSettings {
  const gamma = clamp(opts.gamma ?? 1, 0.2, 3);
  const userCurve = opts.curvePoints?.length
    ? [...opts.curvePoints].sort((a, b) => a.x - b.x)
    : null;
  const curveAt = (x: number): number => {
    if (!userCurve) return x;
    if (x <= userCurve[0]!.x) return userCurve[0]!.y;
    const last = userCurve[userCurve.length - 1]!;
    if (x >= last.x) return last.y;
    for (let i = 0; i < userCurve.length - 1; i++) {
      const a = userCurve[i]!;
      const b = userCurve[i + 1]!;
      if (x >= a.x && x <= b.x) return a.y + ((x - a.x) / (b.x - a.x)) * (b.y - a.y);
    }
    return x;
  };
  const curvePoints =
    gamma === 1 && !userCurve
      ? undefined
      : [0, 32, 64, 96, 128, 160, 192, 224, 255].map((x) => ({
          x,
          y: clamp(curveAt(255 * (x / 255) ** (1 / gamma)), 0, 255),
        }));
  return {
    exposure: clamp(opts.exposure ?? 0, -5, 5),
    shadows: clamp(opts.shadow ?? 0, -100, 100),
    highlights: clamp(opts.highlight ?? 0, -100, 100),
    clarity: clamp(opts.detail ?? 20, -100, 100),
    vibrance: clamp(opts.vibrance ?? 15, -100, 100),
    saturation: clamp(opts.saturation ?? 0, -100, 100),
    ...(curvePoints ? { curvePoints } : {}),
  };
}
