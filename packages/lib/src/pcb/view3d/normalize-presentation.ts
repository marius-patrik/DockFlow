import { clamp } from '@dockflow/lib/pcb/view3d/clamp';
import { hexOr } from '@dockflow/lib/pcb/view3d/hex-or';
import {
  DEFAULT_PRESENTATION,
  type View3dPresentation,
} from '@dockflow/lib/pcb/view3d/view3d-types';

/** Junk-tolerant normalisation of persisted presentation settings. */
export function normalizePresentation(input: unknown): View3dPresentation {
  const raw = (input ?? {}) as Partial<View3dPresentation>;
  return {
    mode: raw.mode === 'fast' ? 'fast' : 'quality',
    lightAzimuth: clamp(
      raw.lightAzimuth ?? Number.NaN,
      -360,
      360,
      DEFAULT_PRESENTATION.lightAzimuth,
    ),
    lightElevation: clamp(
      raw.lightElevation ?? Number.NaN,
      -90,
      90,
      DEFAULT_PRESENTATION.lightElevation,
    ),
    lightIntensity: clamp(
      raw.lightIntensity ?? Number.NaN,
      0,
      3,
      DEFAULT_PRESENTATION.lightIntensity,
    ),
    ambient: clamp(raw.ambient ?? Number.NaN, 0, 1, DEFAULT_PRESENTATION.ambient),
    shadows: raw.shadows !== false,
    reflections: raw.reflections !== false,
    background: hexOr(raw.background, DEFAULT_PRESENTATION.background),
    backgroundGradient:
      raw.backgroundGradient === null
        ? null
        : hexOr(raw.backgroundGradient, DEFAULT_PRESENTATION.backgroundGradient!),
    axes: raw.axes === true,
    boundingBoxes: raw.boundingBoxes === true,
  };
}
