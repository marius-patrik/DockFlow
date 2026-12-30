import type { SwatchColorMode } from '../../functions/illustrator/model';

export const MODE_LABELS: Record<SwatchColorMode, string> = {
  cmyk: 'CMYK',
  rgb: 'RGB',
  hsb: 'HSB',
  web: 'Web-safe RGB',
  lab: 'Lab',
  grayscale: 'Grayscale',
};
export const MODE_CHANNELS: Record<SwatchColorMode, [string, number, number][]> = {
  cmyk: [
    ['C', 0, 100],
    ['M', 0, 100],
    ['Y', 0, 100],
    ['K', 0, 100],
  ],
  rgb: [
    ['R', 0, 255],
    ['G', 0, 255],
    ['B', 0, 255],
  ],
  web: [
    ['R', 0, 255],
    ['G', 0, 255],
    ['B', 0, 255],
  ],
  hsb: [
    ['H', 0, 360],
    ['S', 0, 100],
    ['B', 0, 100],
  ],
  lab: [
    ['L', 0, 100],
    ['a', -128, 127],
    ['b', -128, 127],
  ],
  grayscale: [['K', 0, 100]],
};
