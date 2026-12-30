import { rgbaToHex } from '@dockflow/lib/color/rgba-to-hex';
import type { Rgba01 } from './appearance';

export function rgba01ToHex(color: Rgba01): string {
  return rgbaToHex({ r: color.r * 255, g: color.g * 255, b: color.b * 255, a: color.a });
}
