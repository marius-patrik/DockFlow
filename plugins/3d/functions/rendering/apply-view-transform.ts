import type { BlenderRenderSettings } from '../scene-types';
import { LOOK_CONTRAST } from './render-plan-types';

/** Colour-management view transform over linear RGB. AgX/Filmic are
 * documented sigmoid approximations; Raw is identity (exposure and
 * gamma still apply except in Raw, matching Blender). */
export function applyViewTransform(
  rgb: [number, number, number],
  settings: BlenderRenderSettings,
): [number, number, number] {
  const colour = settings.colourManagement;
  if (colour.viewTransform === 'raw') return [...rgb];
  const exposure = 2 ** colour.exposure * settings.film.exposure;
  const contrast = LOOK_CONTRAST[colour.look];
  const curve = (value: number, channel: number): number => {
    const x = Math.max(0, value * exposure);
    let y: number;
    switch (colour.viewTransform) {
      case 'agx':
        y = x / (x + 0.55) ** 0.92;
        y = Math.min(1, y * 1.12);
        break;
      case 'filmic':
        y = Math.max(0, (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14));
        break;
      case 'pbrNeutral': {
        const startCompression = 0.8 - 0.04;
        y =
          x < startCompression
            ? x
            : startCompression +
              (1 - startCompression) * (1 - Math.exp(-(x - startCompression) / 0.25));
        break;
      }
      case 'falseColour': {
        const stops: [number, number, number][] = [
          [0, 0, 0.5],
          [0, 0.5, 1],
          [0, 1, 0.5],
          [0.5, 1, 0],
          [1, 1, 0],
          [1, 0.5, 0],
          [1, 0, 0],
          [1, 1, 1],
        ];
        const scaled = Math.min(0.999, Math.max(0, Math.log2(x + 1) / 4)) * (stops.length - 1);
        const index = Math.floor(scaled);
        const fraction = scaled - index;
        const a = stops[index] ?? stops[0]!;
        const b = stops[index + 1] ?? a;
        return (a[channel] ?? 0) + ((b[channel] ?? 0) - (a[channel] ?? 0)) * fraction;
      }
      default:
        y = Math.min(1, x);
    }
    y = (y - 0.5) * contrast + 0.5;
    return Math.min(1, Math.max(0, y)) ** (1 / colour.gamma);
  };
  return [curve(rgb[0], 0), curve(rgb[1], 1), curve(rgb[2], 2)];
}
