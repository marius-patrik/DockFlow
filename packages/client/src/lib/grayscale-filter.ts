import type { SlideViewSettings } from '@dockflow/plugin-slide/functions/slide-model';
import { type GrayscaleSetting } from '@dockflow/plugin-slide/functions/slide-view';

/* ---------------- Colour / grayscale (§11.3) ---------------- */

export function grayscaleFilter(
  colorMode: SlideViewSettings['colorMode'],
  setting: GrayscaleSetting,
): string {
  if (colorMode === 'color') return 'none';
  if (setting === 'dontShow') return 'opacity(0)';
  if (colorMode === 'grayscale') {
    switch (setting) {
      case 'lightGrayscale':
        return 'grayscale(1) brightness(1.4)';
      case 'inverseGrayscale':
        return 'grayscale(1) invert(1)';
      case 'black':
      case 'blackWithGrayscaleFill':
        return 'grayscale(1) brightness(0)';
      case 'white':
      case 'whiteWithBlackFill':
        return 'grayscale(1) brightness(10)';
      default:
        return 'grayscale(1)';
    }
  }
  switch (setting) {
    case 'lightGrayscale':
      return 'grayscale(1) contrast(2) brightness(1.6)';
    case 'inverseGrayscale':
      return 'grayscale(1) invert(1) contrast(3)';
    case 'white':
    case 'whiteWithBlackFill':
      return 'grayscale(1) brightness(10) contrast(3)';
    default:
      return 'grayscale(1) contrast(3)';
  }
}
