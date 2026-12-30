import type { BlenderLight } from './scene-types';

/** Illuminance at a distance on the light's axis (lux-like readout):
 * sun is distance-independent, point/spot follow the inverse-square
 * law from radiant power, area spreads over its emitting surface.
 * Custom distance cuts off to zero past the cutoff. */
export function lightIlluminanceAt(light: BlenderLight, distance: number): number {
  if (light.useCustomDistance && light.cutoffDistance > 0 && distance > light.cutoffDistance) {
    return 0;
  }
  const d = Math.max(distance, 0.001);
  switch (light.type) {
    case 'sun':
      return light.energy;
    case 'point':
      return light.energy / (4 * Math.PI * d * d);
    case 'spot': {
      const solidAngle = 2 * Math.PI * (1 - Math.cos(light.spotSize / 2));
      return light.energy / Math.max(solidAngle, 1e-6) / (d * d);
    }
    case 'area': {
      const area =
        light.shape === 'disk'
          ? Math.PI * (light.radius / 2) ** 2
          : light.shape === 'ellipse'
            ? Math.PI * (light.radius / 2) * (light.sizeY / 2)
            : light.shape === 'rectangle'
              ? light.radius * light.sizeY
              : light.radius * light.radius;
      return light.energy / Math.max(area, 1e-6) / (Math.PI * d * d);
    }
  }
}
